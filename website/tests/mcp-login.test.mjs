import test, {describe} from 'node:test';
import assert from 'node:assert/strict';
import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {mkdir, writeFile} from 'node:fs/promises';
import {request} from 'node:http';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {makeServer} from '../server/site.mjs';
import {temporary} from './inquiries-fixture.mjs';

const origin = 'https://preview.example.test';
const resource = origin+'/mcp';
const redirect = 'http://127.0.0.1:51363/callback';
const scope = 'magnum:read magnum:write';
const verifier = () => randomBytes(32).toString('base64url');
const home = intro => '<p>'+intro+'</p><main><h1>Titlu</h1></main>';
const page = text => '<main><h1>'+text+'</h1></main>';

// Exercise the hosted transport, OAuth server, admin cookies and real SQLite
// store together. Neither the callback nor an external host is ever contacted.
async function fixture(t,allowed=[]) {
  const temp = await temporary();
  const root = temp.dir;
  let server;
  t.after(async()=>{
    if (server?.listening) await new Promise(resolve=>server.close(resolve));
    await temp.remove();
  });
  const intro = 'Original';
  const release = {origin,mode:'preview',hashes:{},redirects:{},analytics:false,
    local:{products:[],applications:[],intro:{text:intro,startOffset:3,endOffset:3+intro.length},
      editor:{services:[{slug:'instalare',name:'Instalare'}]}}};
  await mkdir(join(root,'dist/ro/test'),{recursive:true});
  await mkdir(join(root,'dist/ro/servicii/instalare'),{recursive:true});
  await writeFile(join(root,'dist/.release.json'),JSON.stringify(release));
  await writeFile(join(root,'dist/404.html'),'missing');
  await writeFile(join(root,'dist/ro/index.html'),home(intro));
  await writeFile(join(root,'dist/ro/test/index.html'),page('Test'));
  await writeFile(join(root,'dist/ro/servicii/instalare/index.html'),page('Instalare'));
  const setupToken = randomUUID();
  const env = {SITE_URL:origin,SITE_MODE:'preview',ADMIN_HOSTED:'1',ADMIN_DATA_DIR:join(root,'state'),
    MCP_REDIRECT_URIS:allowed,
    ADMIN_SETUP_SHA256:createHash('sha256').update(setupToken).digest('hex')};
  const socketPath = process.platform==='win32' ? '//./pipe/magnum-'+randomUUID() : join(root,'test.sock');
  async function start() {
    if (server?.listening) await new Promise(resolve=>server.close(resolve));
    server = await makeServer({root,env,inquiries:{total:async()=>0}});
    server.listen(socketPath);
    await once(server,'listening');
  }
  await start();

  async function send(path,body,status=200,extra={}) {
    const headers = {Host:new URL(origin).host,'X-Magnum-Transport':'https',
      'Content-Type':body instanceof URLSearchParams ? 'application/x-www-form-urlencoded' : 'application/json',...extra};
    const method = body===undefined ? 'GET' : 'POST';
    const result = await new Promise((resolve,reject)=>{
      const req = request({socketPath,path,headers,method},res=>{
        let raw='';
        res.setEncoding('utf8');
        res.on('data',chunk=>raw+=chunk);
        res.on('end',()=>resolve({raw,headers:res.headers,status:res.statusCode}));
      });
      req.on('error',reject);
      req.end(body instanceof URLSearchParams ? body.toString() : JSON.stringify(body));
    });
    assert.equal(result.status,status,method+' '+path.split('?')[0]);
    return result;
  }

  function browser() {
    let cookie='';
    return async (action='state',body,status,extra)=>{
      const res = await send('/admin/api/'+action,body,status,{Origin:origin,Cookie:cookie,...extra});
      assert.equal(res.headers['cache-control'],'no-store');
      if (res.headers['set-cookie']) cookie=res.headers['set-cookie'][0].split(';')[0];
      return JSON.parse(res.raw);
    };
  }
  const owner=browser();
  await owner('setup',{setupToken,name:'Ana',email:'ana@example.test',password:randomUUID()});
  async function account(role) {
    const user = {name:'Andrei',email:'andrei@example.test',password:randomUUID(),role,active:true};
    await owner('user',{...user,version:(await owner()).version});
    const admin=browser();
    await admin('login',{email:user.email,password:user.password});
    return admin;
  }

  const registration = {redirect_uris:[redirect],token_endpoint_auth_method:'none'};
  const registered = JSON.parse((await send('/oauth/register',registration,201)).raw);
  const {client_id} = registered;
  assert(client_id && !registered.client_secret);
  function authorization(code_verifier,overrides={}) {
    return '/oauth/authorize?'+new URLSearchParams({response_type:'code',client_id,redirect_uri:redirect,
      state:randomUUID(),resource,scope,code_challenge_method:'S256',
      code_challenge:createHash('sha256').update(code_verifier).digest('base64url'),...overrides});
  }
  async function begin(admin,{scope:requested=scope,write=true,content=admin===owner && write}={}) {
    const code_verifier=verifier();
    const path=authorization(code_verifier,{scope:requested});
    const res=await send(path,undefined,302);
    const url=new URL(res.headers.location,origin);
    assert.equal(url.origin+url.pathname,origin+'/admin/');
    const request=url.searchParams.get('mcp');
    assert(request);
    const consent=await admin('mcp-consent',{request});
    assert.equal(consent.redirect,redirect);
    assert.equal(consent.write,write);
    assert.equal(consent.browse,true);
    assert.equal(consent.content,content);
    return {request,code_verifier,state:new URL(path,origin).searchParams.get('state')};
  }
  async function decide(admin,pending,approve=true) {
    const {location}=await admin('mcp-authorize',{request:pending.request,approve});
    const url=new URL(location);
    assert.equal(url.origin+url.pathname,redirect);
    assert.equal(url.searchParams.get('state'),pending.state);
    assert.equal(url.searchParams.get('iss'),origin);
    if (!approve) {
      assert.equal(url.searchParams.get('error'),'access_denied');
      assert(!url.searchParams.has('code'));
      return;
    }
    const code=url.searchParams.get('code');
    assert(code);
    return {grant_type:'authorization_code',code,code_verifier:pending.code_verifier,redirect_uri:redirect};
  }
  async function token(fields,status=200) {
    const form=new URLSearchParams({client_id,resource,...fields});
    const res=await send('/oauth/token',form,status);
    assert.match(res.headers['cache-control'],/no-store/);
    const data=JSON.parse(res.raw);
    if (status===200) {
      assert(data.access_token && data.refresh_token);
      assert.match(data.token_type,/^Bearer$/i);
    } else assert(data.error && !data.access_token && !data.refresh_token);
    return data;
  }
  const connect=async (admin,options)=>token(await decide(admin,await begin(admin,options)));
  const refresh=(session,status)=>token({grant_type:'refresh_token',refresh_token:session.refresh_token},status);

  async function call(session,name,args={},status=200) {
    const headers = {Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-11-25'};
    if (session) headers.Authorization='Bearer '+session.access_token;
    const body = {jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}};
    const res=await send('/mcp',body,status,headers);
    if (status!==200) return res;
    const rpc=JSON.parse(res.raw);
    assert.equal(rpc.id,body.id);
    assert.equal(rpc.jsonrpc,'2.0');
    return rpc;
  }
  async function tool(...args) {
    const {result,error}=await call(...args);
    assert(!error && result && !result.isError,args[1]);
    return JSON.parse(result.content[0].text);
  }
  return {send,owner,browser,account,registration,authorization,begin,decide,token,connect,refresh,call,tool,
    start,database:join(env.ADMIN_DATA_DIR,'admin.sqlite')};
}

