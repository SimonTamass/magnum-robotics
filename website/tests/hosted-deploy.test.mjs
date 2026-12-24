import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, utimesSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {releaseInfoLine} from '../ops/hosted/release-info.mjs';
import {bindDeploymentActor} from '../server/admin/attribution.mjs';
import {confirm, verify} from '../ops/hosted/deploy.mjs';

const url = 'https://preview.example.org';
const old = '1'.repeat(40);
const sha = '2'.repeat(40);
const previous = 'releases/' + old;
const target = 'releases/auto-' + sha + '-81-1';
const script = fileURLToPath(new URL('../ops/hosted/activate.mjs', import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'magnum-deploy-'));
  const connections = [];
  t.after(() => {
    for (const db of connections) db.close();
    rmSync(cwd, {recursive: true, force: true, maxRetries: 3});
  });
  const write = (file, data) => writeFileSync(join(cwd, file), data);
  for (const dir of ['state', 'guard']) mkdirSync(join(cwd, dir), {mode: 0o700});
  for (const name of ['admin.sqlite', 'preview-counts.sqlite']) {
    const db = new DatabaseSync(join(cwd, 'state', name));
    db.exec('CREATE TABLE fixture (id INTEGER PRIMARY KEY)');
    if (name === 'admin.sqlite') db.exec(readFileSync(new URL('../server/admin/schema.sql',import.meta.url),'utf8'));
    db.close();
  }
  mkdirSync(join(cwd, previous), {recursive: true});
  mkdirSync(join(cwd, target, 'dist'), {recursive: true});
  mkdirSync(join(cwd,previous,'dist'));
  write(previous+'/dist/.release.json',JSON.stringify({origin:url,mode:'preview',local:{}}));
  write('host', new URL(url).hostname);
  write(previous + '/REVISION', old);
  write(target + '/REVISION', sha);
  write(target + '/dist/.release.json', JSON.stringify({origin: url, mode: 'preview', local: {}}));
  const current = join(cwd, 'current');
  const args = [];
  // Windows cannot atomically replace directory links. Only emulate the two
  // link operations there. The Ubuntu workflow exercises actual symlinks.
  const windows = process.platform === 'win32';
  if (windows) {
    write('current', previous);
    write('links.cjs', `
      const fs = require('node:fs');
      fs.symlinkSync = (dir, name) => fs.writeFileSync(name, dir, {flag: 'wx'});
      fs.readlinkSync = name => fs.readFileSync(name, 'utf8');
      require('node:module').syncBuiltinESMExports();
    `);
    args.push('--require', './links.cjs');
  } else symlinkSync(previous, current);
  return {
    cwd,connections,
    start: () => spawn(process.execPath, [...args, script, target, url], {cwd, timeout: 8000}),
    restore: async request => {
      const child = spawn(process.execPath, [...args,'--require','./probe.cjs',script,'--rollback'],{cwd,timeout:10000});
      child.stdin.on('error',()=>{});
      child.stdin.end(JSON.stringify(request));
      return (await once(child,'close'))[0];
    },
    current: () => windows ? readFileSync(current, 'utf8') : readlinkSync(current),
    write
  };
}

test('hosted activation is retained only after external confirmation', async t => {
  const host = fixture(t);
  const archived = Array.from({length: 5}, (_, i) => join(host.cwd, 'releases/auto-' + old + '-' + i + '-1'));
  archived.forEach((dir, i) => {
    mkdirSync(dir);
    utimesSync(dir, i + 1, i + 1);
  });
  const result = await confirm(host.start(), url, sha, async (address, revision) => {
    assert.equal(host.current(), target);
    assert.equal(address, url);
    assert.equal(revision, sha);
  });
  assert.equal(result, old);
  assert.equal(host.current(), target);
  assert(existsSync(join(host.cwd, previous)));
  assert.deepEqual(archived.map(existsSync), [false, true, true, true, true]);
});

test('failed probe restores and verifies the previous release, then fails the job', async t => {
  const host = fixture(t);
  const attempts = [];
  await assert.rejects(confirm(host.start(), url, sha, async (_, revision) => {
    attempts.push([revision, host.current()]);
    if (revision === sha) throw Error('unhealthy');
  }), /unhealthy/);
  assert.deepEqual(attempts, [[sha, target], [old, previous]]);
});

