import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, utimesSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {confirm, verify} from '../ops/hosted/deploy.mjs';

const url = 'https://preview.example.org';
const old = '1'.repeat(40);
const sha = '2'.repeat(40);
const previous = 'releases/' + old;
const target = 'releases/auto-' + sha + '-81-1';
const script = fileURLToPath(new URL('../ops/hosted/activate.mjs', import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'magnum-deploy-'));
  t.after(() => rmSync(cwd, {recursive: true, force: true, maxRetries: 3}));
  const write = (file, data) => writeFileSync(join(cwd, file), data);
  for (const dir of ['state', 'guard']) mkdirSync(join(cwd, dir), {mode: 0o700});
  for (const name of ['admin.sqlite', 'preview-counts.sqlite']) {
    const db = new DatabaseSync(join(cwd, 'state', name));
    db.exec('CREATE TABLE fixture (id INTEGER PRIMARY KEY)');
    db.close();
  }
  mkdirSync(join(cwd, previous), {recursive: true});
  mkdirSync(join(cwd, target, 'dist'), {recursive: true});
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
    cwd,
    start: () => spawn(process.execPath, [...args, script, target, url], {cwd, timeout: 8000}),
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
