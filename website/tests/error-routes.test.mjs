import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { brotliDecompressSync } from 'node:zlib';
import { errorStatuses } from '../server/error-pages.mjs';
import { makeServer } from '../server/site.mjs';
import { temporary } from './inquiries-fixture.mjs';

const page = status => '<h1>MAGNUM ' + status + '</h1>' + ' '.repeat(1024);
const aliases = {
  autentificare:['login','signin','sign-in','autentificare'],
  inregistrare:['register','signup','sign-up','inregistrare']
};

async function fixture(t, environment='local', statuses=errorStatuses) {
  const {dir:root,remove} = await temporary();
  const hosted = environment==='hosted';
  const mode = hosted ? 'preview' : environment;
  const site = new URL(mode==='local' ? 'http://127.0.0.1:4321' : 'https://preview.example.test');
  const env = {SITE_URL:site.origin, SITE_MODE:mode};
  if (hosted) Object.assign(env,{ADMIN_HOSTED:'1',ADMIN_DATA_DIR:join(root,'state'),ADMIN_SETUP_SHA256:'0'.repeat(64)});
  const release = {
    mode, origin:site.origin, redirects:{'/ro/vechi/':'/ro/contact/'}, hashes:{},
    local:hosted || mode==='local' ? {products:[],applications:[]} : undefined
  };
  await mkdir(join(root,'dist/ro/contact'),{recursive:true});
  await mkdir(join(root,'admin'));
  await writeFile(join(root,'admin/index.html'),'admin');
  await writeFile(join(root,'admin/app.js'),'app');
  await writeFile(join(root,'dist/ro/index.html'),'home');
  await writeFile(join(root,'dist/ro/contact/index.html'),'contact');
  await writeFile(join(root,'dist/brochure.pdf'),'PDF');
  for (const status of statuses) {
    const file = '/'+status+'.html';
    release.hashes[file]=["'sha256-test"+status+"'"];
    await writeFile(join(root,'dist',file),page(status));
  }
  await writeFile(join(root,'dist/.release.json'),JSON.stringify(release));
  const inquiries = {
    ready:async()=>false,
    handle(_req,res) {
      res.writeHead(404,{'Content-Type':'application/json'});
      res.end(JSON.stringify({error:'not_found'}));
    }
  };
  const server = await makeServer({root,env,inquiries});
  t.after(async()=>{
    await new Promise(done=>server.close(done));
    await remove();
  });
  if (hosted) server.listen(process.platform==='win32' ? '//./pipe/magnum-'+randomUUID() : join(root,'test.sock'));
  else server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const address = hosted ? {socketPath:server.address()} : {host:'127.0.0.1',port:server.address().port};
  const headers = {Host:site.host};
  if (hosted) headers['x-magnum-transport']='https';
  return (path,method='GET',extra={})=>new Promise((resolve,reject)=>{
    const req = request({...address,path,method,headers:{...headers,...extra}},res=>{
      const chunks=[];
      res.on('data',chunk=>chunks.push(chunk));
      res.on('end',()=>{
        let body = Buffer.concat(chunks);
        if (body.length && res.headers['content-encoding']==='br') body=brotliDecompressSync(body);
        resolve({status:res.statusCode,headers:res.headers,body:body.toString()});
      });
    });
    req.on('error',reject);
    req.end();
  });
}

for (const mode of ['local','hosted']) {
  test(mode+' admin aliases redirect only to fixed fragments, without query parameters',async t=>{
    const send = await fixture(t,mode);
    for (const [fragment,names] of Object.entries(aliases)) {
      for (const alias of names) for (const prefix of ['/','/ro/','/admin/']) for (const slash of ['', '/']) {
        const path=prefix+alias+slash+'?next=//elsewhere.test&code=private';
        const response=await send(path,slash ? 'HEAD' : 'GET');
        assert.equal(response.status,302,path);
        assert.equal(response.headers.location,'/admin/#'+fragment);
        assert.equal(response.headers['cache-control'],'no-store');
        assert.equal(response.headers['referrer-policy'],'no-referrer');
        assert.equal(response.body,'');
      }
    }
    assert.equal((await send('/admin/')).body,'admin');
    assert.equal((await send('/admin/app.js')).body,'app');
    assert.equal((await send('/admin')).headers.location,'/admin/');
    assert.equal((await send('/login/extra')).status,404);
    assert.equal((await send('/constructor')).status,404);
    const denied=await send('/admin/','GET',{Host:'other.example.test'});
    assert.equal(denied.status,403);
    assert.equal(denied.body,page(403));
  });
}