test('a concurrent operator release is restored if the active revision changed just before activation', async t => {
  const host = fixture(t);
  const verified = [];
  await assert.rejects(confirm(host.start(), url, sha, async (_, value) => {
    verified.push(value);
  }, '3'.repeat(40)), /Preview changed/);
  assert.equal(host.current(), previous);
  assert.deepEqual(verified, [old]);
});

test('dropping the SSH input without confirmation rolls back', async t => {
  const host = fixture(t);
  const child = host.start();
  const closed = once(child, 'close');
  await Promise.race([once(child.stdout, 'data'), closed]);
  assert.equal(host.current(), target);
  child.stdin.end();
  assert.notEqual((await closed)[0], 0);
  assert.equal(host.current(), previous);
});

test('incorrect SHA or non-preview manifest never activates', async t => {
  const host = fixture(t);
  for (const [file, value] of [['REVISION', old], ['dist/.release.json', '{"mode":"production"}']]) {
    host.write(target + '/REVISION', sha);
    host.write(target + '/' + file, value);
    await assert.rejects(confirm(host.start(), url, sha, async () => assert.fail('Unexpected activation')), /did not activate/);
    assert.equal(host.current(), previous);
  }
});

test('HTTPS probes retry the old listener and reject an unavailable admin', async () => {
  let health = 0, admin = false;
  const fetcher = async (address, options) => {
    assert.equal(options.redirect, ['/login','/register'].includes(new URL(address).pathname) ? 'manual' : 'error');
    switch (address.slice(url.length)) {
      case '/healthz': return Response.json({ok: true, revision: ++health === 1 ? old : sha});
      case '/ro/': return new Response('<html lang="ro">', {headers: {'x-robots-tag': 'noindex'}});
      case '/api/challenge': return Response.json({mode: 'preview'}, {headers: {'cache-control': 'no-store'}});
      case '/admin/': return new Response(admin ? '<script src="/admin/app.js"></script>' : 'Missing');
      case '/login': return Response.redirect(url + '/admin/#autentificare');
      case '/register': return Response.redirect(url + '/admin/#inregistrare');
      case '/admin/api/state': return Response.json({setup:false, setupRequiresToken:true, environment:'hosted'});
      case '/admin/app.js': return new Response('ok', {headers:{'content-type':'text/javascript'}});
      case '/admin/style.css': return new Response('body{}', {headers:{'content-type':'text/css'}});
      case '/favicon.svg': return new Response('<svg/>', {headers:{'content-type':'image/svg+xml'}});
      default: assert.fail(address);
    }
  };
  await assert.rejects(verify(url, sha, fetcher, async () => {}), /Admin page missing/);
  assert.equal(health, 4);
  admin = true;
  await verify(url, sha, fetcher, async () => {});
});

const info = {repo:'demo/preview',summary:'Update the admin',files:['website/admin/app.js'],total:1,
  github:{login:'release-owner',id:'42'},authors:[{login:'contributor',id:'11'}]};
function openLog(t,host) {
  const db = new DatabaseSync(join(host.cwd,'state/admin.sqlite'));
  host.connections.push(db);
  db.exec(`INSERT INTO roles VALUES(1,'Administrator','["restore","history"]',0);
    INSERT INTO users (id,name,email,password,role,active) VALUES(1,'Maria','user@example.test','-',1,1);`);
  return db;
}
function last(db) {
  const row = db.prepare("SELECT * FROM revisions WHERE kind='deployment' ORDER BY id DESC LIMIT 1").get();
  return {...row,after:JSON.parse(row.after)};
}
async function publish(host) {
  const child = host.start();
  child.stdin.write(releaseInfoLine(info));
  return confirm(child,url,sha,async()=>{},old);
}

// Only the external network boundary is stubbed. Both jobs use real SQLite
// backups, the installed activation script and (on Linux) real symlink swaps.
const probes = `
global.fetch = async address => {
  const path = new URL(address).pathname;
  switch(path){
    case '/healthz': return Response.json({ok:true,revision:'${old}'});
    case '/ro/': return new Response('<html lang="ro">',{headers:{'x-robots-tag':'noindex'}});
    case '/api/challenge': return Response.json({mode:'preview'},{headers:{'cache-control':'no-store'}});
    case '/admin/': return new Response('<script src="/admin/app.js"></script>');
    case '/admin/api/state': return Response.json({setup:false,setupRequiresToken:true,environment:'hosted'});
    case '/login': return Response.redirect('${url}/admin/#autentificare');
    case '/register': return Response.redirect('${url}/admin/#inregistrare');
    default: return new Response('asset',{headers:{'content-type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'image/svg+xml'}});
  }
};`;

