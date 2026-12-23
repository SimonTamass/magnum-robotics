import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {dispatch, provider} from '../ops/gateway.mjs'

const sha = '2'.repeat(40)
const base = '1'.repeat(40)
const repository = 'example/magnum-website-dev'
const ctx = {repository, base, run: 13, actor: 42, event: 'pull_request_target'}
const url = 'https://' + sha + '.preview.example.invalid'
const location = 'https://storage.example.invalid/archive?temporary=example'
const release = {mode: 'preview', origin: url, analytics: false, hashes: {}, redirects: {}}
const catalog = {products: [{name: 'Fixture', slug: 'fixture', published: true}], applications: []}
const source = path => fileURLToPath(new URL('../' + path, import.meta.url))
const python = process.env.PREVIEW_PYTHON || (process.platform === 'win32' ? 'python' : '/usr/bin/python3')

// The candidate uses the actual preview runtime, a synthetic homepage and no customer data.
const names = ['server/index.mjs', 'server/site.mjs', 'server/inquiries/index.mjs',
  'server/inquiries/mail.mjs', 'server/inquiries/storage.mjs', 'server/inquiries/validation.mjs',
  'package.json', 'package-lock.json']
const files = {
  ...Object.fromEntries(names.map(name => [name, readFileSync(source(name), 'utf8')])),
  'dist/ro/index.html': '<html lang="ro"><title>Fixture</title></html>',
  'dist/404.html': 'Missing', 'dist/robots.txt': 'User-agent: *\nDisallow: /\n',
  'dist/.release.json': JSON.stringify(release), 'src/data/catalog.json': JSON.stringify(catalog)
}

const makeArchive = String.raw`
import io, json, sys, tarfile, zipfile
values=json.load(sys.stdin.buffer)
tar=io.BytesIO()
with tarfile.open(fileobj=tar, mode='w', format=tarfile.USTAR_FORMAT) as writer:
    for name in ['dist', 'dist/ro', 'server', 'server/inquiries']:
        entry=tarfile.TarInfo(name)
        entry.type=tarfile.DIRTYPE
        writer.addfile(entry)
    for name, value, *extra in values['entries']:
        data=value.encode('utf8')
        entry=tarfile.TarInfo(name)
        if extra:
            entry.type=extra[0].encode('ascii')
            entry.linkname='dist/404.html'
        entry.size=len(data)
        writer.addfile(entry, io.BytesIO(data))
out=io.BytesIO()
with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED) as package:
    package.writestr(values['name'], tar.getvalue()+bytes(values['trailing']))
    if values['extra']:
        package.writestr('other', 'unexpected')
sys.stdout.buffer.write(out.getvalue())
`
function archive({replace = {}, add = [], name = 'dist.tar', extra = false, trailing = []} = {}) {
  const entries = [...Object.entries({...files, ...replace}), ...add]
  return execFileSync(python, ['-I', '-S', '-B', '-c', makeArchive], {
    input: JSON.stringify({entries, name, extra, trailing}), windowsHide: true
  })
}

function setup(t, bytes = archive()) {
  const root = mkdtempSync(join(tmpdir(), 'preview-test-'))
  t.after(() => rmSync(root, {recursive: true, force: true}))
  const config = {DEV_TOKEN_FILE: join(root, 'fixture'), PREVIEW_ARTIFACT_HOSTS: 'storage.example.invalid',
    PREVIEW_DOMAIN: 'preview.example.invalid', PREVIEW_PYTHON: process.env.PREVIEW_PYTHON}
  writeFileSync(config.DEV_TOKEN_FILE, 'dummy-token')
  const digest = createHash('sha256').update(bytes).digest('hex')
  const data = {url, repository, run: ctx.run, sha, artifact: 8, pr: 9, digest}
  const repo = {full_name: repository}
  const pull = {number: 9, state: 'open', base: {repo, ref: 'main', sha: base}, head: {repo, sha}}
  const meta = {id: 8, digest: 'sha256:' + digest, size_in_bytes: bytes.length, expired: false,
    name: 'preview-9-' + sha, workflow_run: {id: ctx.run}}
  const calls = []
  const api = async path => {
    calls.push(path)
    if (path === 'pulls/9') return pull
    assert.equal(path, 'actions/artifacts/8')
    return meta
  }
  const transfer = {bytes, location}
  const fetcher = async (target, options) => {
    if (typeof target === 'string') {
      calls.push('ticket')
      assert.equal(target, 'https://api.github.com/repos/' + repository + '/actions/artifacts/8/zip')
      assert.equal(options.redirect, 'manual')
      assert.equal(options.headers.authorization, 'Bearer dummy-token')
      return new Response(null, {status: 302, headers: {location: transfer.location}})
    }
    calls.push('archive')
    assert.equal(target.href, location)
    assert.equal(options.headers.authorization, undefined)
    assert.equal(options.redirect, 'error')
    return new Response(transfer.bytes)
  }
  const send = runProvider => dispatch('preview', data, ctx, {api, config, runProvider, fetcher})
  return {send, calls, pull, data, meta, config, transfer}
}

