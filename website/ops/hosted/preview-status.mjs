import assert from 'node:assert/strict';
import {appendFileSync} from 'node:fs';
import {origin, revision} from '../policy.mjs';
import {github, previewSmoke, required} from '../service.mjs';

const request = () => ({
  redirect: 'error', signal: AbortSignal.timeout(15000), headers: {'cache-control': 'no-cache'}
});

export async function activeRevision(url, fetcher = fetch) {
  const response = await fetcher(origin(url) + '/healthz', request());
  assert.equal(response.status, 200, 'Preview health check failed');
  const health = await response.json();
  assert.equal(health.ok, true, 'Preview is not healthy');
  return revision(health.revision);
}

// A release installed independently of GitHub must be reconciled before the next switch.
export async function assertForward(live, head, compare) {
  if (revision(live) === revision(head)) return;
  const result = await compare(live, head);
  assert(result.status === 'ahead' && result.merge_base_commit?.sha === live,
    'The running release is not an ancestor of the deploy head. Reconcile it before deployment.');
}

export const compareRevisions = (live, head) =>
  github(required('GITHUB_REPOSITORY'), 'compare/' + revision(live) + '...' + revision(head));

export async function checkComponents(url, fetcher = fetch) {
  const asset = async (path, type) => {
    const res = await fetcher(url + path, request());
    assert(res.status === 200 && type.test(res.headers.get('content-type') || '') &&
      (await res.arrayBuffer()).byteLength > 0, 'Missing preview asset ' + path);
  };
  const account = async (path, hash) => {
    const res = await fetcher(url + path, {...request(), redirect: 'manual'});
    assert(res.status === 302 && new URL(res.headers.get('location'), url).href === url + '/admin/#' + hash,
      'Incorrect account route ' + path);
  };
  const state = async () => {
    const response = await fetcher(url + '/admin/api/state', request());
    assert.equal(response.status, 200, 'Admin API unavailable');
    const data = await response.json();
    assert(data.environment === 'hosted' && data.setupRequiresToken === true &&
      data.setup === false && !Object.hasOwn(data, 'me'), 'Unexpected anonymous admin state');
  };
  await Promise.all([
    asset('/admin/app.js', /^(text|application)\/javascript\b/i),
    asset('/admin/style.css', /^text\/css\b/i),
    asset('/favicon.svg', /^image\/svg\+xml\b/i),
    account('/login', 'autentificare'), account('/register', 'inregistrare'), state()
  ]);
}

export async function inspectPreview(url, live, fetcher = fetch) {
  await previewSmoke(url, live, fetcher);
  const admin = await fetcher(url + '/admin/', request());
  assert(admin.ok && (await admin.text()).includes('/admin/app.js'), 'Admin page missing');
  await checkComponents(url, fetcher);
}

if (import.meta.main) {
  const url = origin(required('PREVIEW_URL'));
  const action = required('OPERATION');
  assert(['status', 'check', 'deploy'].includes(action), 'Unknown operation');
  const head = revision((await github(required('GITHUB_REPOSITORY'), 'git/ref/heads/deploy')).object.sha);
  const live = await activeRevision(url);
  const summary = text => appendFileSync(required('GITHUB_STEP_SUMMARY'), text + '\n');
  summary('## MAGNUM · ' + action + '\n\n| Verzió | Commit |\n|---|---|');
  summary('| Szerver | `' + live + '` |\n| GitHub deploy | `' + head + '` |\n');
  if (live !== head) summary('A szerver és a telepítési ág verziója eltér.');
  if (action === 'deploy') {
    assert.equal(required('GITHUB_REF'), 'refs/heads/deploy', 'Select the deploy branch to deploy');
    assert.equal(head, revision(required('GITHUB_SHA')), 'The deploy branch has advanced');
    if (required('GITHUB_EVENT_NAME') === 'workflow_dispatch') {
      assert.equal(revision(required('CONFIRM_REVISION')), head, 'Confirm the current deploy commit');
    }
    await assertForward(live, head, compareRevisions);
  }
  await inspectPreview(url, live);
  summary('\nSikeres ellenőrzés. A főoldal, az API, az admin, a belépési és regisztrációs útvonalak, valamint a statikus fájlok elérhetők.');
  appendFileSync(required('GITHUB_OUTPUT'), 'sha=' + head + '\n');
}
