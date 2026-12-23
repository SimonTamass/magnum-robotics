import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {snapshot} from '../ops/hosted/snapshot.mjs';

const root = 'guard/backups';
const names = ['admin.sqlite', 'preview-counts.sqlite'];
const snapshots = () => readdirSync(root).filter(name => /^preview-/.test(name)).sort();

function fixture(t) {
  const cwd = process.cwd();
  const temp = mkdtempSync(join(tmpdir(), 'magnum-snapshot-'));
  process.chdir(temp);
  t.after(() => {
    process.chdir(cwd);
    rmSync(temp, {recursive: true, force: true, maxRetries: 3});
  });
  for (const dir of ['guard', 'state']) mkdirSync(dir, {mode: 0o700});
  for (const name of names) {
    const db = new DatabaseSync('state/' + name);
    db.exec('CREATE TABLE sample (n INTEGER); INSERT INTO sample VALUES (1)');
    db.close();
  }
}

function value(path) {
  const db = new DatabaseSync(path, {readOnly: true});
  try { return db.prepare('SELECT n FROM sample').get().n; }
  finally { db.close(); }
}

test('snapshot copies committed WAL changes from open sources to two private standalone databases', async t => {
  fixture(t);
  const source = new DatabaseSync('state/admin.sqlite');
  try {
    source.exec('PRAGMA journal_mode = WAL; UPDATE sample SET n = 2; BEGIN; UPDATE sample SET n = 3;');
    await snapshot();
    const sets = snapshots();
    assert.equal(sets.length, 1);
    const dir = root + '/' + sets[0];
    assert.deepEqual(readdirSync(dir).sort(), ['.magnum-snapshot', ...names]);
    assert.equal(value(dir + '/admin.sqlite'), 2);
    assert.equal(value(dir + '/preview-counts.sqlite'), 1);
    assert.equal(source.prepare('SELECT n FROM sample').get().n, 3);
    if (process.getuid) {
      for (const folder of [root, dir]) assert.equal(statSync(folder).mode & 0o777, 0o700);
      for (const file of names) assert.equal(statSync(dir + '/' + file).mode & 0o777, 0o600);
    }
  } finally { source.close(); }
});

test('only the three newest complete managed sets rotate; a bad second database preserves all three', async t => {
  fixture(t);
  await snapshot();
  const initial = snapshots()[0];
  const manual = root + '/preview-1000000000000-manual';
  mkdirSync(manual);
  writeFileSync(manual + '/operator.txt', 'keep');
  for (let i = 0; i < 3; i++) await snapshot();
  const before = snapshots();
  assert.equal(before.length, 4);
  assert(!before.includes(initial));
  assert.equal(readFileSync(manual + '/operator.txt', 'utf8'), 'keep');
  writeFileSync('state/preview-counts.sqlite', 'synthetic corruption');
  await assert.rejects(snapshot(), /Activation blocked/);
  assert.deepEqual(readdirSync(root).sort(), before);
  assert.equal(value('state/admin.sqlite'), 1);
});

test('a missing source is never created by the backup job', async t => {
  fixture(t);
  rmSync('state/admin.sqlite');
  await assert.rejects(snapshot(), /Activation blocked/);
  assert.deepEqual(readdirSync('state'), ['preview-counts.sqlite']);
  assert.deepEqual(readdirSync(root), []);
});

test('refuse a linked backup root or a linked database', {skip: process.platform === 'win32'}, async t => {
  fixture(t);
  mkdirSync('other', {mode: 0o700});
  symlinkSync('../other', root);
  await assert.rejects(snapshot(), /Activation blocked/);
  assert.deepEqual(readdirSync('other'), []);
  rmSync(root);
  rmSync('state/admin.sqlite');
  symlinkSync('preview-counts.sqlite', 'state/admin.sqlite');
  await assert.rejects(snapshot(), /Activation blocked/);
  assert.deepEqual(readdirSync(root), []);
});