test('authorized GitHub download → verified ZIP and USTAR → provider receipt → cleanup', async t => {
  const {send, calls, data} = setup(t)
  let staged
  const receipt = await send(async payload => {
    staged = payload.sourceDirectory
    assert.deepEqual(Object.keys(payload).sort(), [...Object.keys(data), 'action', 'sourceDirectory'].sort())
    assert.equal(readFileSync(join(staged, 'server/index.mjs'), 'utf8'), files['server/index.mjs'])
    assert.deepEqual(JSON.parse(readFileSync(join(staged, 'src/data/catalog.json'))), catalog)
    if (process.platform !== 'win32') {
      assert.equal(statSync(staged).mode & 0o777, 0o700)
      assert.equal(statSync(join(staged, 'server/index.mjs')).mode & 0o777, 0o400)
    }
    return provider(source('ops/provider-demo.mjs'), payload)
  })
  assert.deepEqual(receipt, {sha, url, digest: data.digest})
  assert.deepEqual(calls, ['pulls/9', 'actions/artifacts/8', 'ticket', 'archive', 'pulls/9'])
  assert.equal(existsSync(staged), false)
})

test('unauthorized, oversized or cross-run package never obtains a download URL', async t => {
  const {send, pull, config, calls, meta} = setup(t)
  pull.head.repo = {full_name: 'example/fork'}
  await assert.rejects(send(), /forked/)
  pull.head.repo = pull.base.repo
  meta.workflow_run.id++
  await assert.rejects(send(), /Unverified artifact/)
  meta.workflow_run.id--
  config.PREVIEW_ARTIFACT_HOSTS = '*.invalid'
  await assert.rejects(send(), /exact preview/)
  meta.size_in_bytes = 521 * 1024 ** 2
  await assert.rejects(send(), /Invalid artifact parameters/)
  assert.equal(calls.includes('ticket'), false)
})

test('no forwarding credentials to redirected host, no unlisted host, no unverified content', async t => {
  const {send, calls, transfer} = setup(t)
  for (const address of [location.replace('https:', 'http:'), 'https://other.invalid/', 'https://example@storage.example.invalid/']) {
    transfer.location = address
    await assert.rejects(send(), /Unapproved artifact host/)
  }
  assert.equal(calls.includes('archive'), false)
  transfer.location = location
  transfer.bytes[0] ^= 1
  await assert.rejects(send(), /digest or size mismatch/)
  transfer.bytes = Buffer.concat([transfer.bytes, Buffer.from('!')])
  await assert.rejects(send(), /exceeds expected size/)
})

