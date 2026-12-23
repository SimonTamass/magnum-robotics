import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {analytics} from '../server/admin/analytics.mjs';
import {createInquiries} from '../server/inquiries/index.mjs';
import {openStore} from '../server/inquiries/storage.mjs';
import {root, temporary, launch} from './inquiries-fixture.mjs';

const dayMs = 86400000;
const today = Math.floor(Date.now()/dayMs);
const id = 'G-ABC123DEF4';

function fixture(t, origin = 'https://magnum.test') {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const base = new URL(origin);
  const files = new Map([['/ro/index.html',{}],['/ro/roboti/index.html',{}],['/admin/index.html',{}]]);
  const inquiries = {dailyTotals:async () => [{day:String(today),total:'4'}]};
  const api = analytics({db,base,inquiries,current:()=>({files})});
  async function send(input, headers = {}, url = '/api/analytics') {
    const body = Buffer.from(JSON.stringify(input ?? {}));
    const req = {
      url, complete:true, method:input ? 'POST' : 'GET',
      headers:{host:base.host, origin, 'content-type':'application/json',...headers},
      async *iterator() { yield body; }
    };
    const result = {};
    await api.handle(req, {
      writeHead(status, response) {
        assert.equal(response['Cache-Control'],'no-store');
        result.status = status;
      },
      end(value) { result.data = JSON.parse(value); }
    });
    return result;
  }
  return {api,db,send,files};
}

test('Only explicit consent for same-origin, current public pages increments anonymous daily totals', async t => {
  const {api,send,db,files} = fixture(t);
  const view = {consent:true,path:'/ro/'};
  const post = (values, headers) => send({...view,...values},headers);
  assert.equal((await send()).data.measurementId,'');
  for (const path of ['/admin/', '/ro/missing/', '/ro/?q=personal', '/ro/#private', '/ro/index.html', '/ro/../admin/', ['ro']]) {
    assert.equal((await post({path})).status,422);
  }
  assert.equal((await post({email:'invalid@example.test'})).status,422);
  assert.equal((await post({consent:false})).status,422);
  assert.equal((await post({consent:'true'})).status,422);
  assert.equal((await send(view,{},'/api/analytics?q=bad')).status,404);
  for (const headers of [{origin:'https://example.test'}, {origin:''}, {host:'example.test'}, {'sec-fetch-site':'cross-site'}]) {
    assert.equal((await post({},headers)).status,403);
  }
  assert.equal((await post({},{'content-type':'text/plain'})).status,415);
  assert.equal((await post({},{'content-length':'513'})).status,413);
  assert.equal((await api.report(7)).totalViews,0);
  assert.equal((await post({})).status,200);
  assert.equal((await post({})).status,200);
  assert.equal((await post({path:'/ro/roboti/'})).status,200);
  files.delete('/ro/roboti/index.html');
  assert.equal((await post({path:'/ro/roboti/'})).status,422);
  const report = await api.report(7);
  assert.equal(report.days.length,7);
  assert.equal(report.totalViews,3);
  assert.equal(report.totalInquiries,4);
  assert.equal(report.days.at(-1).views,3);
  assert.equal(report.days.at(-1).inquiries,4);
  assert.deepEqual(report.topPages.map(row=>[row.path,row.views]),[['/ro/',2],['/ro/roboti/',1]]);
  assert.deepEqual(db.prepare('PRAGMA table_info(page_views)').all().map(row=>row.name),['day','path','views']);
  await assert.rejects(api.report(31),{status:400});
});

test('Daily page reports have inclusive 7/30-day boundaries and prune older aggregates on restart', async t => {
  const {db,api} = fixture(t);
  for (const age of [6,7,29,30]) db.prepare('INSERT INTO page_views VALUES (?,?,?)').run(today-age,'/ro/',1);
  assert.equal((await api.report(7)).totalViews,1);
  assert.equal((await api.report(30)).totalViews,3);
  analytics({db,base:new URL('https://magnum.test')});
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM page_views').get().n,3);
});

test('Google settings only allow measurement IDs, can be cleared or rolled back and stay inactive locally', async t => {
  const {api,send} = fixture(t);
  for (const bad of [false,null,{},'gtag()','GTM-ABC123','G-A','G-ABC123"','G-ABC123\n','G-ABC1234567890123456789']) {
    assert.throws(()=>api.save(bad),{status:422});
  }
  assert.equal(api.active(),false);
  const change = api.save(id);
  assert.deepEqual(change,{before:{measurementId:''},after:{measurementId:id}});
  assert.equal((await api.report()).gaActive,true);
  assert.equal((await send()).data.measurementId,id);
  assert.equal(api.save(change.before.measurementId).after.measurementId,'');
  assert.equal(api.active(),false);
  for (const url of ['http://127.0.0.1:4321','https://localhost','http://magnum.test']) {
    const inactive = fixture(t,url);
    inactive.api.save(id);
    assert.equal((await inactive.send()).data.measurementId,'');
    assert.equal((await inactive.api.report()).gaActive,false);
  }
});

test('Inquiry report counts stored submissions once and works with a stateless preview', async t => {
  const temp = await temporary();
  const store = await openStore(root,{SITE_MODE:'local',INQUIRY_DATA_DIR:temp.dir});
  t.after(async()=>{ await store.close(); await temp.remove(); });
  const example = {id:randomUUID(),data:{tip:'contact',name:'Test'},nonce:randomUUID(),recipientBucket:randomUUID(),expires:Date.now()+60000};
  assert.equal(await store.save(example),'saved');
  assert.equal(await store.save(example),'duplicate');
  const rows = await store.dailyTotals((today-6)*dayMs);
  assert.deepEqual(rows.map(row=>[row.day,row.total]),[[today,1]]);
  const preview = await createInquiries({root,env:{SITE_MODE:'preview',SITE_URL:'https://magnum.test'}});
  t.after(()=>preview.close());
  assert.equal(await preview.total(),0);
  assert.deepEqual(await preview.dailyTotals(0),[]);
});

test('Hosted preview counts successful tests across restarts without storing contacts or sending email', async t => {
  const temp = await temporary();
  const env = {SITE_MODE:'preview',SITE_URL:'https://magnum.test',ADMIN_HOSTED:'1',ADMIN_DATA_DIR:temp.dir};
  let app = await launch(env);
  t.after(async()=>{ await app.close(); await temp.remove(); });
  const first = await app.form();
  assert.equal((await app.post({...first,answer:'99'})).status,422);
  assert.equal(await app.api.total(),0);
  assert.equal((await app.post(first)).status,200);
  assert.equal((await app.post(first)).status,200);
  assert.equal((await app.post({...first,id:randomUUID()})).status,200);
  assert.equal(await app.api.total(),1);
  assert.equal((await app.post(await app.form())).status,200);
  const totals = await app.api.dailyTotals((today-6)*dayMs);
  assert.deepEqual(totals.map(({day,total})=>[day,total]),[[today,2]]);
  await app.close();
  app = await launch(env);
  assert.equal(await app.api.total(),2);
  assert.deepEqual(await readdir(temp.dir),['preview-counts.sqlite']);
  const file = await readFile(join(temp.dir,'preview-counts.sqlite'));
  for (const value of [first.name,first.email,first.id,first.message,first.token]) assert.equal(file.includes(value),false);
});
