// Runs under /private/magnum. The SSH client must confirm the new release
// over stdin after testing it from outside the hosting network.
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, readlinkSync, renameSync, rmSync, statSync, symlinkSync} from 'node:fs';
import {snapshot} from './snapshot.mjs';

process.umask(0o077);
const [target, origin] = process.argv.slice(2);
const read = path => readFileSync(path, 'utf8').trim();
const revision = dir => {
  const sha = read(dir + '/REVISION');
  assert.match(sha, /^[a-f0-9]{40}$/);
  return sha;
};
const swap = dir => {
  const next = '.current-' + process.pid;
  symlinkSync(dir, next);
  renameSync(next, 'current');
};

const managed = /^releases\/auto-([a-f0-9]{40})-\d+-\d+$/;
assert.match(target, managed);
assert.equal(managed.exec(target)[1], revision(target));
assert.equal(origin, 'https://' + read('host'));
const manifest = JSON.parse(read(target + '/dist/.release.json'));
assert(manifest.mode === 'preview' && manifest.local && manifest.origin === origin,
  'Expected a hosted preview build for this site');

const previous = readlinkSync('current');
assert(managed.test(previous) || /^releases\/[a-f0-9]{40}$/.test(previous), 'Unknown current release');
const previousSha = revision(previous);
assert.notEqual(previous, target);
await snapshot();
assert.equal(readlinkSync('current'), previous, 'Release changed during backup');

// Synchronous recovery also covers a dropped SSH session and a stalled runner.
let confirmed = false;
process.prependOnceListener('exit', () => {
  if (!confirmed && readlinkSync('current') === target) {
    swap(previous);
    console.error('Restored', previous);
  }
});
for (const signal of ['SIGHUP', 'SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(1));
const timeout = setTimeout(() => process.exit(1), 90000);
swap(target);
console.log(previousSha);
let reply = '';
for await (const chunk of process.stdin) {
  assert(reply.length + chunk.length <= 8, 'Invalid confirmation length');
  reply += chunk.toString('utf8');
}
clearTimeout(timeout);
assert.equal(reply, 'confirm\n', 'Deployment not confirmed');
assert.equal(readlinkSync('current'), target, 'Another deployment replaced this release');
confirmed = true;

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