// Isolated sockets and databases allow two simultaneous password operations.
describe('Hosted MCP login',{concurrency:2},()=>{
  test('MCP discovery, public registration and authorization require the correct resource, callback and S256',async t=>{
    const allowed='https://client.example.test/callback';
    const {send,registration,authorization,call}=await fixture(t,[allowed]);
    const protectedResource=JSON.parse((await send('/.well-known/oauth-protected-resource/mcp')).raw);
    assert.equal(protectedResource.resource,resource);
    assert.deepEqual(protectedResource.authorization_servers,[origin]);
    const server=JSON.parse((await send('/.well-known/oauth-authorization-server')).raw);
    assert.equal(server.issuer,origin);
    for (const [field,path] of [['registration','register'],['authorization','authorize'],['token','token']]) {
      assert.equal(server[field+'_endpoint'],origin+'/oauth/'+path);
    }
    assert.deepEqual(server.code_challenge_methods_supported,['S256']);
    const challenge=await call(null,'magnum_whoami',{},401);
    assert.match(challenge.headers['www-authenticate'],/^Bearer /i);
    assert(challenge.headers['www-authenticate'].includes(origin+'/.well-known/oauth-protected-resource/mcp'));
    const other='https://unregistered.example.test/callback';
    await send('/oauth/register',{...registration,redirect_uris:[allowed]},201);
    await send('/oauth/register',{...registration,redirect_uris:[allowed+'/extra']},400);
    await send('/oauth/register',{...registration,redirect_uris:[other]},400);
    await send('/oauth/register',registration,403,{Origin:'https://other.invalid'});
    await send('/oauth/register',registration,403,{'X-Magnum-Transport':'http'});
    await send(authorization(verifier())+'&resource='+encodeURIComponent(resource),undefined,400);
    for (const bad of [{redirect_uri:other},{redirect_uri:redirect+'-other'},{resource:origin+'/admin'},
      {code_challenge_method:'plain'},{code_challenge:''}]) {
      const res=await send(authorization(verifier(),bad),undefined,400);
      assert(!res.headers.location);
    }
  });

  test('MCP consent belongs to the signed-in account and authorization codes require PKCE and are single-use',async t=>{
    const {owner,account,browser,begin,decide,token,call}=await fixture(t);
    const editor=await account(2);
    const denied=await begin(editor);
    const request=denied.request;
    await browser()('mcp-consent',{request},401);
    await editor('mcp-authorize',{request,approve:true},403,{Origin:'https://other.invalid'});
    await owner('mcp-consent',{request},409);
    await owner('mcp-authorize',{request,approve:true},409);
    await decide(editor,denied,false);
    await editor('mcp-authorize',{request,approve:true},409);
    assert.deepEqual((await editor()).mcp.connections,[]);
    const wrong=await decide(editor,await begin(editor));
    await token({...wrong,code_verifier:verifier()},400);
    const other=await decide(editor,await begin(editor));
    await token({...other,resource:origin+'/admin'},400);
    const grant=await decide(editor,await begin(editor));
    const session=await token(grant);
    await token(grant,400);
    await call(session,'magnum_whoami',{},401);
  });

  test('MCP only proposes text. The same editor must publish and the revision identifies that account',async t=>{
    const {owner,account,connect,tool,call,send}=await fixture(t);
    const editor=await account(2);
    const session=await connect(editor);
    const state=await editor();
    const identity=await tool(session,'magnum_whoami');
    assert.equal(identity.id,state.me.id);
    assert.equal(identity.name,state.me.name);
    assert.equal(state.mcp.url,resource);
    const [connection]=state.mcp.connections;
    assert.equal(connection.redirect,redirect);
    assert.equal(connection.write,true);
    assert.equal(connection.browse,true);
    assert.equal(connection.content,false);
    const unavailable=await call(session,'magnum_propose_changes',{version:state.site.id,changes:[]});
    assert.equal(unavailable.error?.code,-32602);
    assert(connection.stamp < connection.expires);
    const guest=await send('/admin/api/state',undefined,200,{Authorization:'Bearer '+session.access_token});
    assert.equal(JSON.parse(guest.raw).me,undefined);
    for (const secret of [session.access_token,session.refresh_token]) assert(!JSON.stringify(state).includes(secret));
    const {intro,version}=await tool(session,'magnum_get_intro');
    assert.equal(intro,state.site.intro);
    const after='Prezentare nouă & <test>';
    const args={intro:after,version};
    const spoof=await call(session,'magnum_propose_intro',{...args,actorId:(await owner()).me.id});
    assert(spoof.result?.isError || spoof.error?.code===-32602);
    assert.deepEqual((await editor()).mcp.proposals,[]);
    const proposal=await tool(session,'magnum_propose_intro',args);
    assert.equal(new URL(proposal.reviewUrl).origin,origin);
    const pending=await editor();
    assert.equal(pending.site.intro,intro);
    assert.equal((await send('/ro/')).raw,home(intro));
    const [item]=pending.mcp.proposals;
    assert.equal(item.id,proposal.id);
    assert.equal(item.before,intro);
    assert.equal(item.after,after);
    assert(item.stamp<item.expires && item.expires===proposal.expires);
    const other=await owner();
    assert.deepEqual(other.mcp.proposals,[]);
    assert.deepEqual(other.mcp.connections,[]);
    const decision={id:item.id,approve:true,version:pending.version};
    await owner('mcp-review',decision,409);
    await owner('mcp-revoke',{id:connection.id},409);
    await editor('mcp-review',{...decision,actorId:other.me.id},422);
    await editor('mcp-review',{...decision,version:pending.version-1},409);
    await editor('mcp-review',decision);
    assert.equal((await send('/ro/')).raw,home('Prezentare nouă &amp; &lt;test&gt;'));
    const saved=await editor();
    assert.equal(saved.site.intro,after);
    assert.deepEqual(saved.mcp.proposals,[]);
    const [revision]=saved.history;
    assert.equal(revision.kind,'site');
    assert.equal(revision.channel,'mcp');
    assert.equal(revision.actorId,state.me.id);
    assert.equal(revision.actor,state.me.name);
    assert.equal(revision.before.intro,intro);
    assert.equal(revision.after.intro,after);
    await editor('mcp-review',{...decision,version:saved.version},409);
    // Restoring this version later is an admin action by the restoring user.
    await owner('site',{intro:'Text manual',version:saved.version});
    await owner('restore',{id:revision.id,version:(await owner()).version});
    const [restored]=(await owner()).history;
    assert.equal(restored.actorId,other.me.id);
    assert.equal(restored.source,revision.id);
    assert.notEqual(restored.channel,'mcp');
  });

  test('MCP proposal rejection and intervening site edits preserve the published text',async t=>{
    const {owner,connect,tool}=await fixture(t);
    const session=await connect(owner);
    const propose=async intro=>{
      const {version}=await tool(session,'magnum_get_intro');
      return tool(session,'magnum_propose_intro',{intro,version});
    };
    const rejected=await propose('Respins');
    const before=await owner();
    await owner('mcp-review',{id:rejected.id,approve:false,version:before.version});
    assert.deepEqual((await owner()).mcp.proposals,[]);
    assert.equal((await owner()).site.intro,before.site.intro);
    const stale=await propose('Propunere veche');
    await owner('site',{intro:'Modificare manuală',version:(await owner()).version});
    const edited=await owner();
    await owner('mcp-review',{id:stale.id,approve:true,version:edited.version},409);
    assert.equal((await owner()).site.intro,'Modificare manuală');
  });

  test('MCP refresh rotates credentials, and revoking a connection invalidates both tokens',async t=>{
    const {owner,connect,refresh,tool,call}=await fixture(t);
    const first=await connect(owner);
    const rotated=await refresh(first);
    assert.notEqual(rotated.access_token,first.access_token);
    assert.notEqual(rotated.refresh_token,first.refresh_token);
    await call(first,'magnum_whoami',{},401);
    const {version}=await tool(rotated,'magnum_get_intro');
    await tool(rotated,'magnum_propose_intro',{intro:'Revocat',version});
    const {me,mcp}=await owner();
    assert.equal((await tool(rotated,'magnum_whoami')).id,me.id);
    assert.equal(mcp.proposals.length,1);
    await owner('mcp-revoke',{id:mcp.connections[0].id});
    const revoked=await owner();
    assert.deepEqual(revoked.mcp.connections,[]);
    assert.deepEqual(revoked.mcp.proposals,[]);
    await call(rotated,'magnum_whoami',{},401);
    await refresh(rotated,400);
    const next=await connect(owner);
    const last=await refresh(next);
    await refresh(next,400);
    await call(last,'magnum_whoami',{},401);
  });

  test('MCP write access requires both site permission and consent. Inactive users lose access',async t=>{
    const {owner,account,connect,tool,call,refresh}=await fixture(t);
    const viewer=await account(3);
    const readOnly=await connect(owner,{scope:'magnum:read',write:false});
    const unprivileged=await connect(viewer,{write:false});
    for (const session of [readOnly,unprivileged]) {
      assert.equal(session.scope,'magnum:read');
      const {version}=await tool(session,'magnum_get_intro');
      const rpc=await call(session,'magnum_propose_intro',{intro:'Interzis',version});
      assert.equal(rpc.error?.code,-32602);
      assert.equal((await call(session,'magnum_propose_changes',{version,changes:[]})).error?.code,-32602);
    }
    const {me,mcp}=await viewer();
    assert.deepEqual(mcp.proposals,[]);
    await owner('user',{id:me.id,name:me.name,email:me.email,role:me.role,active:false,version:(await owner()).version});
    await call(unprivileged,'magnum_whoami',{},401);
    await refresh(unprivileged,400);
    assert.equal((await tool(readOnly,'magnum_whoami')).id,(await owner()).me.id);
  });

  test('Existing MCP connections and introduction proposals survive upgrade without acquiring new permissions',async t=>{
    const {owner,connect,tool,call,refresh,start,database}=await fixture(t);
    // Reproduce the old seed and an issued grant with no content consent.
    const db=new DatabaseSync(database);
    let legacy,proposal;
    try {
      const {me}=await owner();
      db.prepare('UPDATE roles SET permissions=? WHERE id=?')
        .run(JSON.stringify(me.permissions.filter(key=>key!=='content')),me.role);
      legacy=await connect(owner);
      const {version}=await tool(legacy,'magnum_get_intro');
      proposal=await tool(legacy,'magnum_propose_intro',{version,intro:'Propunere inițială'});
      db.prepare('DELETE FROM mcp_content_access WHERE connection=?').run((await owner()).mcp.connections[0].id);
    } finally { db.close(); }
    await start();
    const state=await owner();
    assert(state.me.permissions.includes('content'));
    const [existing]=state.mcp.connections;
    assert.equal(existing.browse,false);
    assert.equal(existing.content,false);
    assert.equal(existing.write,true);
    assert.equal(state.mcp.proposals[0].id,proposal.id);
    assert.equal((await call(legacy,'magnum_list_pages')).error?.code,-32602);
    const renewed=await refresh(legacy);
    assert.equal((await call(renewed,'magnum_list_catalog')).error?.code,-32602);
    assert.equal((await call(renewed,'magnum_propose_changes')).error?.code,-32602);
    await owner('mcp-review',{id:proposal.id,approve:true,version:state.version});
    assert.equal((await tool(renewed,'magnum_get_intro')).intro,'Propunere inițială');
    await connect(owner);
    const [newGrant,oldGrant]=(await owner()).mcp.connections;
    assert(newGrant.content && newGrant.browse);
    assert.equal(oldGrant.id,existing.id);
    assert.equal(oldGrant.browse,false);
    assert.equal(oldGrant.content,false);
  });

  test('Only an administrator can grant content access together with site editing. Role changes revoke grants',async t=>{
    const {owner,account,connect,call,refresh}=await fixture(t);
    const initial=await owner();
    assert(initial.roles.filter(role=>role.id!==initial.me.role).every(role=>!role.permissions.includes('content')));
    const name='Redactor catalog';
    await owner('role',{name,permissions:['content'],version:initial.version},422);
    const permissions=['content','site','roles','users'];
    await owner('role',{name,permissions,version:initial.version});
    const role=(await owner()).roles.find(r=>r.name===name);
    const editor=await account(role.id);
    const session=await connect(editor,{content:true});
    const {version,mcp}=await editor();
    assert(mcp.connections[0].content && mcp.connections[0].browse);
    await editor('role',{name:'Al doilea rol',permissions,version},403);
    await editor('user',{name:'Ioana',email:'ioana@example.test',password:randomUUID(),
      role:role.id,active:true,version},403);
    await owner('role',{...role,permissions:['site'],version});
    await call(session,'magnum_whoami',{},401);
    await refresh(session,400);
  });

  test('Page and catalog edits stay private until the originating account approves the current version',async t=>{
    const {owner,account,connect,tool,call,send,start}=await fixture(t);
    await owner('role',{name:'Istoric',permissions:['site','history','restore'],version:(await owner()).version});
    const other=await account((await owner()).roles.at(-1).id);
    const session=await connect(owner);
    const readOnly=await connect(other,{scope:'magnum:read',write:false});
    const pages=await tool(readOnly,'magnum_list_pages');
    const catalog=await tool(readOnly,'magnum_list_catalog');
    assert.equal(catalog.version,pages.version);
    const service=catalog.items.find(row=>row.path==='/ro/servicii/instalare/');
    const details=await tool(session,'magnum_get_content',{id:service.id});
    const name=details.fields.find(f=>f.value==='Instalare');
    assert.equal(details.version,catalog.version);
    const path='/ro/test/';
    const item=pages.items.find(row=>row.path===path);
    assert(item && item.fields>0);
    const content=await tool(session,'magnum_get_content',{id:item.id});
    assert.equal(content.version,pages.version);
    assert.equal(content.fields.length,item.fields);
    const field=content.fields.find(f=>f.value==='Test');
    assert(field.paths.includes(path));
    const value='Calitate & precizie';
    const changes=[{id:field.id,value},{id:name.id,value:'Instalare și reglaj'}];
    const args={version:content.version,changes};
    const propose='magnum_propose_changes';
    assert.equal((await call(readOnly,propose,args)).error?.code,-32602);
    for (const invalid of [{...args,version:args.version+1},
      {...args,changes:[{...changes[0],before:'Fals'}]},{...args,changes:[changes[0],{id:'necunoscut',value}]}]) {
      assert.equal((await call(session,propose,invalid)).result?.isError,true);
    }
    assert.deepEqual((await owner()).mcp.proposals,[]);
    const proposal=await tool(session,propose,args);
    const intro=await tool(session,'magnum_propose_intro',{version:content.version,intro:'Propunere separată'});
    await start();
    assert.equal((await send(path)).raw,page('Test'));
    assert.equal((await send(service.path)).raw,page('Instalare'));
    const pending=await owner();
    const [separate,row]=pending.mcp.proposals;
    assert.equal(separate.id,intro.id);
    assert.equal(row.id,proposal.id);
    assert.equal(row.expires,proposal.expires);
    assert.equal(row.version,content.version);
    assert.equal(row.after,undefined);
    assert.deepEqual(row.edits,[
      {id:field.id,group:item.group,label:field.label,path,paths:field.paths,before:field.value,after:value},
      {id:name.id,group:service.group,label:name.label,path:service.path,
        paths:name.paths,before:name.value,after:changes[1].value}
    ]);
    assert.deepEqual((await other()).mcp.proposals,[]);
    const decision={id:proposal.id,approve:true,version:pending.version};
    await other('mcp-review',decision,409);
    await owner('mcp-review',{...decision,edits:[]},422);
    await owner('mcp-review',decision);
    const saved=await owner();
    assert.equal((await send(path)).raw,page('Calitate &amp; precizie'));
    assert.equal((await send(service.path)).raw,page(changes[1].value));
    assert.equal((await send('/ro/')).raw,home('Original'));
    assert.equal(saved.site.intro,pending.site.intro);
    assert.equal(saved.history[0].actorId,pending.me.id);
    assert.equal(saved.history[0].channel,'mcp');
    assert.equal(saved.history[0].kind,'site');
    assert.deepEqual(saved.history[0].edits,row.edits);
    assert.deepEqual(saved.history[0].changes.sort(),[path,service.path].sort());
    assert.equal((await tool(session,'magnum_list_pages')).version,saved.site.id);
    assert.equal((await call(session,propose,args)).result?.isError,true);
    await owner('mcp-review',{id:intro.id,approve:true,version:saved.version},409);
    await other('restore',{id:content.version,version:saved.version},403);
    await owner('restore',{id:content.version,version:saved.version});
    assert.equal((await send(path)).raw,page('Test'));
    assert.equal((await send(service.path)).raw,page('Instalare'));
    await other('restore',{id:saved.site.id,version:(await other()).version},403);
  });

  test('Site changes make pending page edits stale, and revocation also removes their stored changes',async t=>{
    const {owner,connect,tool,send,database}=await fixture(t);
    const session=await connect(owner);
    const {items,version}=await tool(session,'magnum_list_pages');
    const item=items.find(row=>row.path==='/ro/test/');
    const {fields}=await tool(session,'magnum_get_content',{id:item.id});
    const changes=[{id:fields[0].id,value:'Nu publica'}];
    const proposal=await tool(session,'magnum_propose_changes',{version,changes});
    await owner('site',{version:(await owner()).version,intro:'Actualizare manuală'});
    const edited=await owner();
    await owner('mcp-review',{id:proposal.id,approve:true,version:edited.version},409);
    await owner('mcp-revoke',{id:edited.mcp.connections[0].id});
    assert.deepEqual((await owner()).mcp.proposals,[]);
    assert.equal((await send(item.path)).raw,page('Test'));
    const db=new DatabaseSync(database,{readOnly:true});
    try {
      for (const table of ['mcp_proposals','mcp_edits','mcp_content_access']) {
        assert.equal(db.prepare('SELECT count(*) AS n FROM '+table).get().n,0);
      }
    } finally { db.close(); }
  });
});
