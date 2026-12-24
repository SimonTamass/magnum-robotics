// Called only by the operator-installed activator while the receiver lock is held.
import {backup, DatabaseSync} from 'node:sqlite';
import {chmodSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  renameSync, rmdirSync, unlinkSync, writeFileSync} from 'node:fs';

const root = 'guard/backups';
const files = ['admin.sqlite', 'preview-counts.sqlite'];
const marker = '.magnum-snapshot';
const check = ok => { if (!ok) throw Error('Invalid snapshot'); };
const stat = path => lstatSync(path, {throwIfNoEntry: false});
const owned = info => !process.getuid || info.uid === process.getuid();
const regular = info => info?.isFile() && info.nlink === 1 && owned(info);

function directory(path) {
  const info = stat(path);
  check(info?.isDirectory() && owned(info) && (!process.getuid || !(info.mode & 0o077)));
}

async function copy(name, folder) {
  const src = 'state/' + name;
  const dst = folder + '/' + name;
  const info = stat(src);
  check(regular(info) && info.size > 0);
  for (const suffix of ['-wal', '-shm', '-journal']) {
    const sidecar = stat(src + suffix);
    check(!sidecar || regular(sidecar));
  }
  const source = new DatabaseSync(src, {readOnly: true, timeout: 5000});
  try {
    check(await backup(source, dst) > 0);
  } finally {
    source.close();
  }
  chmodSync(dst, 0o600);
  const saved = new DatabaseSync(dst);
  try {
    // A standalone backup must be usable without any source WAL or SHM files.
    saved.exec('PRAGMA trusted_schema = OFF; PRAGMA journal_mode = DELETE;');
    check(saved.prepare('PRAGMA integrity_check(1)').get().integrity_check === 'ok');
    check(!saved.prepare('PRAGMA foreign_key_check').get());
    check(saved.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' LIMIT 1").get());
  } finally {
    saved.close();
  }
}

function managed(name) {
  const path = root + '/' + name;
  if (!/^preview-\d{13}-[a-zA-Z0-9]{6}$/.test(name) || !stat(path)?.isDirectory()) return false;
  const expected = [...files, marker];
  return owned(stat(path)) && readdirSync(path).length === expected.length &&
    expected.every(file => regular(stat(path + '/' + file))) &&
    stat(path + '/' + marker).size === name.length && readFileSync(path + '/' + marker, 'utf8') === name;
}

function discard(folder) {
  for (const file of [...files, marker]) {
    const path = folder + '/' + file;
    if (regular(stat(path))) unlinkSync(path);
  }
  rmdirSync(folder);
}

export async function snapshot() {
  let pending;
  try {
    directory('guard');
    directory('state');
    if (!stat(root)) mkdirSync(root, {mode: 0o700});
    directory(root);
    pending = mkdtempSync(root + '/.pending-');
    for (const name of files) await copy(name, pending);
    const name = 'preview-' + Date.now() + '-' + pending.slice(-6);
    writeFileSync(pending + '/' + marker, name, {mode: 0o600, flag: 'wx'});
    check(!stat(root + '/' + name));
    renameSync(pending, root + '/' + name);
    pending = undefined;

    // Publish the verified pair before expiring any older snapshot.
    const older = readdirSync(root).filter(item => item !== name && managed(item)).sort().reverse();
    for (const item of older.slice(2)) discard(root + '/' + item);
    return name;
  } catch {
    if (pending) {
      try { discard(pending); } catch { /* Leave unfamiliar files for the operator. */ }
    }
    throw Error('Could not verify or retain the private preview backups. Activation blocked.');
  }
}
