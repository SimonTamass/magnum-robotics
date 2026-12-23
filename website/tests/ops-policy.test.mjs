import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {approvals, checkProposal, classify, members, origin, previewCatalog, previewProof, previewUrl, proposalIssue, revision} from '../ops/policy.mjs'
import {gate} from '../ops/release.mjs'
import {deploy, imageReference, smoke} from '../ops/service.mjs'

const head = 'a'.repeat(40)
const base = 'b'.repeat(40)
const repository = 'example/magnum-website-dev'
const number = 97
const repo = {full_name: repository}
const proposal = {number, base, head}
const pr = {number, state: 'open', base: {ref: 'main', repo, sha: base}, head: {repo, sha: head}}
const artifact = {id: 55, name: 'preview-97-' + head, size_in_bytes: 4096, workflow_run: {id: 8}, expired: false}
const run = {id: 8, path: '.github/workflows/preview.yml', event: 'pull_request_target',
  head_sha: base, status: 'completed', conclusion: 'success', updated_at: '2026-03-01T10:00:00Z'}
const ready = Date.parse(run.updated_at)
const owner = {id: 21, type: 'User', login: 'owner'}
const developer = {id: 24, type: 'User', login: 'developer'}
const comment = (id, user, action, now = ready + id * 1000) => {
  const created = new Date(now).toISOString()
  return {id, user, body: '/' + action + ' ' + head, created_at: created, updated_at: created}
}
const accept = comment(2, owner, 'publica')
const technical = comment(1, developer, 'tehnic')
const policy = {actor: owner.id, trigger: accept.id, ready, head, owners: members('21'), developers: members('24')}

test('preview API catalog omits hidden products, disabled applications and private fields', () => {
  const item = {slug: 'first', name: 'Visible'}
  const catalog = previewCatalog({products: [{...item, published: true, sku: 'private'}, {published: false}],
    applications: [{...item, ean: 'private'}, {enabled: false}]})
  assert.deepEqual(catalog, {products: [{...item, published: true}], applications: [item]})
})

test('allowlist is case-sensitive, exact, mode-aware and checks both sides of renames', () => {
  const change = (path, modes = '100644 100644', kind = 'M') => ':' + modes + ' 012abc ffffff ' + kind + '\0' + path + '\0'
  const allowed = ['catalog', 'content', 'media', 'navigation', 'seo'].map(n => 'src/data/' + n + '.json')
  const good = allowed.map(p => change(p)).join('') + change('public/img/robot-2-pro-800.webp', '000000 100644', 'A')
  assert.deepEqual(classify(good), {count: 6, technical: []})
  const blocked = ['src/data/catalog.json.js', 'src/data/Catalog.json', 'public/media/manual.pdf',
    'public/img/robot.webp', 'public/img/x-320.webp\n', 'public/img/a/b-320.webp', 'package-lock.json',
    '.github/workflows/release.yml', 'src/data/forms.json', 'src/data/../catalog.json', 'ops/policy.mjs']
  assert.deepEqual(classify(blocked.map(p => change(p)).join('')).technical, blocked)
  assert.equal(classify(good + change(allowed[0], '100644 100755')).technical.length, 1)
  assert.equal(classify(good + change('src/application.ts', '100644 000000', 'D')).technical.length, 1)
  assert.throws(() => classify('truncated'))
  assert.throws(() => revision('main'))
  assert.throws(() => members('21,,24'))
})

test('an authorized requester can approve content after preview, regardless of authorship', () => {
  const issue = {number: 14, state: 'open', user: owner, title: 'Rețea', body: '### Modificare\n\n@claude Ascunde codul.'}
  assert.equal(proposalIssue({issue, sender: owner}, policy.owners).requester, owner.id)
  for (const body of ['@claude', 'No action', '@claudex Go', '@claude ' + 'x'.repeat(16000)])
    assert.throws(() => proposalIssue({issue: {...issue, body}, sender: owner}, policy.owners))
  assert.throws(() => proposalIssue({issue, sender: developer}, policy.owners))
  assert.equal(approvals({...policy, comments: [accept]}).owner.id, owner.id)
})

test('technical changes require two distinct humans in order and reject stale/edited/withdrawn decisions', () => {
  const check = (comments, extra) => approvals({...policy, technical: true, comments, ...extra})
  assert.equal(check([technical, accept]).developer.id, developer.id)
  for (const bad of [[], [accept], [comment(3, developer, 'tehnic'), accept],
    [technical, {...accept, user: {...owner, type: 'Bot'}}],
    [technical, {...accept, performed_via_github_app: {id: 6}}],
    [technical, {...accept, body: '/publica ' + base}], [technical, comment(2, owner, 'publica', ready)],
    [technical, {...accept, updated_at: run.updated_at}], [technical, accept, comment(4, owner, 'revoca')],
    [technical, accept, comment(4, developer, 'revoca')], [comment(1, owner, 'tehnic'), accept]])
    assert.throws(() => check(bad))
  assert.throws(() => check([technical, accept], {developers: members('21,24')}))
  assert.throws(() => check([technical, accept], {actor: developer.id}))
  assert.throws(() => check([technical, accept], {trigger: 3}))
})