test('a verified deploy logs its actor, backup, changes and permits only the recorded predecessor',async t=>{
  const host=fixture(t),db=openLog(t,host);
  host.write('probe.cjs',probes);
  await publish(host);
  const event=last(db);
  assert.equal(event.actor,'@release-owner');
  assert.equal(event.actorId,null);
  assert.deepEqual(event.after.files,info.files);
  assert.equal(event.after.previous,old);
  assert.equal(event.after.sha,sha);
  assert.equal(event.after.run,'81');
  assert(event.after.backupAt<=event.stamp);
  assert(existsSync(join(host.cwd,'guard/backups',event.after._backup,'admin.sqlite')));
  const request={currentSha:sha,id:event.id,version:event.id,actorId:1};
  for (const change of [{actorId:5},{id:999},{version:0},{currentSha:old}]) {
    assert.notEqual(await host.restore({...request,...change}),0);
    assert.equal(host.current(),target);
  }
  host.write(previous+'/extra.js','untrusted');
  assert.notEqual(await host.restore(request),0);
  assert.equal(host.current(),target);
  rmSync(join(host.cwd,previous,'extra.js'));
  db.exec("INSERT INTO fixture VALUES(77)");
  assert.equal(await host.restore(request),0);
  assert.equal(host.current(),previous);
  const restored=last(db);
  assert.equal(restored.after.action,'rollback');
  assert.equal(restored.after.status,'success');
  assert.equal(restored.actorId,1);
  assert.equal(restored.actor,'Maria');
  assert.equal(restored.after.sha,old);
  assert.notEqual(restored.after._backup,event.after._backup);
  assert.equal(db.prepare('SELECT id FROM fixture').get().id,77);
  assert.notEqual(await host.restore(request),0);
  assert(!existsSync(join(host.cwd,'guard/receiver.lock')));
});

test('a rejected health check automatically restores the working version and records failure',async t=>{
  const host=fixture(t),db=openLog(t,host);
  bindDeploymentActor(db,1,sha);
  await publish(host);
  const event=last(db);
  assert.equal(event.actorId,1);
  assert.equal(event.after.source,'mcp');
  assert.deepEqual(event.after.github,info.github);
  host.write('probe.cjs',probes.replace(old,sha));
  assert.notEqual(await host.restore({currentSha:sha,id:event.id,version:event.id,actorId:1}),0);
  assert.equal(host.current(),target);
  assert.equal(last(db).after.status,'failed');
  assert.equal(last(db).after.action,'rollback');
  assert(!existsSync(join(host.cwd,'guard/receiver.lock')));
});

test('operator history is imported atomically once with the first confirmed release',async t=>{
  const host=fixture(t), db=openLog(t,host);
  const stamp=Date.now()-10000,backupAt=stamp-2000;
  const entry={...info,stamp,backupAt,_backup:'preview-'+backupAt+'-abc123',
    sha:old,previous:'3'.repeat(40),run:'80',attempt:'1'};
  host.write('guard/history-seed.json',JSON.stringify([entry,entry]));
  await assert.rejects(publish(host));
  assert.equal(host.current(),previous);
  const count=()=>db.prepare("SELECT count(*) AS n FROM revisions WHERE json_extract(after,'$.run')='80'").get().n;
  assert.equal(count(),0);
  host.write('guard/history-seed.json',JSON.stringify([entry]));
  await publish(host);
  assert.equal(count(),1);
  const live=last(db);
  assert.equal(live.after.sha,sha);
  host.write('probe.cjs',probes);
  assert.equal(await host.restore({currentSha:sha,id:live.id,version:live.id,actorId:1}),0);
  assert.equal(count(),1);
});

test('malformed release identity or a broken log prevents confirmation',async t=>{
  const host=fixture(t), db=openLog(t,host);
  const child=host.start();
  child.stdin.write('meta e30\n');
  await assert.rejects(confirm(child,url,sha,async()=>{}));
  assert.equal(host.current(),previous);
  assert.equal(last(db).after.status,'failed');
  db.exec("CREATE TRIGGER reject_log BEFORE INSERT ON revisions BEGIN SELECT RAISE(ABORT,'test'); END");
  await assert.rejects(publish(host));
  assert.equal(host.current(),previous);
});
