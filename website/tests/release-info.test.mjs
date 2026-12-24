import test from 'node:test';
import assert from 'node:assert/strict';
import {buildReleaseInfo, releaseInfoLine, validateReleaseInfo} from '../ops/hosted/release-info.mjs';

const env = {
  GITHUB_REPOSITORY: 'example/team-site',
  GITHUB_ACTOR_ID: '19', GITHUB_ACTOR: 'release-bot[bot]', GITHUB_TRIGGERING_ACTOR: 'release-bot[bot]'
};
const github = {id: '19', login: env.GITHUB_ACTOR};
const comparison = {
  files: [{filename: 'website/admin/app.js', patch: 'private patch'}, {filename: 'website/server/admin/index.mjs'}],
  commits: [
    {author: {id: 42, login: 'author', email: 'hidden@example.test'}, commit: {message: 'First change'}},
    {author: {id: 42, login: 'author'}, commit: {message: 'Traduceri în română\n\nLong description'}},
    {author: null, commit: {message: 'Merge pull request #7 from example/feature',
      author: {name: 'spoofed', email: 'nobody@example.test', id: 8, login: 'fake'}}}
  ]
};

test('deployment actor is separate from deduplicated GitHub authors and an optional rerun initiator', () => {
  const info = buildReleaseInfo(comparison, env);
  assert.deepEqual(info, {
    repo: env.GITHUB_REPOSITORY, summary: 'Traduceri în română', github,
    files: comparison.files.map(f => f.filename), total: 2, authors: [{id: '42', login: 'author'}]
  });
  const rerun = buildReleaseInfo(comparison, {...env, GITHUB_TRIGGERING_ACTOR: 'rerunner'});
  assert.deepEqual(rerun, {...info, triggeredBy: 'rerunner'});
  assert.throws(() => buildReleaseInfo(comparison, {...env, GITHUB_ACTOR_ID: undefined}));
  assert.throws(() => buildReleaseInfo(comparison, {...env, GITHUB_TRIGGERING_ACTOR: 'admin\nconfirm'}));
});

test('redeploying an unchanged commit records an explicit event with no invented changes', () => {
  const info = buildReleaseInfo(null, env);
  assert.deepEqual(info, {repo: env.GITHUB_REPOSITORY, github, authors: [], files: [],
    total: 0, summary: 'Republicarea aceleiași versiuni'});
  assert.equal(validateReleaseInfo({...info, github: null}).github, null);
});

test('the guard retains only public account fields and cannot import local identity or backup metadata', () => {
  const info = buildReleaseInfo(comparison, env);
  const extra = {actorId: 1, _target: '/private', backupAt: 123, sha: 'a'.repeat(40), source: 'mcp'};
  assert.deepEqual(validateReleaseInfo({
    ...info, ...extra, github: {...github, ...extra}, authors: [{...info.authors[0], ...extra}]
  }), info);
});

test('the guard rejects unsafe or inconsistent metadata', () => {
  const info = buildReleaseInfo(null, env);
  for (const patch of [
    {repo: 'a/..'}, {repo: 'a/b/c'}, {repo: 'a/b?redirect'}, {repo: null},
    {github: {id: '0', login: 'user'}}, {github: {id: '12', login: 'spoof\n'}}, {github: undefined},
    {triggeredBy: '../me'}, {authors: [github, github]}, {authors: [null]}, {authors: {}},
    {summary: 'with\nnewline'}, {summary: 'bad\u202Etitle'}, {summary: ' '}, {summary: 'a'.repeat(321)},
    {files: ['a'], total: 0}, {files: ['a', 'a'], total: 2}, {files: ['a'], total: 2},
    {total: -1}, {total: 0.1}, {total: '1'}, {truncated: 'yes'}
  ]) assert.throws(() => validateReleaseInfo({...info, ...patch}), /Invalid release metadata/);
  for (const path of ['..', '/abs', 'a/../b', 'a\\b', 'a//b', './data', 'a\nb', 'C:/temp', 'x'.repeat(513)]) {
    assert.throws(() => validateReleaseInfo({...info, files: [path], total: 1}), /Invalid release metadata/);
  }
});

test('the metadata line stays bounded in UTF-8 bytes and round-trips independently of the confirmation', () => {
  const files = Array.from({length: 300}, (_, i) => ({filename: 'website/' + 'ș'.repeat(460) + i}));
  const commits = Array.from({length: 35}, (_, i) => ({
    author: {id: i + 1, login: 'account-' + i}, commit: {message: 'm'.repeat(318) + '🚀🚀\nconfirm\n'}
  }));
  const info = buildReleaseInfo({files, commits}, env);
  assert.equal(info.total, 300);
  assert.equal(info.truncated, true);
  assert.equal(info.authors.length, 30);
  assert(info.files.length > 0 && info.files.length < info.total);
  assert(info.summary.length <= 320 && info.summary.endsWith('…'));
  const line = releaseInfoLine(info);
  assert.match(line, /^meta [A-Za-z0-9_-]+\n$/);
  assert(Buffer.byteLength(line) <= 65536);
  assert.deepEqual(JSON.parse(Buffer.from(line.slice(5, -1), 'base64url')), info);
  assert.throws(() => validateReleaseInfo({...info, files: files.map(f => f.filename)}));
});

test('missing API details and unsafe names are marked partial without fabricating identities', () => {
  const info = buildReleaseInfo({files: [{filename: 'bad\nname'}, {filename: 'ok'}], commits: [
    {author: {id: Number.MAX_SAFE_INTEGER + 2, login: 'unreliable'}, commit: {message: 'API\u0000update'}}
  ]}, env);
  assert.equal(info.truncated, true);
  assert.equal(info.total, 2);
  assert.deepEqual(info.files, ['ok']);
  assert.deepEqual(info.authors, []);
  assert.equal(info.summary, 'API update');
  assert.equal(buildReleaseInfo({commits: []}, env).truncated, true);
  assert.equal(buildReleaseInfo({files: [], commits: [], total_commits: 1}, env).truncated, true);
});
