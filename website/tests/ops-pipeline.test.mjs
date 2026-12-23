import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync, sign} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'
import {dispatch, provider, verifier} from '../ops/gateway.mjs'
import {publish, rollbackTime} from '../ops/release.mjs'
import {previewSmoke} from '../ops/service.mjs'

const base = '1'.repeat(40)
const sha = '2'.repeat(40)
const current = '3'.repeat(40)
const next = '4'.repeat(40)
const digest = '5'.repeat(64)
const repository = 'example/magnum-website-dev'
const run = 13
const url = 'https://site.example.invalid'
const image = 'registry.example.invalid/robotics@sha256:' + digest
const root = 'https://gateway.example.invalid'
const config = {
  MAGNUM_APPROVER_IDS: '42', DEVELOPER_IDS: '99', SITE_URL: url, REGISTRY_IMAGE: 'registry.example.invalid/robotics',
  PREVIEW_DOMAIN: 'preview.example.invalid'
}
const sample = fileURLToPath(new URL('../ops/provider-demo.mjs', import.meta.url))
const runProvider = data => provider(sample, data)
const ctx = {repository, run, actor: 42, event: 'issue_comment', base}
const preview = {repository, run, sha, url: 'https://' + sha + '.preview.example.invalid', pr: 9, artifact: 8, digest}
const publication = {sha, url, current, next, image, rollback: false}

test('gateway accepts a signed OIDC assertion only once for the configured workflow, repo, audience, run and environment', async () => {
  const {publicKey, privateKey} = generateKeyPairSync('rsa', {modulusLength: 2048})
  const keys = async () => [{kid: 'test', ...publicKey.export({format: 'jwk'})}]
  const validate = verifier('deploy', {repository, repositoryId: 5, ownerId: 9, audience: root}, keys)
  const claims = {
    iss: 'https://token.actions.githubusercontent.com', aud: root, iat: 100, exp: 400, nbf: 100, jti: 'unique',
    repository, repository_id: '5', repository_owner_id: '9', repository_visibility: 'private',
    run_id: String(run), run_attempt: '1', environment: 'production', event_name: 'issue_comment',
    workflow_ref: repository + '/.github/workflows/release.yml@refs/heads/main',
    workflow_sha: base, sha: base, ref: 'refs/heads/main', actor_id: '42'
  }
  const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const token = (patch, alg = 'RS256') => {
    const data = encode({alg, kid: 'test'}) + '.' + encode({...claims, ...patch})
    return data + '.' + sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url')
  }
  const input = {repository, run}
  for (const patch of [{aud: url}, {exp: 160}, {nbf: 199}, {repository_visibility: 'public'}, {repository_id: 6},
    {repository_owner_id: 10}, {event_name: 'issues'}, {run_attempt: 2}, {environment: 'preview'},
    {workflow_ref: 'other'}, {ref: 'refs/heads/other'}, {sha}, {run_id: 14}]) {
    await assert.rejects(validate(token(patch), input, 180))
  }
  await assert.rejects(validate(token({}, 'none'), input, 180))
  const valid = token({})
  await assert.rejects(validate(valid.slice(0, -6) + 'AAAAAA', input, 180))
  assert.deepEqual(await validate(valid, input, 180), ctx)
  await assert.rejects(validate(valid, input, 180), /Replayed/)
})

test('invalid artifact metadata rejected before transfer, revision, noindex and isolated API checks', async () => {
  const meta = {id: 8, digest: 'sha256:' + digest, name: 'preview-9-' + sha,
    expired: false, workflow_run: {id: run}}
  const repo = {full_name: repository}
  const pull = {number: 9, state: 'open', base: {repo, ref: 'main', sha: base}, head: {repo, sha}}
  const api = async path => path === 'pulls/9' ? pull : path === 'actions/artifacts/8' ? meta : null
  const send = patch => dispatch('preview', {...preview, ...patch}, ctx, {api, config, runProvider})
  await assert.rejects(send(), /Invalid numeric ID/)
  await assert.rejects(send({url}))
  await assert.rejects(send({digest: '3'.repeat(64)}))
  meta.expired = true
  await assert.rejects(send())
  let robots = 'noindex, nofollow'
  let mode = 'preview'
  const check = () => previewSmoke(preview.url, sha, async (address, options) => {
    assert.equal(options.redirect, 'error')
    assert.ok(!options.headers.authorization)
    if (address.endsWith('/healthz')) return Response.json({ok: true, revision: sha})
    if (address.endsWith('/ro/')) return new Response('<html lang="ro">', {headers: {'x-robots-tag': robots}})
    assert.equal(address, preview.url + '/api/challenge')
    return Response.json({mode}, {headers: {'cache-control': 'no-store'}})
  })
  await check()
  robots = 'index'
  await assert.rejects(check(), /indexable/)
  robots = 'noindex'
  mode = 'production'
  await assert.rejects(check(), /isolated/)
  const script = readFileSync(new URL('../ops/preview.mjs', import.meta.url), 'utf8')
  assert.match(script, /dist\.tar dist server package\.json package-lock\.json -C \/meta src\/data\/catalog\.json/)
})

