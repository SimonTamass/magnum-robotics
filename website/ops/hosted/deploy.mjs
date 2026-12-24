import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';
import {origin, positiveId, revision} from '../policy.mjs';
import {github, report, required} from '../service.mjs';
import {activeRevision, assertForward, compareRevisions, inspectPreview} from './preview-status.mjs';
import {buildReleaseInfo, releaseInfoLine} from './release-info.mjs';

export async function verify(url, sha, fetcher = fetch, wait = delay) {
  // The old Node listener polls the symlink once per second. The first
  // HTTPS request after it stops also wakes the new process via PHP.
  for (let attempt = 1; attempt <= 4; attempt++) {
    await wait(2000);
    const signal = AbortSignal.timeout(15000);
    const get = (address, options) => fetcher(address, {redirect: 'error', ...options, signal});
    try {
      await inspectPreview(url, sha, get);
      return;
    } catch (error) {
      if (attempt === 4) throw error;
      console.warn('Preview not ready:', error.message);
    }
  }
}

export async function confirm(child, url, sha, check = verify, expectedPrevious) {
  const closed = once(child, 'close');
  // A server-side timeout can close the SSH pipe before our reply.
  child.stdin.on('error', () => {});
  const lines = createInterface({input: child.stdout});
  let previous, failure;
  try {
    const first = await lines[Symbol.asyncIterator]().next();
    assert(!first.done, 'Server did not activate the release');
    previous = revision(first.value);
    if (expectedPrevious) assert.equal(previous, expectedPrevious, 'Preview changed during deployment');
    await check(url, sha);
  } catch (error) {
    failure = error;
  }
  child.stdin.end(failure ? '' : 'confirm\n');
  const [code] = await closed;
  if (failure) {
    if (previous) {
      console.error('Deployment failed, checking previous release', previous);
      await check(url, previous).catch(error => {
        throw new AggregateError([failure, error], 'Rollback unconfirmed. Check current and /healthz immediately.');
      });
      console.error('Previous release verified:', previous);
    }
    throw failure;
  }
  assert.equal(code, 0, 'No SSH confirmation. Check current and /healthz before retrying.');
  return previous;
}

async function deploy() {
  assert.equal(required('GITHUB_REF'), 'refs/heads/deploy');
  const sha = revision(required('GITHUB_SHA'));
  const url = origin(required('PREVIEW_URL'));
  const run = positiveId(required('GITHUB_RUN_ID'));
  const attempt = positiveId(required('GITHUB_RUN_ATTEMPT'));
  const release = `${sha} ${run} ${attempt}`;
  const head = async () => revision((await github(required('GITHUB_REPOSITORY'), 'git/ref/heads/deploy')).object.sha);
  const latest = await head();
  if (latest !== sha) return report({skipped: sha, newer: latest});
  const live = await activeRevision(url);
  const comparison = live === sha ? null : await compareRevisions(live, sha);
  await assertForward(live, sha, () => comparison);
  const metadata = releaseInfoLine(buildReleaseInfo(comparison));
  const host = required('SSH_HOST');
  const user = required('SSH_USER');
  const port = positiveId(required('SSH_PORT'));
  assert(/^[a-zA-Z0-9][\w.-]*$/.test(host) && /^[\w][\w.-]*$/.test(user) && port <= 65535,
    'Invalid SSH configuration');
  const temp = required('RUNNER_TEMP');
  const dir = mkdtempSync(join(temp, 'magnum-'));
  try {
    const secretFile = name => {
      const path = join(dir, name);
      writeFileSync(path, required(name).trim().replaceAll('\r', '') + '\n', {mode: 0o600});
      return path;
    };
    const args = ['-T', '-F', '/dev/null', '-p', String(port), '-i', secretFile('SSH_PRIVATE_KEY'),
      '-o', 'UserKnownHostsFile=' + secretFile('SSH_KNOWN_HOSTS'), '-o', 'GlobalKnownHostsFile=/dev/null',
      '-o', 'StrictHostKeyChecking=yes', '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes',
      '-o', 'ConnectTimeout=15', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=3', user + '@' + host];
    const env = {PATH: process.env.PATH};
    // This host drops SSH_ORIGINAL_COMMAND. The key always invokes the
    // operator's receiver, which reads bounded header lines from stdin.
    const transport = [...args, 'magnum-preview-v1'];
    const archive = readFileSync(join(temp, 'hosted.tar.gz'));
    execFileSync('ssh', transport, {
      env, input: Buffer.concat([Buffer.from('upload ' + release + '\n'), archive]), timeout: 120000
    });

    // Queued or re-run jobs must never replace a newer branch head.
    const current = await head();
    if (current !== sha) return report({skipped: sha, newer: current});
    assert.equal(await activeRevision(url), live, 'Preview changed during upload');
    const child = spawn('ssh', transport, {env, stdio: ['pipe', 'pipe', 'inherit'], timeout: 120000});
    child.stdin.write('activate ' + release + '\n' + metadata);
    const previous = await confirm(child, url, sha, verify, live);
    report({deployed: sha, previous, url});
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
}

if (import.meta.main) await deploy();
