import test from 'node:test';
import assert from 'node:assert/strict';
import {assertForward, checkComponents} from '../ops/hosted/preview-status.mjs';

const local = octet => 'https://' + [127, 0, 0, octet].join('.');
const url = local(1);
const state = {setup: false, environment: 'hosted', setupRequiresToken: true};
const asset = (type, body, status = 200) => new Response(body, {status, headers: {'content-type': type}});
const redirect = (location, status = 302) => new Response(null, {status, headers: {location}});
const routes = {
  '/admin/app.js': () => asset('text/javascript; charset=utf-8', 'export {};'),
  '/admin/style.css': () => asset('text/css; charset=utf-8', 'body { margin: 0 }'),
  '/admin/api/state': () => Response.json(state),
  '/favicon.svg': () => asset('image/svg+xml', '<svg/>'),
  '/login': () => redirect('/admin/#autentificare'),
  '/register': () => redirect(url + '/admin/#inregistrare')
};

function probe(overrides = {}, seen = new Set()) {
  const responses = {...routes, ...overrides};
  return checkComponents(url, async (address, options = {}) => {
    const {origin, pathname} = new URL(address);
    assert.equal(origin, url);
    assert.equal(options.method ?? 'GET', 'GET');
    assert(Object.hasOwn(responses, pathname), pathname);
    seen.add(pathname);
    return responses[pathname]();
  });
}

test('hosted status checks each public component and both account redirects', async () => {
  const seen = new Set();
  await probe({}, seen);
  assert.deepEqual(seen, new Set(Object.keys(routes)));
});

test('unavailable assets, empty admin files and HTML fallbacks fail the preview check', async () => {
  for (const [path, type] of [['/admin/app.js', 'text/javascript'], ['/admin/style.css', 'text/css'],
    ['/favicon.svg', 'image/svg+xml']]) {
    await assert.rejects(probe({[path]: () => asset(type, 'unavailable', 503)}), path);
    await assert.rejects(probe({[path]: () => asset('text/html', '<html></html>')}), path);
    if (path.startsWith('/admin/')) await assert.rejects(probe({[path]: () => asset(type, '')}), path);
  }
});

test('the admin API must return an initialized anonymous hosted state', async () => {
  for (const change of [{setup: true}, {environment: 'local'}, {setupRequiresToken: false}, {me: {id: 1}}]) {
    await assert.rejects(probe({'/admin/api/state': () => Response.json({...state, ...change})}));
  }
  await assert.rejects(probe({'/admin/api/state': () => Response.json(state, {status: 403})}));
  await assert.rejects(probe({'/admin/api/state': () => asset('application/json', '{')}));
});

test('account redirects reject the wrong form, host or HTTP status', async () => {
  await assert.rejects(probe({'/login': () => redirect('/admin/#inregistrare')}));
  await assert.rejects(probe({'/register': () => redirect(local(2) + '/admin/#inregistrare')}));
  await assert.rejects(probe({'/login': () => redirect('/admin/#autentificare', 301)}));
  await assert.rejects(probe({'/register': () => new Response(null, {status: 302})}));
});

const live = 'a'.repeat(40);
const head = 'b'.repeat(40);
const forward = {status: 'ahead', merge_base_commit: {sha: live}};

test('an unchanged deployment needs no comparison and a descendant compares live to head', async () => {
  await assertForward(live, live, async () => assert.fail('Unexpected comparison'));
  const calls = [];
  await assertForward(live, head, async (base, target) => {
    calls.push([base, target]);
    return forward;
  });
  assert.deepEqual(calls, [[live, head]]);
});

test('a different head requires positive proof that the live commit is its ancestor', async () => {
  for (const result of [{}, {status: 'ahead'}, {...forward, merge_base_commit: {sha: head}},
    ...['behind', 'diverged', 'identical'].map(status => ({...forward, status}))]) {
    await assert.rejects(assertForward(live, head, async () => result));
  }
  await assert.rejects(assertForward(live, head, async () => { throw Error('Comparison unavailable'); }));
});

test('invalid revision IDs are rejected even when equal or reported as ancestors', async () => {
  for (const bad of [live.slice(0, 7), 'z'.repeat(40)]) {
    await assert.rejects(assertForward(bad, bad, async () => forward));
    await assert.rejects(assertForward(live, bad, async () => forward));
    await assert.rejects(assertForward(bad, head, async () => ({...forward, merge_base_commit: {sha: bad}})));
  }
});