test('provider sample refuses real targets and the adapter rejects unknown actors, registries and dispatches', async () => {
  await assert.rejects(runProvider({...publication, repository, run, action: 'deploy', url: 'https://example.org'}))
  const send = (change, actor = ctx) => dispatch('deploy', {...publication, ...change}, actor, {config, runProvider})
  await assert.rejects(send({}, {...ctx, actor: 84}))
  for (const bad of [{DEVELOPER_IDS: '42'}, {MAGNUM_APPROVER_IDS: '42,44,46'}]) {
    await assert.rejects(dispatch('deploy', {...publication, rollback: true}, {...ctx, event: 'workflow_dispatch'},
      {config: {...config, ...bad}, runProvider}), /MAGNUM approvers/)
  }
  await assert.rejects(send({image: image.replace('robotics', 'unrelated')}))
  await assert.rejects(send({}, {...ctx, event: 'workflow_dispatch'}))
  assert.deepEqual(await send({rollback: true}, {...ctx, event: 'workflow_dispatch'}), {image, sha, originTls: true})
})

function deployment(t) {
  const fixture = {MAGNUM_GATEWAY: root, ACTIONS_ID_TOKEN_REQUEST_URL: 'https://actions.example.invalid/token',
    ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'fixture'}
  Object.assign(process.env, fixture)
  t.after(() => { for (const key of Object.keys(fixture)) delete process.env[key] })
  const calls = []
  let active
  const fetcher = async (target, options) => {
    if (String(target).startsWith('https://actions.example.invalid/token')) return Response.json({value: 'fake'})
    if (target === root + '/v1/deploy') {
      const data = JSON.parse(options.body)
      const response = await dispatch('deploy', data, ctx, {
        config,
        runProvider: async payload => {
          calls.push(payload.action)
          active = payload.action === 'withdraw' ? undefined : payload.sha
          return runProvider(payload)
        }
      })
      return Response.json(response)
    }
    if (target === url + '/healthz') return Response.json({revision: active})
    assert.equal(target, url + '/ro/')
    return new Response('<html lang="ro">', {headers: {'strict-transport-security': 'max-age=123',
      'content-security-policy': "default-src 'self'"}})
  }
  const go = (change, operations) => publish({...publication, ...change}, ctx, {
    fetcher, log: () => {}, push: () => { throw new Error('Git write unavailable') }, readMain: () => current, ...operations
  })
  return {calls, go, active: () => active}
}

test('first deployment succeeds but Git fails → withdraw the matching release and fail the run', async t => {
  const {go, calls, active} = deployment(t)
  await assert.rejects(go(), /Git write unavailable/)
  assert.deepEqual(calls, ['deploy', 'withdraw'])
  assert.equal(active(), undefined)
})

test('later failure → restore the prior image, never undo a confirmed or concurrent Git write', async t => {
  const {go, calls, active} = deployment(t)
  const previous = {sha: base, image: image.replace(digest, '8'.repeat(64))}
  await assert.rejects(go({previous}), /Git write unavailable/)
  assert.equal(active(), base)
  assert.deepEqual(calls, ['deploy', 'rollback'])
  await go({}, {readMain: () => next})
  assert.equal(active(), sha)
  await assert.rejects(go({}, {readMain: () => '0'.repeat(40)}), /concurrent/)
  assert.deepEqual(calls, ['deploy', 'rollback', 'deploy', 'deploy'])
  assert.deepEqual(rollbackTime('1970-01-01T00:00:00Z', 60000), {elapsedMs: 60000, withinMinute: true})
  assert.equal(rollbackTime('1970-01-01T00:00:00Z', 60001).withinMinute, false)
})
