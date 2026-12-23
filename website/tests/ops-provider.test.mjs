import assert from 'node:assert/strict'
import test from 'node:test'
import {provision} from '../ops/provider-oci.mjs'

// No subprocess, service configuration, network or real credentials in this fixture.
const config = {enabled: true, repository: 'example/magnum-website-dev',
  url: 'https://site.example.invalid', registry: 'registry.example.invalid/robotics', port: 4321}
const request = (letter, action = 'deploy') => ({action, repository: config.repository, run: 8,
  url: config.url, sha: letter.repeat(40), image: config.registry + '@sha256:' + letter.repeat(64)})
const first = request('a'), second = request('b')

function fakeHost() {
  const containers = new Map(), calls = []
  let serial = 0
  const state = {calls, containers}
  const ready = async (url, sha) => {
    assert.equal(url, config.url)
    return sha !== state.unhealthy && [...containers.values()].some(row => row.running && row.sha === sha)
  }
  const command = async (args, timeout) => {
    assert.ok(timeout > 0 && timeout <= 12000)
    calls.push(args)
    const id = args.at(-1), verb = args.slice(0, 2).join(' ')
    const row = containers.get(id)
    if (verb === 'pull --quiet') return ''
    if (verb === 'image inspect') return state.wrongLabel ? 'x' : id.slice(-40)
    if (verb === 'container ls') return [...containers.keys()].join('\n')
    if (verb === 'container inspect') return [row.image, row.sha, row.running].join(' ')
    if (verb === 'container create') {
      const handle = String(++serial).padStart(64, '0')
      containers.set(handle, {image: id, sha: id.slice(-40), running: false})
      return handle
    }
    if (verb === 'container start') {
      if (state.startFailure === row.sha) throw new Error('Failed to start')
      row.running = true
    } else if (verb === 'container stop') row.running = false
    else if (verb === 'container rm') {
      assert.ok(!row.running || args.includes('--force'))
      containers.delete(id)
    } else assert.fail('Unexpected operation')
  }
  state.send = (input, settings = config) => provision(input, settings, {command, ready, pause: async () => {}})
  return state
}

test('OCI adapter refuses missing opt-in, preview, different targets, tags and invalid revisions before a command', async () => {
  const host = fakeHost()
  await assert.rejects(host.send(first, {...config, enabled: false}))
  for (const change of [{action: 'preview'}, {action: 'exec'}, {url: 'https://other.invalid'},
    {repository: 'other/magnum-website-dev'}, {image: first.image.replace('robotics', 'other')},
    {image: config.registry + ':latest'}, {sha: 'bad'}, {run: 0}])
    await assert.rejects(host.send({...first, ...change}))
  assert.equal(host.calls.length, 0)
})

test('OCI deployment, idempotent retry, rollback and exact withdrawal', async () => {
  const host = fakeHost()
  const expected = {sha: first.sha, image: first.image, originTls: true}
  assert.deepEqual(await host.send(first), expected)
  assert.deepEqual(await host.send(first), expected)
  assert.equal(host.calls.filter(args => args[1] === 'create').length, 1)
  const launch = host.calls.find(args => args[1] === 'create')
  assert.ok(launch.includes('127.0.0.1:4321:4321') && launch.includes('--read-only'))
  await host.send(second)
  await assert.rejects(host.send(request('a', 'withdraw')), /different version/)
  assert.equal(host.containers.size, 1)
  assert.deepEqual(await host.send(request('a', 'rollback')), expected)
  for (let i = 0; i < 2; i++)
    assert.deepEqual(await host.send(request('a', 'withdraw')), {sha: first.sha, image: first.image, inactive: true})
  assert.equal(host.containers.size, 0)
})

test('OCI failure before or after switching preserves the earlier container. Failed first start leaves none', async () => {
  for (const kind of ['wrongLabel', 'unhealthy', 'startFailure']) {
    const host = fakeHost()
    await host.send(first)
    const id = [...host.containers.keys()][0]
    host[kind] = second.sha
    await assert.rejects(host.send(second))
    assert.equal(host.containers.size, 1)
    assert.deepEqual(host.containers.get(id), {running: true, image: first.image, sha: first.sha})
  }
  const empty = fakeHost()
  empty.unhealthy = first.sha
  await assert.rejects(empty.send(first))
  assert.equal(empty.containers.size, 0)
})

test('OCI adapter stops on ambiguous provider state', async () => {
  const host = fakeHost()
  await host.send(first)
  host.containers.set('c'.repeat(64), {})
  await assert.rejects(host.send(second), /container ID/)
  assert.equal(host.containers.size, 2)
})
