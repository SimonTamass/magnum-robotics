import test, {describe} from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { once } from 'node:events';
import { randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { request } from 'node:http';
import { temporary } from './inquiries-fixture.mjs';
import { makeServer } from '../server/site.mjs';
import { bindDeploymentActor } from '../server/admin/attribution.mjs';

const origin = 'http://127.0.0.1:4321';
const owner = {name:'Anna',email:'anna@example.test',password:randomUUID()};

async function fixture(t,{notificationsAvailable}={}) {
  const temp = await temporary();
  const root = temp.dir;
  let server;
  const close = async () => {
    if (server?.listening) await new Promise(resolve=>server.close(resolve));
  };
  t.after(async()=>{ await close(); await temp.remove(); });
  await mkdir(join(root,'dist/ro'),{recursive:true});
  async function start(label,mode='local',options={}) {
    await close();
    const env = {SITE_URL:origin,SITE_MODE:mode,...options};
    const release = {
      mode,hashes:{},redirects:{},analytics:false,origin:env.SITE_URL,
      local:{intro:{text:label,startOffset:3,endOffset:3+label.length},
        products:[{name:label,slug:label,type:'Test'}],applications:[]}
    };
    for (const [file,text] of Object.entries({
      '.release.json':JSON.stringify(release),'404.html':'missing','ro/index.html':'<p>'+label+'</p>','model.txt':label
    })) await writeFile(join(root,'dist',file),text);
    const inquiries = {
      notificationsAvailable,
      total: async()=>7,
      dailyTotals: async()=>[],
      handle: (_req,res,catalog)=>res.end([...catalog.product.keys()].join(','))
    };
    server = await makeServer({root,env,inquiries});
    if (env.ADMIN_HOSTED) {
      server.listen(process.platform === 'win32' ? '//./pipe/magnum-'+randomUUID() : join(root,'test.sock'));
    } else server.listen(0,'127.0.0.1');
    await once(server,'listening');
  }
  await start('original');
  async function send(path,body,headers={}) {
    return new Promise((resolve,reject)=>{
      const location = typeof server.address() === 'string' ? {socketPath:server.address()} : {host:'127.0.0.1',port:server.address().port};
      const req = request({...location,path,method:body?'POST':'GET',
        headers:{Host:'127.0.0.1:4321',Origin:origin,'Content-Type':'application/json',...headers}},res=>{
        let raw='';
        res.setEncoding('utf8');
        res.on('data',chunk=>raw+=chunk);
        res.on('end',()=>resolve({raw,status:res.statusCode,headers:res.headers}));
      });
      req.on('error',reject);
      req.end(body && JSON.stringify(body));
    });
  }
  function client(headers={}) {
    let cookie='';
    async function api(action,body,expected=200) {
      const result = await send('/admin/api/'+action,body,{...headers,Cookie:cookie});
      assert.equal(result.status,expected,action+': '+result.raw.slice(0,100));
      assert.equal(result.headers['cache-control'],'no-store');
      const set = result.headers['set-cookie']?.[0];
      if (set) {
        assert.match(set,/HttpOnly; SameSite=Strict; Path=\/admin/);
        cookie = set.split(';')[0];
      }
      return JSON.parse(result.raw);
    }
    const state = () => api('state');
    async function act(action,body,status) {
      return api(action,{version:(await state()).version,...body},status);
    }
    return {api,act,state};
  }
  return {send,start,client,root};
}

async function releaseFixture(t) {
  let db;
  t.after(()=>db?.close());
  const {start,client,root} = await fixture(t);
  const sha='a'.repeat(40), previous='b'.repeat(40), setupToken=randomUUID();
  const host='magnum.example.test';
  const guard = {
    describe: row=>({active:row.after.sha===sha,backupAvailable:true,restoreTarget:row.after.previous}),
    rollback: async ()=>assert.fail('Unexpected rollback')
  };
  const env = {SITE_URL:'https://'+host,ADMIN_HOSTED:'1',ADMIN_DATA_DIR:join(root,'state'),
    ADMIN_SETUP_SHA256:createHash('sha256').update(setupToken).digest('hex'),
    RELEASE_SHA:sha,RELEASE_HISTORY:guard};
  await start('hosted','preview',env);
  const browser = headers=>client({Host:host,Origin:env.SITE_URL,'x-magnum-transport':'https',...headers});
  const admin=browser();
  await admin.api('setup',{...owner,setupToken});
  db=new DatabaseSync(join(root,'state','admin.sqlite'));
  const add = (revision,stamp,extra={})=>db.prepare(`INSERT INTO revisions
    (kind,entity,actor,stamp,before,after,passwordChanged) VALUES ('deployment',1,?,?,?,?,0)`).run(
    'GitHub · test',stamp,JSON.stringify({_target:'private-folder'}),
    JSON.stringify({action:'deploy',status:'success',sha:revision,previous,
      source:'github',files:['website/admin/app.js'],backupAt:stamp-200,
      _backup:'private-backup',_digest:'private-digest',_previous:'private-folder',...extra})
  ).lastInsertRowid;
  const id=add(sha,Date.now());
  return {admin,browser,guard,db,sha,previous,id,add};
}

// Each case owns a temporary database and a private socket or ephemeral port.
// Limit simultaneous password operations without changing the authentication code.
describe('Admin', {concurrency: 3}, () => {
  test('deployment history preserves the real actor and timestamps, including late imports',async t=>{
    const {admin,browser,id,previous,add,sha}=await releaseFixture(t);
    const identity={login:'editor',id:'17'};
    const imported=add('c'.repeat(40),1000,{github:identity,status:'failed'});
    const failed=add(sha,1000,{status:'failed'});
    const all=await admin.state();
    assert.equal(all.history[0].id,id);
    assert.equal(all.version,failed);
    const {history}=await admin.api('state?kind=deployment');
    assert.deepEqual(history.map(r=>r.id),[id,failed,imported]);
    assert.equal(history[0].actor,'GitHub · test');
    assert.equal(history[0].active,true);
    assert.equal(history[0].backupAvailable,true);
    assert.equal(history[0].restoreTarget,previous);
    assert.deepEqual(history[0].after.files,['website/admin/app.js']);
    assert.equal(history[0].after.backupAt,history[0].stamp-200);
    assert.equal(history[1].active,false);
    assert.equal(history[1].restoreTarget,null);
    assert.equal(history[2].restoreTarget,null);
    assert.deepEqual(history[2].after.github,identity);
    assert(!JSON.stringify(history).includes('private-'));
    assert(!(await admin.api('state?kind=site')).history.some(r=>r.kind==='deployment'));
    assert.deepEqual((await admin.api('state?kind=deployment&offset=1')).history,history.slice(1));
    assert.equal((await browser().api('state?kind=deployment')).history,undefined);
    const next=add(sha,Date.now());
    const repeated=(await admin.api('state?kind=deployment')).history;
    assert.deepEqual(repeated.filter(row=>row.active).map(row=>row.id),[next]);
    await admin.act('rollback',{id,current:owner.password},409);
  });

  test('hosted rollback requires current credentials and accepts only a guarded revision',async t=>{
    const {admin,browser,guard,db,sha,previous,id}=await releaseFixture(t);
    const session=await admin.state();
    const current=owner.password;
    const payload={id,version:session.version,current};
    await browser().api('rollback',payload,401);
    await browser({Origin:'https://other.invalid'}).api('rollback',payload,403);
    await admin.act('restore',{id},403);
    for (const extra of [{actor:{id:5}},{actorId:7},{sha:previous},{target:'../other'},{id:-1}]) {
      await admin.api('rollback',{...payload,...extra},422);
    }
    await admin.api('rollback',{...payload,current:'incorrect'},422);
    await admin.api('rollback',{...payload,id:session.site.id},409);
    await admin.api('rollback',{...payload,version:session.version-1},409);
    const original=guard.describe;
    guard.describe=()=>({active:false,restoreTarget:previous});
    await admin.api('rollback',payload,409);
    guard.describe=original;
    guard.rollback=async()=>{ throw Error('private-error'); };
    const failed=await admin.api('rollback',payload,503);
    assert(!failed.error.includes('private-error'));
    let received;
    guard.rollback=async request=>{
      db.exec('BEGIN IMMEDIATE; ROLLBACK;');
      received=request;
      return previous;
    };
    assert.deepEqual(await admin.api('rollback',payload),{ok:true,revision:previous});
    assert.deepEqual(received,{id,version:session.version,currentSha:sha,actor:{id:session.me.id,name:session.me.name}});
    assert.equal((await admin.state()).me.id,session.me.id);
    // Both setup and rollback challenges use the existing authentication budget.
    for (let i=0;i<3;i++) await admin.api('rollback',{...payload,current:'x'.repeat(257)},422);
    await admin.api('rollback',payload,429);
  });

  test('even a custom role with all permissions cannot roll back a release',async t=>{
    const {admin,browser,id}=await releaseFixture(t);
    await admin.act('role',{name:'Manager',permissions:Object.keys((await admin.state()).permissions)});
    const profile={name:'Staff',email:'staff@example.test',password:randomUUID(),
      role:(await admin.state()).roles.at(-1).id,active:true};
    await admin.act('user',profile);
    const staff=browser();
    await staff.api('login',profile);
    const [entry]=(await staff.api('state?kind=deployment')).history;
    assert.equal(entry.active,true);
    assert.equal(entry.restoreTarget,null);
    await staff.act('rollback',{id,current:profile.password},403);
    await staff.act('restore',{id},403);
    await admin.act('user',{...profile,id:(await staff.state()).me.id,role:3,password:''});
    await staff.api('login',profile);
    assert.equal((await staff.api('state?kind=deployment')).history,undefined);
  });

  test('a commit may only be attributed by the trusted adapter, once, before publication',async t=>{
    const {client,root} = await fixture(t);
    const admin=client();
    await admin.api('setup',owner);
    const {me}=await admin.state();
    const sha='c'.repeat(40);
    await admin.api('attribution',{sha,actorId:me.id},404);
    await admin.act('rollback',{id:1,current:owner.password},403);
    const db=new DatabaseSync(join(root,'.local-private','admin.sqlite'));
    try {
      assert.throws(()=>bindDeploymentActor(db,me.id,'bad'));
      assert.throws(()=>bindDeploymentActor(db,999,sha));
      bindDeploymentActor(db,me.id,sha);
      assert.throws(()=>bindDeploymentActor(db,me.id,sha));
      db.prepare('UPDATE users SET name=? WHERE id=?').run('Changed',me.id);
      const row=db.prepare('SELECT * FROM deployment_attributions WHERE sha=?').get(sha);
      assert.equal(row.actor,me.name);
      assert.equal(row.actorId,me.id);
      const deployed='d'.repeat(40);
      db.prepare(`INSERT INTO revisions (kind,entity,actor,stamp,before,after,passwordChanged)
        VALUES ('deployment',1,'GitHub',42,'null',?,0)`).run(JSON.stringify({sha:deployed}));
      assert.throws(()=>bindDeploymentActor(db,me.id,deployed));
      db.prepare('UPDATE users SET active=0 WHERE id=?').run(me.id);
      assert.throws(()=>bindDeploymentActor(db,me.id,'a'.repeat(40)));
    } finally { db.close(); }
  });

  test('hosted preview requires private transport and a one-time bootstrap, rotates settings and protects server sessions',async t=>{
    const {send,start,root}=await fixture(t,{notificationsAvailable:true});
    const setupToken=randomUUID();
    const host='magnum.example.test';
    const env = {ADMIN_HOSTED:'1',ADMIN_DATA_DIR:join(root,'state'),SITE_URL:'https://'+host,
      ADMIN_SETUP_SHA256:createHash('sha256').update(setupToken).digest('hex')};
    await assert.rejects(start('remote','preview',{...env,ADMIN_SETUP_SHA256:''}));
    await start('remote','preview',env);
    const web={Host:host,Origin:env.SITE_URL,'x-magnum-transport':'https'};
    const tunnel={Host:'127.0.0.1:4322',Origin:'http://127.0.0.1:4322'};
    const get=async(action,body,headers=web,status=200)=>{
      const res=await send('/admin/api/'+action,body,headers);
      assert.equal(res.status,status,action);
      return JSON.parse(res.raw);
    };
    await get('state',null,{...web,'x-magnum-transport':'http'},403);
    await get('state',null,{...tunnel,'x-magnum-transport':'http'},403);
    assert.equal((await get('state',null,tunnel)).setupRequiresToken,true);
    const applicant={name:'Alex Test',email:'hosted@example.test',password:randomUUID()};
    await get('register',applicant,web,409);
    await get('setup',owner,web,403);
    await get('setup',{...owner,setupToken:randomUUID()},web,403);
    await get('setup',{...owner,setupToken},{...web,Origin:'https://elsewhere.test'},403);
    await get('analytics?days=7',null,web,401);
    const first=await send('/admin/api/setup',{...owner,setupToken},web);
    assert.equal(first.status,200);
    assert.match(first.headers['set-cookie'][0],/; Secure/);
    await get('register',applicant,{...web,'x-magnum-transport':'http'},403);
    const receipt=await get('register',applicant);
    web.Cookie=first.headers['set-cookie'][0].split(';')[0];
    await get('setup',{...owner,setupToken},web,409);
    const state=await get('state');
    assert.equal(state.environment,'hosted');
    assert.deepEqual(state.notifications,{recipient:'',available:true});
    assert.equal(state.registrations[0].reference,receipt.reference);
    assert(!JSON.stringify(state).includes(setupToken));
    assert.equal((await get('analytics?days=30')).days.length,30);
    await get('analytics',{version:state.version,measurementId:'bad'},web,422);
    await get('analytics',{version:state.version,measurementId:'G-ABCDEFGHIJ'});
    const changes=await get('state?kind=settings');
    assert.equal(changes.history[0].actor,owner.name);
    assert.match((await send('/ro/')).headers['content-security-policy'],/googletagmanager/);
    await get('restore',{version:changes.version,id:changes.history.at(-1).id});
    assert.equal((await get('analytics')).measurementId,'');
    assert.doesNotMatch((await send('/ro/')).headers['content-security-policy'],/googletagmanager/);
    await get('notifications',{version:(await get('state')).version,recipient:'inbox@example.test'});
    await get('site',{version:(await get('state')).version,intro:'Saved'});
    await start('remote','preview',env);
    assert.equal((await send('/ro/')).raw,'<p>Saved</p>');
    assert.equal((await get('state',null,tunnel)).setup,false);
    assert.deepEqual((await get('state')).notifications,{recipient:'inbox@example.test',available:true});
    assert.equal((await get('state')).registrations[0].reference,receipt.reference);
  });

  test('only owners can view, change or restore the test form recipient, even with all assignable permissions',async t=>{
    const {client,send,start}=await fixture(t);
    const admin=client(), staff=client(), guest=client();
    const recipient='forms+test@example.test';
    await admin.api('setup',owner);
    const initial=await admin.api('state?kind=notifications');
    assert.deepEqual(initial.notifications,{recipient:'',available:false});
    const disabled=initial.history[0];
    assert.deepEqual(disabled.after,{recipient:''});
    await admin.act('role',{name:'Manager',permissions:Object.keys(initial.permissions)});
    const account={name:'Manager',email:'manager@example.test',password:randomUUID(),
      role:(await admin.state()).history[0].entity,active:true};
    await admin.act('user',account);
    await staff.api('login',account);
    await guest.api('notifications',{recipient},401);
    await admin.api('notifications',{recipient,version:initial.version},409);
    const before=await admin.state();
    for (const invalid of [undefined,null,42,[recipient],'bad','a..b@example.test','one@example.test,two@example.test',
      'Name <'+recipient+'>',recipient+'\r\nBcc: other@example.test',recipient+'\n','\r'+recipient]) {
      await admin.api('notifications',{recipient:invalid,version:before.version},422);
    }
    await admin.api('notifications',{recipient,available:true,version:before.version},422);
    await admin.api('notifications',{recipient,version:before.version});
    const changed=await admin.api('state?kind=notifications');
    assert.deepEqual(changed.notifications,{recipient,available:false});
    const revision=changed.history[0];
    assert.equal(revision.actorId,changed.me.id);
    assert.deepEqual(revision.before,{recipient:''});
    assert.deepEqual(revision.after,{recipient});
    await admin.api('notifications',{recipient:'',version:before.version},409);
    await admin.act('notifications',{recipient},422);
    const limited=await staff.state();
    assert(limited.settings && limited.me.permissions.includes('restore'));
    assert.equal(limited.notifications,undefined);
    assert(!limited.history.some(r=>r.kind==='notifications'));
    assert.deepEqual((await staff.api('state?kind=notifications')).history,[]);
    for (const data of [limited,await guest.state(),await staff.api('analytics'),(await send('/api/analytics')).raw]) {
      assert(!JSON.stringify(data).includes(recipient));
    }
    await staff.act('notifications',{recipient:''},403);
    await staff.act('restore',{id:disabled.id},403);
    await start('original');
    assert.equal((await admin.state()).version,changed.version);
    assert.equal((await admin.state()).notifications.recipient,recipient);
    await admin.act('notifications',{recipient:''});
    assert.equal((await admin.state()).notifications.recipient,'');
    await staff.act('restore',{id:revision.id},403);
    await admin.act('restore',{id:revision.id});
    const restored=await admin.state();
    assert.equal(restored.notifications.recipient,recipient);
    assert.equal(restored.history[0].source,revision.id);
    await admin.act('restore',{id:disabled.id});
    assert.equal((await admin.state()).notifications.recipient,'');
  });

  test('admin is local only, requires same-origin JSON, closes setup and revokes sessions',async t=>{
    const {client,send,start} = await fixture(t);
    const a=client(), b=client();
    assert.deepEqual(await a.state(),{setup:true});
    assert.equal((await send('/admin/api/setup',owner,{Origin:'https://example.test'})).status,403);
    assert.equal((await send('/admin/api/setup',owner,{'Content-Type':'text/plain'})).status,415);
    assert.equal((await send('/admin/api/state',null,{Host:'bad.test'})).status,403);
    assert.equal((await a.api('setup',{...owner,password:'short'},422)).error,
      'Parola trebuie să conțină între 12 și 256 de caractere.');
    await a.api('setup',owner);
    await b.api('setup',owner,409);
    await b.api('site',{intro:'bad'},401);
    await b.api('login',owner);
    const snapshot = await a.state();
    assert.equal(snapshot.me.role,1);
    assert.deepEqual(snapshot.roles.map(role=>role.name),['Administrator','Editor','Observator']);
    assert.equal(snapshot.permissions.users,'Gestionarea utilizatorilor');
    assert.equal(snapshot.site.total,7);
    assert(!JSON.stringify(snapshot).includes(owner.password));
    assert(!Object.hasOwn(snapshot.users[0],'password'));
    await a.act('user',{...snapshot.users[0],active:false},403);
    await a.act('user',{...snapshot.users[0],role:3},403);
    await a.act('role',{...snapshot.roles[0],permissions:[]},403);
    await a.act('password',{current:owner.password,password:randomUUID()});
    assert.deepEqual(await b.state(),{setup:false});
    assert.equal((await a.state()).history[0].passwordChanged,true);
    await a.api('logout',{});
    assert.deepEqual(await a.state(),{setup:false});
    await start('preview','preview');
    assert.equal((await send('/admin/api/state')).status,404);
  });

  test('only the original owner may sign in by name, even when another owner shares it',async t=>{
    const {client}=await fixture(t);
    const first=client(), second=client(), guest=client();
    const name='T._-'+randomUUID();
    const other={name,email:randomUUID()+'@example.test',password:randomUUID(),role:1,active:true};
    await first.api('setup',{...owner,name});
    await first.act('user',other);
    const denied=await guest.api('login',{email:name,password:other.password},422);
    assert.deepEqual(await guest.api('login',{email:other.email,password:owner.password},422),denied);
    assert.deepEqual(await guest.state(),{setup:false});
    await guest.api('login',{email:name.toUpperCase(),password:owner.password});
    assert.equal((await guest.state()).me.id,1);
    await second.api('login',{email:other.email.toUpperCase(),password:other.password});
    const users=(await second.state()).users;
    assert.notEqual((await second.state()).me.id,1);
    await second.act('user',{...users.find(user=>user.id===1),role:3});
    assert.deepEqual(await guest.state(),{setup:false});
    for (const password of [owner.password,other.password]) {
      assert.deepEqual(await guest.api('login',{email:name,password},422),denied);
    }
    await guest.api('login',{email:owner.email,password:owner.password});
    assert.equal((await guest.state()).me.role,3);
  });

  test('the first account alias follows its current name and accepts only 3–64 ASCII identifier characters',async t=>{
    const {client}=await fixture(t);
    const admin=client(), guest=client();
    const alias=randomUUID().replaceAll('-','').repeat(2);
    await admin.api('setup',{...owner,name:alias});
    const profile=(await admin.state()).users[0];
    const login=(email,status=200)=>guest.api('login',{email,password:owner.password},status);
    await login(alias);
    await admin.act('user',{...profile,name:alias.slice(0,3)});
    const denied=await login(alias,422);
    await login(alias.slice(0,3));
    for (const name of [alias.slice(0,2),alias+'a',alias.slice(0,4)+' test',alias.slice(0,4)+'é']) {
      await admin.act('user',{...profile,name});
      assert.deepEqual(await login(name,422),denied);
    }
    await login(owner.email);
  });

  test('public registration requires completed setup and accepts only applicant fields',async t=>{
    const {client,send} = await fixture(t);
    const admin=client(), guest=client();
    const applicant={name:'Alex Test',email:'alex@example.test',password:randomUUID()};
    await guest.api('register',applicant,409);
    assert.deepEqual(await guest.state(),{setup:true});
    await admin.api('setup',owner);
    assert.equal((await send('/admin/api/register',applicant,{Origin:'https://elsewhere.test'})).status,403);
    for (const extra of [{role:1},{active:true},{id:1},{permissions:['users']}]) {
      await guest.api('register',{...applicant,...extra},422);
    }
    await guest.api('register',{...applicant,email:'bad'},422);
    await guest.api('register',{...applicant,password:randomUUID().slice(0,11)},422);
    for (let i=0;i<8;i++) await guest.api('register',{...applicant,name:'   '},422);
    await guest.api('register',applicant,429);
    await guest.api('login',owner);
    assert.equal((await admin.state()).registrations.length,0);
  });

  test('registration stays private and pending until approved once with a non-owner role',async t=>{
    const {client,send} = await fixture(t);
    const admin=client(), guest=client();
    const applicant={name:'Mara Test',email:'mara@example.test',password:randomUUID()};
    const duplicate={name:'Other',email:applicant.email.toUpperCase(),password:randomUUID()};
    await admin.api('setup',owner);
    const references = [];
    for (const body of [applicant,duplicate,{...duplicate,email:owner.email}]) {
      const result=await send('/admin/api/register',body);
      assert.equal(result.status,200);
      assert(!result.headers['set-cookie']);
      const response=JSON.parse(result.raw);
      assert(response.ok===true && Object.keys(response).length===2);
      assert.match(String(response.reference),/^\d{10}$/);
      references.push(response.reference);
    }
    await guest.api('login',applicant,422);
    assert.deepEqual(await guest.state(),{setup:false});
    const pending=await admin.state();
    assert.equal(pending.users.length,1);
    assert.equal(pending.registrations.length,1);
    const [entry]=pending.registrations;
    assert.deepEqual(Object.keys(entry).sort(),['email','id','name','reference','stamp']);
    assert.equal(entry.reference,references[0]);
    assert.notEqual(entry.reference,references[1]);
    assert.equal(entry.name,applicant.name);
    assert.equal(entry.email,applicant.email);
    assert(!JSON.stringify(pending).includes(applicant.password));
    const decision={id:entry.id,role:3};
    await admin.act('approve',{...decision,role:1},403);
    await admin.api('approve',{...decision,version:pending.version-1},409);
    await admin.act('approve',decision);
    await admin.act('approve',decision,409);
    const approved=await admin.state();
    assert.equal(approved.registrations.length,0);
    assert.equal(approved.users.length,2);
    assert.equal(approved.history[0].actor,owner.name);
    assert.equal(approved.history[0].after.email,applicant.email);
    assert(!JSON.stringify(approved).includes(applicant.password));
    await guest.api('login',duplicate,422);
    await guest.api('login',applicant);
    const account=await guest.state();
    assert.equal(account.me.role,decision.role);
    assert.equal(account.registrations,undefined);
    await client().api('login',owner);
  });

  test('only an owner may review requests and a rejection creates no account',async t=>{
    const {client} = await fixture(t);
    const admin=client(), manager=client(), guest=client();
    const applicant={name:'Dani Test',email:'dani@example.test',password:randomUUID()};
    await admin.api('setup',owner);
    await admin.act('role',{name:'User manager',permissions:['users']});
    const staff={name:'Test Manager',email:'manager@example.test',password:randomUUID(),
      role:(await admin.state()).history[0].entity,active:true};
    await admin.act('user',staff);
    await manager.api('login',staff);
    await guest.api('register',applicant);
    const [{id}]=(await admin.state()).registrations;
    const limited=await manager.state();
    assert(limited.users);
    assert.equal(limited.registrations,undefined);
    assert(!JSON.stringify(limited).includes(applicant.email));
    for (const [actor,status] of [[guest,401],[manager,403]]) {
      await actor.act('approve',{id,role:3},status);
      await actor.act('reject',{id},status);
    }
    await admin.act('reject',{id});
    await guest.api('register',applicant);
    await admin.act('approve',{id,role:3},409);
    const [newRequest]=(await admin.state()).registrations;
    assert.notEqual(newRequest.id,id);
    await admin.act('reject',{id:newRequest.id});
    const after=await admin.state();
    assert.equal(after.registrations.length,0);
    assert(!after.users.some(user=>user.email===applicant.email));
    await guest.api('login',applicant,422);
  });

  test('a manually created disabled account cannot be activated by a pending or duplicate registration',async t=>{
    const {client}=await fixture(t);
    const admin=client(), guest=client();
    const applicant={name:'Alex Test',email:'alex@example.test',password:randomUUID()};
    await admin.api('setup',owner);
    await guest.api('register',applicant);
    const [pending]=(await admin.state()).registrations;
    await admin.act('user',{...applicant,password:randomUUID(),role:3,active:false});
    await admin.act('approve',{id:pending.id,role:3},409);
    await guest.api('register',applicant);
    assert.equal((await admin.state()).registrations.length,0);
    await guest.api('login',applicant,422);
  });

  test('roles, users and restore respect current permissions and never roll passwords back',async t=>{
    const {client} = await fixture(t);
    const a=client(), b=client();
    await a.api('setup',owner);
    await a.act('role',{name:'Limited',permissions:['users','roles','history','restore']});
    const roleRev = (await a.state()).history[0];
    const account = {name:'Test',email:'second@example.test',password:randomUUID(),role:roleRev.entity,active:true};
    await a.act('user',account);
    const userRev = (await a.state()).history[0];
    await b.api('login',account);
    const s = await b.state();
    await b.act('site',{intro:'not allowed'},403);
    await b.act('restore',{id:s.site.id},403);
    await b.act('user',{...s.users.find(u=>u.role===1),name:'Blocked'},403);
    await b.act('role',{name:'Extra',permissions:['site']},403);
    await a.act('role',{...roleRev.after,archived:true},409);
    await a.act('role',{...roleRev.after,permissions:['site','history']});
    assert.deepEqual(await b.state(),{setup:false});
    await b.api('login',account);
    assert.equal((await b.state()).users,undefined);
    assert.equal((await b.state()).roles,undefined);
    assert((await b.state()).history.every(r=>r.kind==='site'));
    assert.deepEqual((await b.api('state?kind=user')).history,[]);
    await b.act('restore',{id:roleRev.id},403);
    await a.act('restore',{id:roleRev.id});
    assert.deepEqual((await a.state()).history[0].after,roleRev.after);
    const password=randomUUID();
    await a.act('user',{...userRev.after,name:'Changed',password,active:false});
    await a.act('restore',{id:userRev.id});
    await b.api('login',account,422);
    await b.api('login',{...account,password});
    assert.equal((await b.state()).me.name,account.name);
    const audit=(await a.state()).history;
    assert.equal(audit[0].source,userRev.id);
    assert.equal(audit[0].actor,owner.name);
    assert.equal(audit[0].before.active,false);
    assert.equal(audit[0].after.active,true);
    assert(!JSON.stringify(audit).includes(password));
    assert(!JSON.stringify(audit).includes(account.password));
  });

  test('website snapshots survive restarts and restore HTML, assets and form catalog together',async t=>{
    const {client,start,send} = await fixture(t);
    const a=client();
    await a.api('setup',owner);
    const old=await a.state();
    await a.act('site',{intro:'Test <b>& text'});
    assert.equal((await send('/ro/')).raw,'<p>Test &lt;b&gt;&amp; text</p>');
    await a.api('site',{intro:'stale',version:old.version},409);
    const edited=await a.state();
    await start('original');
    assert.equal((await a.state()).version,edited.version);
    await start('new');
    assert.equal((await send('/model.txt')).raw,'new');
    assert.equal((await send('/api/catalog')).raw,'new');
    const current=await a.state();
    assert(current.history[0].changes.includes('/model.txt'));
    await a.act('restore',{id:edited.site.id});
    await start('new');
    assert.equal((await send('/ro/')).raw,'<p>Test &lt;b&gt;&amp; text</p>');
    assert.equal((await send('/model.txt')).raw,'original');
    assert.equal((await send('/api/catalog')).raw,'original');
    assert.equal((await a.state()).history[0].source,edited.site.id);
    assert.equal((await a.state()).site.total,7);
    await a.act('restore',{id:current.site.id});
    assert.equal((await send('/ro/')).raw,'<p>new</p>');
    await a.act('restore',{id:old.site.id});
    await start('original');
    const imported = await a.state();
    await start('original');
    assert.equal((await a.state()).version,imported.version);
    assert.equal((await send('/ro/')).raw,'<p>original</p>');
  });

  test('Romanian labels for existing roles and history preserve stored data and custom names',async t=>{
    const {client,root,start} = await fixture(t);
    const admin = client();
    await admin.api('setup',owner);
    const db = new DatabaseSync(join(root,'.local-private','admin.sqlite'));
    try {
      const legacy = ['Rendszergazda','Szerkesztő','Megtekintő'];
      for (const [i,name] of legacy.entries()) {
        db.prepare('UPDATE roles SET name=? WHERE id=?').run(name,i+1);
        db.prepare("UPDATE revisions SET actor='Rendszer',after=json_set(after,'$.name',?) WHERE kind='role' AND entity=?")
          .run(name,i+1);
      }
      db.prepare("UPDATE roles SET name='Redactor extern' WHERE id=2").run();
      await start('original');
      const snapshot = await admin.state();
      assert.equal(snapshot.me.roleName,'Administrator');
      assert.deepEqual(snapshot.roles.map(r=>r.name),['Administrator','Redactor extern','Observator']);
      const history = snapshot.history.filter(r=>r.kind==='role');
      assert(history.every(r=>r.actor==='Sistem'));
      assert.deepEqual(history.map(r=>r.after.name),['Observator','Editor','Administrator']);
      await admin.act('role',{...snapshot.roles[2],permissions:['history']});
      assert.equal(db.prepare('SELECT name FROM roles WHERE id=3').get().name,legacy[2]);
      assert.equal(db.prepare("SELECT actor FROM revisions WHERE kind='role' AND entity=1").get().actor,'Rendszer');
      await admin.act('role',{name:'Observator',permissions:[]});
      assert.deepEqual((await admin.state()).roles.slice(2).map(r=>r.name),['Observator (implicit)','Observator']);
    } finally { db.close(); }
  });
});