test('archive restrictions apply even when the API confirms the exact digest', async t => {
  for (const fixture of [
    {name: '../dist.tar'}, {extra: true}, {trailing: [1, ...Array(511).fill(0)]},
    {add: [['../escape.html', 'x']]}, {add: [['/absolute.txt', 'x']]},
    {add: [['dist/../escape.html', 'x']]}, {add: [['dist/other\\bad.txt', 'x']]},
    {add: [['dist/alias.html', '', '2']]}, {add: [['dist/alias.html', '', '1']]},
    {add: [['dist/.env', 'x']]}, {add: [['dist/404.HTML', 'x']]}, {add: [['dist/404.html', 'x']]},
    {add: [['server/node_modules/dep.mjs', 'x']]}, {add: [['ops/actions.mjs', 'x']]},
    {replace: {'dist/robots.txt': 'User-agent: *\nAllow: /\n'}},
    {replace: {'dist/.release.json': JSON.stringify({...release, mode: 'production'})}},
    {replace: {'dist/.release.json': JSON.stringify({...release, origin: 'https://wrong.invalid'})}},
    {replace: {'src/data/catalog.json': JSON.stringify({...catalog, private: 'extra'})}},
    {replace: {'src/data/catalog.json': JSON.stringify({products: [{published: false}], applications: []})}}
  ]) {
    await assert.rejects(setup(t, archive(fixture)).send(), /Rejected preview package/, JSON.stringify(fixture))
  }
})

test('a stale PR aborts after transfer, provider failures still remove the staging directory', async t => {
  const {send, calls, pull} = setup(t)
  let staged
  await assert.rejects(send(async payload => {
    staged = payload.sourceDirectory
    throw new Error('provider failed')
  }), /provider failed/)
  assert.equal(existsSync(staged), false)
  let checks = 0
  Object.defineProperty(pull.head, 'sha', {get: () => ++checks === 1 ? sha : base})
  await assert.rejects(send(), /PR is stale/)
  assert.equal(calls.at(-1), 'pulls/9')
  assert.equal(checks, 2)
})

// Runs only in the isolated Docker test provider. No exposed ports and no network.
const probe = String.raw`
import {spawn} from 'node:child_process'
import {get} from 'node:http'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const child = spawn(process.execPath, ['server/index.mjs'], {stdio: ['ignore', 'pipe', 'inherit']})
const host = new URL(process.env.SITE_URL).host
const request = path => new Promise((resolve, reject) => {
  get('http://127.0.0.1:4321' + path, {headers: {host}}, async response => {
    const chunks = []
    for await (const chunk of response) chunks.push(chunk)
    resolve({headers: response.headers, status: response.statusCode, body: Buffer.concat(chunks).toString()})
  }).on('error', reject)
})
try {
  await once(child.stdout, 'data', {signal: AbortSignal.timeout(10000)})
  const status = await request('/healthz')
  assert.equal(status.status, 200)
  assert.deepEqual(JSON.parse(status.body), {ok:true, revision:process.env.RELEASE_SHA})
  const page = await request('/ro/')
  assert.equal(page.status, 200)
  assert.match(page.body, /Fixture/)
  assert.match(page.headers['x-robots-tag'], /noindex/)
  const api = await request('/api/challenge')
  assert.equal(api.status, 200)
  assert.equal(api.headers['cache-control'], 'no-store')
  assert.equal(JSON.parse(api.body).mode, 'preview')
  assert.equal((await request('/.release.json')).status, 404)
  console.log('verified')
} finally {
  child.kill('SIGTERM')
}
`

test('offline Docker provider starts actual server, page, isolated inquiry API and health from staged package',
  {skip: process.env.PREVIEW_DOCKER_TEST !== '1'}, async t => {
    const {send} = setup(t)
    await send(async payload => {
      const user = process.getuid?.() || 1000
      const result = execFileSync('docker', ['run', '--rm', '--pull=never', '--network=none', '--read-only',
        '--user=' + user + ':' + user, '--cap-drop=ALL', '--security-opt=no-new-privileges',
        '--pids-limit=64', '--cpus=1', '--memory=256m', '--workdir=/candidate',
        '--mount', 'type=bind,source=' + payload.sourceDirectory + ',target=/candidate,readonly',
        '--mount', 'type=bind,source=' + source('node_modules/nodemailer') + ',target=/node_modules/nodemailer,readonly',
        '-e', 'SITE_MODE=preview', '-e', 'SITE_URL=' + payload.url, '-e', 'RELEASE_SHA=' + payload.sha,
        'node:24-bookworm', 'node', '--input-type=module', '-e', probe],
      {encoding: 'utf8', windowsHide: true, timeout: 30000})
      assert.equal(result.trim(), 'verified')
      return {url: payload.url, sha: payload.sha, digest: payload.digest}
    })
  })
