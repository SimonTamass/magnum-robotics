import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { request } from 'node:http';
import { temporary } from './inquiries-fixture.mjs';
import { makeServer } from '../server/site.mjs';

const origin = 'http://127.0.0.1:4321';
const owner = {name:'Anna',email:'anna@example.test',password:randomUUID()};

async function fixture(t) {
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
  function client() {
    let cookie='';
    async function api(action,body,expected=200) {
      const result = await send('/admin/api/'+action,body,{Cookie:cookie});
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

test('hosted preview requires private transport and a one-time bootstrap, rotates settings and protects server sessions',async t=>{
  const {send,start,root}=await fixture(t);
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
  await get('setup',owner,web,403);
  await get('setup',{...owner,setupToken:randomUUID()},web,403);
  await get('setup',{...owner,setupToken},{...web,Origin:'https://elsewhere.test'},403);
  await get('analytics?days=7',null,web,401);
  const first=await send('/admin/api/setup',{...owner,setupToken},web);
  assert.equal(first.status,200);
  assert.match(first.headers['set-cookie'][0],/; Secure/);
  web.Cookie=first.headers['set-cookie'][0].split(';')[0];
  await get('setup',{...owner,setupToken},web,409);
  const state=await get('state');
  assert.equal(state.environment,'hosted');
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
  await get('site',{version:(await get('state')).version,intro:'Saved'});
  await start('remote','preview',env);
  assert.equal((await send('/ro/')).raw,'<p>Saved</p>');
  assert.equal((await get('state',null,tunnel)).setup,false);
});

test('admin is local only, requires same-origin JSON, closes setup and revokes sessions',async t=>{
  const {client,send,start} = await fixture(t);
  const a=client(), b=client();
  assert.deepEqual(await a.state(),{setup:true});
  assert.equal((await send('/admin/api/setup',owner,{Origin:'https://example.test'})).status,403);
  assert.equal((await send('/admin/api/setup',owner,{'Content-Type':'text/plain'})).status,415);
  assert.equal((await send('/admin/api/state',null,{Host:'bad.test'})).status,403);
  await a.api('setup',{...owner,password:'short'},422);
  await a.api('setup',owner);
  await b.api('setup',owner,409);
  await b.api('site',{intro:'bad'},401);
  await b.api('login',owner);
  const snapshot = await a.state();
  assert.equal(snapshot.me.role,1);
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