for (const mode of ['preview','production']) {
  test(mode+' without admin exposes neither aliases nor admin resources',async t=>{
    const send = await fixture(t,mode);
    for (const path of ['/login','/ro/signup/','/admin/register','/admin/','/admin/app.js','/admin/api/state']) {
      const response=await send(path);
      assert.equal(response.status,404,path);
      assert.equal(response.headers.location,undefined);
      if (path.includes('/api/')) assert.equal(JSON.parse(response.body).ok,false);
      else if (path.endsWith('.js')) assert.equal(response.body,'');
      else assert.equal(response.body,page(404));
    }
    for (const code of errorStatuses) {
      const response=await send('/'+code+'.html');
      assert.equal(response.status,code);
      assert.equal(response.body,page(code));
      assert.equal(response.headers['cache-control'],'no-store');
      assert.match(response.headers['x-robots-tag'],/noindex/);
      assert.match(response.headers['content-security-policy'],new RegExp('sha256-test'+code));
    }
  });
}

test('real pages canonicalise in one hop, unknown pages and invalid requests keep their HTTP status',async t=>{
  const send=await fixture(t);
  for (const path of ['/ro/contact','/ro/contact/index.html','/ro/vechi','/ro/vechi/']) {
    const response=await send(path+'?tip=oferta');
    assert.equal(response.status,308);
    assert.equal(response.headers.location,'/ro/contact/?tip=oferta');
  }
  assert.equal((await send('/ro/contact/')).body,'contact');
  for (const path of ['/absent','/ro/absent/','/admin/absent.html','/admin/absent/','/404.html']) {
    const response=await send(path,'GET',{'Accept-Encoding':'br'});
    assert.equal(response.status,404,path);
    assert.equal(response.body,page(404));
    assert.match(response.headers['content-type'],/^text\/html/);
    assert.equal(response.headers['content-encoding'],'br');
    const head=await send(path,'HEAD',{'Accept-Encoding':'br'});
    assert.equal(head.status,404);
    assert.equal(head.body,'');
    assert.equal(head.headers['content-length'],response.headers['content-length']);
  }
  for (const path of ['//login','/ro/%','/ro/%00','/ro/%2e%2e/login','/ro%2flogin','/ro\\login']) {
    const response=await send(path);
    assert.equal(response.status,400,path);
    assert.equal(response.body,page(400));
  }
  for (const path of ['/ro/contact/','/admin/register','/login']) {
    const response=await send(path,'POST');
    assert.equal(response.status,405);
    assert.equal(response.headers.allow,'GET, HEAD');
    assert.equal(response.body,page(405));
  }
});

test('API and health errors remain JSON, missing assets and invalid byte ranges have no HTML body',async t=>{
  const send=await fixture(t);
  for (const [path,code] of [['/api/missing',404],['/admin/api/missing',404],['/healthz',503],['/api/%',400]]) {
    const response=await send(path);
    assert.equal(response.status,code);
    assert.match(response.headers['content-type'],/^application\/json/);
    assert.equal(typeof JSON.parse(response.body),'object');
  }
  assert.equal(JSON.parse((await send('/api/missing')).body).error,'not_found');
  assert.equal(JSON.parse((await send('/admin/api/state')).body).setup,true);
  for (const path of ['/img/missing.webp','/_astro/missing.js','/admin/missing.css','/missing.pdf']) {
    const response=await send(path);
    assert.equal(response.status,404);
    assert.equal(response.body,'');
  }
  const invalid=await send('/brochure.pdf','GET',{Range:'bytes=9-10'});
  assert.equal(invalid.status,416);
  assert.equal(invalid.headers['content-range'],'bytes */3');
  assert.equal(invalid.body,'');
});

test('older snapshots without custom error files keep their original response codes',async t=>{
  const send=await fixture(t,'local',[404]);
  assert.equal((await send('/absent')).body,page(404));
  assert.equal((await send('/login','POST')).status,405);
  assert.equal((await send('/%')).status,400);
  assert.equal((await send('/403.html')).status,404);
});