test('proof requires matching artifact, privileged base workflow, exact commit and open internal PR', () => {
  checkProposal(pr, proposal, repository)
  for (const changed of [{draft: true}, {state: 'closed'}, {head: {...pr.head, sha: base}},
    {head: {...pr.head, repo: null}}, {base: {...pr.base, ref: 'next'}}])
    assert.throws(() => checkProposal({...pr, ...changed}, proposal, repository))
  const proof = {...proposal, artifact, run}
  assert.equal(previewProof(proof), ready)
  for (const change of [{event: 'push'}, {head_sha: head}, {path: 'other'}, {id: 41}, {conclusion: 'skipped'}])
    assert.throws(() => previewProof({...proof, run: {...run, ...change}}))
  assert.throws(() => previewProof({...proof, artifact: {...artifact, expired: true}}))
  assert.throws(() => previewProof({...proof, head: base}))
})

test('release gate fetches paginated comments, rejects late revocations, and re-reads live PR head', async () => {
  process.env.MAGNUM_APPROVER_IDS = '21'
  process.env.DEVELOPER_IDS = '24'
  const ctx = {repository, actor: owner.id, event: {comment: accept}}
  let latest = pr
  let extra = []
  async function github(_repo, path) {
    if (path.startsWith('actions/artifacts?')) return {artifacts: [artifact]}
    if (path === 'actions/runs/8') return run
    if (path.endsWith('&page=1')) return [technical, accept, ...Array(98).fill({})]
    if (path.endsWith('&page=2')) return extra
    if (path === 'pulls/97') return latest
    throw new Error('Unexpected request')
  }
  assert.equal((await gate(ctx, proposal, true, github)).pr, number)
  extra = [comment(3, developer, 'revoca')]
  await assert.rejects(gate(ctx, proposal, true, github), /technical approval/)
  extra = []
  latest = {...pr, state: 'closed'}
  await assert.rejects(gate(ctx, proposal, true, github), /stale/)
})

test('deployment adapter uses HTTPS, an audience-specific OIDC token, digest and live TLS smoke checks', async () => {
  const url = 'https://magnum.example'
  const image = 'registry.example/site/robotics@sha256:' + 'd'.repeat(64)
  const data = {url, sha: head, image, rollback: false}
  const ctx = {repository, run: 44}
  const root = 'https://ops.example'
  process.env.MAGNUM_GATEWAY = root
  process.env.ACTIONS_ID_TOKEN_REQUEST_URL = 'https://actions.example/token?x=1'
  process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN = 'fixture'
  let originTls = true
  const mock = async (target, options) => {
    assert.equal(options.redirect, 'error')
    if (String(target).startsWith('https://actions.example/token')) {
      assert.equal(target.searchParams.get('audience'), root)
      return Response.json({value: 'token-for-ops'})
    }
    if (target === root + '/v1/deploy') {
      assert.equal(options.headers.authorization, 'Bearer token-for-ops')
      assert.deepEqual(JSON.parse(options.body), {...data, ...ctx})
      return Response.json({sha: head, image, originTls})
    }
    assert.ok(!options.headers.authorization)
    if (target === url + '/healthz') return Response.json({revision: head})
    assert.equal(target, url + '/ro/')
    return new Response('<html lang="ro">', {headers: {'strict-transport-security': 'max-age=123',
      'content-security-policy': "default-src 'self'"}})
  }
  await deploy(data, ctx, mock)
  originTls = false
  await assert.rejects(deploy(data, ctx, mock), /TLS/)
  await assert.rejects(smoke(url, base, mock), /revision/)
  assert.equal(previewUrl(head, 'preview.example'), 'https://' + head + '.preview.example')
  for (const invalid of ['http://example.org', 'https://u:p@example.org', 'https://x.example/path', 'https://x.example/#x'])
    assert.throws(() => origin(invalid))
  assert.throws(() => imageReference('registry.example/site:latest'))
})

test('workflows pin external actions, do not check out PR code or retain credentials', () => {
  for (const name of ['preview', 'proposal', 'release', 'backup']) {
    const source = readFileSync(new URL('../.github/workflows/' + name + '.yml', import.meta.url), 'utf8')
    assert.match(source, /persist-credentials: false/)
    assert.doesNotMatch(source, /ref: .*pull_request|secrets: inherit|run: .*\$\{\{/)
    for (const [, ref] of source.matchAll(/uses: (actions\/\S+)/g)) assert.match(ref, /@[a-f0-9]{40}$/)
    if (name === 'preview' || name === 'proposal') assert.doesNotMatch(source, /secrets\.|production|PROMOTION_TOKEN/)
  }
})
