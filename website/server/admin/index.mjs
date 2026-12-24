import { DatabaseSync } from 'node:sqlite';
import { createHash, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { privateDir } from '../inquiries/storage.mjs';
import { parseBody } from '../inquiries/index.mjs';
import { validEmail } from '../inquiries/validation.mjs';
import { accounts, check, field, owner, permissions, Problem } from './accounts.mjs';
import { archive } from './archive.mjs';
import { analytics } from './analytics.mjs';
import { connections } from './mcp.mjs';

const decode = row => row && ({
  ...row, before: JSON.parse(row.before), after: JSON.parse(row.after),
  changes: JSON.parse(row.changes), passwordChanged: !!row.passwordChanged
});
const actions = ['setup','login','register','logout','approve','reject','user','role','site','password','restore','rollback','analytics','notifications'];
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const fullSha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const canRollback = me => me.role===owner && me.permissions.includes('history') && me.permissions.includes('restore');

export function openAdmin({root,env,base,inquiries,initial,compressible}) {
  const hosted = env.SITE_MODE === 'preview' && env.ADMIN_HOSTED === '1';
  const releases = hosted && env.RELEASE_HISTORY;
  const loopback = ['127.0.0.1','localhost','[::1]'];
  check(hosted ? base.protocol === 'https:' && base.href === base.origin+'/' && base.origin === initial.release.origin &&
    !loopback.includes(base.hostname) && /^[a-f0-9]{64}$/.test(env.ADMIN_SETUP_SHA256 || '') && !!env.ADMIN_DATA_DIR :
    (env.SITE_MODE || 'local') === 'local' && loopback.includes(base.hostname));
  const dir = privateDir(root,{INQUIRY_DATA_DIR:env.ADMIN_DATA_DIR || env.INQUIRY_DATA_DIR});
  mkdirSync(dir,{recursive:true,mode:0o700});
  const db = new DatabaseSync(join(dir,'admin.sqlite'));
  db.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'));
  const site = archive(db,compressible,initial.release);
  let auth, active;
  const metrics = analytics({db,base,inquiries,current:()=>active});
  const notificationConfig = db.prepare('SELECT recipient FROM notification_settings WHERE id = 1');
  const notificationRecipient = () => notificationConfig.get().recipient;
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  const head = () => db.prepare('SELECT max(id) AS id FROM revisions').get().id;
  const latestSite = () => decode(db.prepare("SELECT * FROM revisions WHERE kind='site' ORDER BY id DESC LIMIT 1").get());
  function record(actor, kind, {before,after}, source = null, passwordChanged = false) {
    // A changed build on disk can coincide with a version restored manually.
    // Still record that import so the next restart can identify the disk build.
    check(!actor || !same(before,after) || passwordChanged,'Nu există modificări de salvat.',422);
    const changes = kind === 'site' ? site.changes(before,after) : null;
    return db.prepare(`INSERT INTO revisions
      (kind,entity,actorId,actor,stamp,before,after,source,passwordChanged,changes)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(kind,after.id ?? 1,actor?.id ?? null,actor?.name ?? 'Sistem',Date.now(),
        JSON.stringify(before),JSON.stringify(after),source,+passwordChanged,JSON.stringify(changes)).lastInsertRowid;
  }

  try {
    active = transaction(() => {
      auth = accounts(db);
      if (!head()) {
        for (const role of auth.roles()) record(null,'role',{before:null,after:role});
      }
      if (!db.prepare("SELECT 1 FROM revisions WHERE kind='settings'").get()) {
        record(null,'settings',{before:null,after:metrics.setting()});
      }
      if (!db.prepare("SELECT 1 FROM revisions WHERE kind='notifications'").get()) {
        record(null,'notifications',{before:null,after:{recipient:notificationRecipient()}});
      }
      const build = site.capture(initial);
      // A restart of the same build must preserve an editor's changes or rollback.
      const lastBuild = decode(db.prepare("SELECT * FROM revisions WHERE kind='site' AND actorId IS NULL ORDER BY id DESC LIMIT 1").get());
      if (lastBuild?.after.build !== build.build) {
        const before=latestSite()?.after ?? null;
        record(null,'site',{before,after:site.carry(before,build)});
      }
      return site.load(latestSite().after);
    });
  } catch (error) { db.close(); throw error; }

  function editIntroduction(me,intro) {
    check(me.permissions.includes('site'));
    const before=latestSite().after;
    check(before.intro!==null,'Această versiune nu poate fi editată.',409);
    const after={...before,intro:field(intro,500,'Introducere')};
    const revision=record(me,'site',{before,after});
    return {revision,next:site.load(after,active)};
  }
  function editContent(me,proposal) {
    check(me.permissions.includes('site') && me.permissions.includes('content'));
    const before=latestSite().after;
    const result=active.editor.edit(proposal.edits.map(({id,after})=>({id,value:after})));
    check(same(result.edits,proposal.edits),'Conținutul s-a schimbat. Verifică din nou propunerea.',409);
    const after=site.save(before,result);
    const revision=record(me,'site',{before,after});
    return {revision,next:site.load(after,active)};
  }
  const mcp=hosted && connections({db,base,allowed:env.MCP_REDIRECT_URIS,transaction,latestSite,head,content:()=>active.editor,
    apply(me,proposal) {
      const {revision,next}=proposal.edits?editContent(me,proposal):editIntroduction(me,proposal.after);
      db.prepare('INSERT INTO mcp_revisions(revision,account,proposal,submitted) VALUES(?,?,?,?)')
        .run(revision,me.id,proposal.id,proposal.stamp);
      return next;
    }});
  const lastDeployment = db.prepare(`SELECT id FROM revisions WHERE kind='deployment'
    AND json_extract(after,'$.status')='success' ORDER BY id DESC LIMIT 1`);
  function deploymentInfo(entry,me) {
    const info = releases?.describe?.(entry);
    const active = info?.active===true && entry.after.status==='success' && lastDeployment.get()?.id===entry.id &&
      fullSha(env.RELEASE_SHA) && entry.after.sha===env.RELEASE_SHA;
    const restorable = active && canRollback(me) && typeof releases.rollback==='function' &&
      fullSha(info.restoreTarget) && info.restoreTarget===entry.after.previous;
    return {active,backupAvailable:info?.backupAvailable===true,restoreTarget:restorable ? info.restoreTarget : null};
  }

  function displayRevision(row,me) {
    const entry = decode(row);
    if (entry.kind==='site' && entry.before?.contentVersion!==entry.after.contentVersion)
      entry.edits=site.diff(entry.before,entry.after);
    if (entry.kind==='deployment') {
      // Private paths, integrity digests and backup names stay on the server.
      const info = deploymentInfo(entry,me);
      const visible = data => data && Object.fromEntries(Object.entries(data).filter(([key])=>!key.startsWith('_')));
      return {...entry,...info,before:visible(entry.before),after:visible(entry.after)};
    }
    if (entry.actorId===null) entry.actor='Sistem';
    if (entry.kind==='role') {
      entry.before=auth.displayRole(entry.before);
      entry.after=auth.displayRole(entry.after);
    }
    return entry;
  }

  function state(token, query, total, tunnel) {
    const me = auth.session(token);
    if (!me) return {setup:auth.empty(),...(hosted ? {setupRequiresToken:true, environment:'hosted'} : {})};
    const can = key => me.permissions.includes(key);
    const current = latestSite();
    const result = {
      me, permissions, environment: hosted ? 'hosted' : 'local', version: head(),
      site: {...current.after, id:current.id, stamp:current.stamp, models:active.models, total}
    };
    if (mcp && !tunnel) result.mcp=mcp.state(me);
    if (can('settings')) result.settings = metrics.setting();
    if (me.role===owner) result.notifications = {recipient:notificationRecipient(),available:Boolean(inquiries.notificationsAvailable)};
    if (can('users')) result.users = auth.users();
    if (me.role===owner && can('users')) result.registrations = auth.registrations();
    if (can('roles') || can('users')) result.roles = auth.roles().map(auth.displayRole);
    if (can('history')) {
      const kind = query.get('kind') || '';
      const offset = Number(query.get('offset') || 0);
      check(['','role','user','site','settings','notifications','deployment'].includes(kind) && Number.isSafeInteger(offset) && offset >= 0,'Filtru nevalid.',400);
      const rows = db.prepare(`SELECT r.*,
        (SELECT 'mcp' FROM mcp_revisions WHERE revision=r.id AND account=r.actorId) AS channel,
        (SELECT max(id) FROM revisions WHERE kind=r.kind AND entity=r.entity) AS latest
        FROM revisions r WHERE (?='' OR kind=?)
        AND (kind IN ('site','deployment') OR (kind='user' AND ?) OR (kind='role' AND ?) OR (kind='settings' AND ?)
          OR (kind='notifications' AND ?))
        ORDER BY stamp DESC,id DESC LIMIT 21 OFFSET ?`).all(kind,kind,+can('users'),+can('roles'),+can('settings'),+(me.role===owner),offset);
      result.history = rows.slice(0,20).map(row=>displayRevision(row,me));
      result.more = rows.length > 20;
    }
    return result;
  }

  let rollbackPending = false;
  async function rollback(input,token) {
    const caller = auth.session(token);
    check(caller,'Autentifică-te din nou.',401);
    check(releases && canRollback(caller));
    check(Object.keys(input).every(key=>['id','version','current'].includes(key)) &&
      Number.isSafeInteger(input.id) && input.id>0 && Number.isSafeInteger(input.version),
      'Cerere de restaurare nevalidă.',422);
    const {verified} = await auth.prepare('rollback',input,token);
    const request = transaction(() => {
      auth.recheck(verified);
      const me = auth.session(token);
      check(me && me.id===verified.id,'Autentifică-te din nou.',401);
      check(canRollback(me));
      check(!rollbackPending && input.version===head(),'Reîncarcă istoricul și verifică versiunea activă.',409);
      const row = decode(db.prepare("SELECT * FROM revisions WHERE id=? AND kind='deployment'").get(input.id));
      const target = row && deploymentInfo(row,me).restoreTarget;
      check(target,'Versiunea anterioară nu mai este disponibilă.',409);
      return {actor:{id:me.id,name:me.name},target};
    });
    // The operator owns the switch. Snapshotting the database requires the
    // transaction above to finish before handing off to the protected process.
    rollbackPending = true;
    try {
      const revision = await releases.rollback({id:input.id,version:input.version,actor:request.actor,currentSha:env.RELEASE_SHA});
      if (revision!==request.target) throw Error('Unexpected release');
      return revision;
    } catch {
      throw new Problem(503,'Restaurarea nu a fost confirmată. Reîncarcă istoricul și verifică versiunea activă.');
    } finally {
      rollbackPending = false;
    }
  }

  async function mutate(action, input, token) {
    if (action === 'logout') { auth.logout(token); return ''; }
    if (hosted && action === 'setup') {
      check(typeof input.setupToken === 'string' && timingSafeEqual(
        createHash('sha256').update(input.setupToken.trim()).digest(), Buffer.from(env.ADMIN_SETUP_SHA256,'hex')
      ),'Cod de configurare nevalid.',403);
    }
    check(!Object.hasOwn(input,'id') || (Number.isSafeInteger(input.id) && input.id > 0),'Identificator nevalid.',422);
    const {verified,applicant,password} = await auth.prepare(action,input,token);
    let next;
    const updated = transaction(() => {
      if (verified) auth.recheck(verified);
      if (action === 'login') return auth.issue(verified.id,token);
      if (action === 'register') return auth.register(applicant,password);
      if (action === 'setup') {
        check(auth.empty(),'Contul de administrator există deja.',409);
        const first = auth.saveUser(null,{name:input.name,email:input.email,role:owner,active:true},password,true);
        record(first.after,'user',first);
        return auth.issue(first.after.id,token);
      }
      const me = auth.session(token);
      check(me,'Autentifică-te din nou.',401);
      check(input.version === head(),'Datele au fost modificate între timp. Reîncarcă pagina și verifică modificările.',409);
      if (action==='approve' || action==='reject') {
        const profile = auth.review(me,input,action==='approve');
        if (profile) record(me,'user',profile);
        return;
      }
      if (action === 'password') {
        check(me.id === verified.id);
        record(me,'user',auth.changePassword(me,password),null,true);
        return auth.issue(me.id,token);
      }
      let kind = action === 'analytics' ? 'settings' : action, data = input, source = null;
      if (action === 'restore') {
        check(me.permissions.includes('history') && me.permissions.includes('restore'));
        check(input.id,'Alege o versiune.',422);
        const prior = decode(db.prepare('SELECT * FROM revisions WHERE id=?').get(input.id));
        check(prior,'Versiune necunoscută.',404);
        check(prior.kind!=='deployment','Folosește acțiunea de restaurare din istoricul publicărilor.');
        kind = prior.kind;
        data = prior.after;
        source = prior.id;
      }
      if (kind === 'site') {
        check(me.permissions.includes('site'));
        if (!source) next=editIntroduction(me,data.intro).next;
        else {
          if (latestSite().after.contentVersion!==data.contentVersion) check(me.permissions.includes('content'));
          record(me,kind,{before:latestSite().after,after:data},source);
          next=site.load(data,active);
        }
      } else if (kind === 'user') {
        const profile = auth.saveUser(me,data,password);
        record(me,kind,profile,source,!!password && !!profile.before);
        if (me.id === profile.after.id && me.email !== profile.after.email) return auth.issue(me.id,token);
      } else if (kind === 'role') {
        record(me,kind,auth.saveRole(me,data),source);
      } else if (kind === 'settings') {
        check(me.permissions.includes('settings'));
        record(me,kind,metrics.save(data.measurementId),source);
      } else if (kind === 'notifications') {
        // A custom role with every assignable permission still cannot redirect mail, even via restore.
        check(me.role===owner);
        const {recipient} = data;
        check(Object.keys(data).every(key=>key==='recipient' || key==='version') &&
          (recipient==='' || (validEmail(recipient) && !/[\r\n]/.test(recipient))),
          'Introdu o singură adresă de e-mail validă. Pentru dezactivare, lasă câmpul gol.',422);
        const before = {recipient:notificationRecipient()};
        db.prepare('UPDATE notification_settings SET recipient = ? WHERE id = 1').run(recipient);
        record(me,kind,{before,after:{recipient}},source);
      }
    });
    if (next) active = next;
    return updated;
  }

  const assets = new Map([
    ['/admin/', ['index.html','text/html; charset=utf-8']],
    ['/admin/app.js', ['app.js','text/javascript; charset=utf-8']],
    ['/admin/style.css', ['style.css','text/css; charset=utf-8']],
    ['/admin/magnum.webp', ['magnum.webp','image/webp']]
  ]);
  for (const variant of ['latin','latin-ext']) {
    const file = [...initial.files.keys()].find(url => url.startsWith('/_astro/mona-sans-'+variant+'-standard-normal.') && url.endsWith('.woff2'));
    if (file) assets.set('/admin/'+variant+'.woff2',[initial.files.get(file).disk,'font/woff2']);
  }
  const cookie = 'magnumAdmin' + (base.port || 'default');
  async function handle(req,res,path,pageError) {
    const reply = (status,data) => {
      if (!req.complete) { res.setHeader('Connection','close'); req.resume(); }
      if (pageError && status >= 400) return pageError(status);
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(data));
    };
    try {
      const {host,origin,'sec-fetch-site':from} = req.headers;
      // The public bridge sets the transport itself. Only the private Unix socket
      // can also accept a loopback Host from the operator's SSH connection.
      const tunnel = hosted && !req.socket.remoteAddress && !req.headers['x-magnum-transport'] && host === '127.0.0.1:4322';
      const expected = tunnel ? 'http://127.0.0.1:4322' : base.origin;
      check(tunnel || (host === base.host && (hosted ?
        !req.socket.remoteAddress && req.headers['x-magnum-transport'] === 'https' :
        ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress))),
        'Folosește adresa securizată configurată.');
      if (path === '/admin') { res.writeHead(308,{Location:'/admin/'}); return res.end(); }
      const asset = assets.get(path);
      if (asset) {
        check(['GET','HEAD'].includes(req.method),'Cerere nevalidă.',405);
        const [file,type] = asset;
        const bytes = await readFile(type === 'font/woff2' ? file : join(root,'admin',file));
        res.writeHead(200,{'Content-Type':type});
        return res.end(bytes);
      }
      check(path.startsWith('/admin/api/'),'Acțiune necunoscută.',404);
      check(!from || from === 'same-origin' || from === 'none');
      check(!origin || origin === expected);
      const token = (req.headers.cookie || '').split(/;\s*/).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1) || '';
      if (path === '/admin/api/state' && req.method === 'GET') {
        const total = auth.session(token) ? await inquiries.total() : 0;
        return reply(200,state(token,new URL(req.url,base).searchParams,total,tunnel));
      }
      if (path === '/admin/api/analytics' && req.method === 'GET') {
        const me = auth.session(token);
        check(me,'Autentifică-te din nou.',401);
        check(me.permissions.includes('analytics'));
        const days = new URL(req.url,base).searchParams.get('days') || '7';
        return reply(200,await metrics.report(Number(days)));
      }
      const action = path.slice('/admin/api/'.length);
      const connection=mcp && !tunnel && ['mcp-consent','mcp-authorize','mcp-revoke','mcp-review'].includes(action);
      check(connection || actions.includes(action),'Acțiune necunoscută.',404);
      check(req.method === 'POST','Cerere nevalidă.',405);
      check(origin === expected);
      const {input,status} = await parseBody(req);
      check(!status && input && typeof input === 'object' && !Array.isArray(input),'Date nevalide.',status || 400);
      if (connection) {
        const {next,...result}=transaction(()=>mcp.admin(auth.session(token),action,input));
        if (next) active=next;
        return reply(200,result);
      }
      if (action==='rollback') return reply(200,{ok:true,revision:await rollback(input,token)});
      const updated = await mutate(action,input,token);
      if (action==='register') return reply(200,{ok:true,reference:updated.reference});
      if (updated !== undefined) res.setHeader('Set-Cookie',
        cookie+'='+updated+'; HttpOnly; SameSite=Strict; Path=/admin; Max-Age='+(updated?28800:0)+(base.protocol==='https:' && !tunnel?'; Secure':''));
      return reply(200,{ok:true});
    } catch (error) {
      if (error instanceof Problem) return reply(error.status,{error:error.message});
      console.error('[admin] request failed',error.code || error.name);
      return reply(500,{error:'Acțiunea a eșuat. Verifică serverul.'});
    }
  }
  return {handle,mcp,metrics,notificationRecipient,current:()=>active,close:()=>db.close()};
}
