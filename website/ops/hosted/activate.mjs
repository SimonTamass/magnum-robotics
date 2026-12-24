// Runs under /private/magnum. SSH deployments and administrator rollbacks
// share the lock, verified database snapshot, atomic switch and failure path.
import assert from 'node:assert/strict';
import {existsSync,readdirSync,readFileSync,readlinkSync,renameSync,rmSync,statSync,
  symlinkSync,unlinkSync,writeFileSync} from 'node:fs';
import {snapshot} from './snapshot.mjs';
import {fingerprint,managed,parseConfirmation,recordDeployment,revision,rollbackPlan} from './ledger.mjs';
import {verifyRollback} from './rollback.mjs';

process.umask(0o077);
const read = path => readFileSync(path,'utf8').trim();
const swap = dir => {
  const next = '.current-' + process.pid;
  symlinkSync(dir,next);
  renameSync(next,'current');
};
async function input(limit) {
  let reply = '';
  for await (const chunk of process.stdin) {
    assert(reply.length + chunk.length <= limit, 'Invalid input length');
    reply += chunk.toString('latin1');
  }
  return reply;
}

const admin = process.argv[2] === '--rollback';
for (const signal of ['SIGHUP','SIGINT','SIGTERM']) process.once(signal,()=>process.exit(1));
let restore, request;
if (admin) {
  request = JSON.parse(await input(1024));
  const lock = 'guard/receiver.lock';
  writeFileSync(lock,String(process.pid),{flag:'wx',mode:0o600});
  process.once('exit',()=>unlinkSync(lock));
  if (existsSync('guard/pending.tar.gz')) {
    const last = JSON.parse(read('guard/last-upload.json'));
    assert(last.pending && Number.isSafeInteger(last.time) && Date.now()-last.time >= 300000,
      'Pending deployment');
  }
  restore = rollbackPlan(request);
}
const target = admin ? restore.target : process.argv[2];
const origin = 'https://'+read('host');
assert(/^https:\/\/[a-z0-9.-]+$/.test(origin));
if (!admin) {
  assert.match(target,managed);
  assert.equal(process.argv[3],origin);
}
const sha = revision(target);
const manifest = JSON.parse(read(target+'/dist/.release.json'));
assert(manifest.mode === 'preview' && manifest.local && manifest.origin === origin,'Expected a hosted preview build');
const previous = readlinkSync('current');
const previousSha = revision(previous);
assert.notEqual(previous,target);
const digest = fingerprint(target), previousDigest = fingerprint(previous);
const backup = await snapshot();
assert.equal(readlinkSync('current'),previous,'Release changed during backup');
if (admin) assert.deepEqual(rollbackPlan(request),restore,'Request changed during backup');

const event = {target,previous,backup,digest,previousDigest,restore,info:restore?.info};
let confirmed = false;
process.prependOnceListener('exit', () => {
  if (!confirmed && readlinkSync('current') === target) {
    swap(previous);
    console.error('Restored', previous);
    try { recordDeployment({...event,status:'failed'}); }
    catch { console.error('Could not log the failed release'); }
  }
});
const timeout = setTimeout(()=>process.exit(1),admin ? 14000 : 90000);
try {
  swap(target);
  if (admin) {
    await verifyRollback(origin,sha);
  } else {
    console.log(previousSha);
    const reply = await input(65544);
    event.info = parseConfirmation(reply);
    assert(reply.endsWith('confirm\n'),'Deployment not confirmed');
  }
  assert.equal(readlinkSync('current'),target,'Another deployment replaced this release');
  recordDeployment({...event,status:'success'});
  confirmed = true;
  if (admin) console.log(sha);
} finally {
  clearTimeout(timeout);
}

// Only rotate this workflow's releases. Never touch manually installed ones.
try {
  const releases = readdirSync('releases', {withFileTypes: true})
    .filter(entry => entry.isDirectory())
    .map(entry => 'releases/' + entry.name)
    .filter(dir => managed.test(dir))
    .map(dir => ({dir, time: statSync(dir).mtimeMs}))
    .sort((a, b) => b.time - a.time);
  for (const {dir} of releases.slice(5)) {
    if (dir !== previous && dir !== target && dir !== readlinkSync('current')) {
      rmSync(dir, {recursive: true});
    }
  }
} catch (error) {
  console.warn('Release cleanup failed:', error.message);
}
