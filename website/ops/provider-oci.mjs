// Optional production-only adapter. Run from a trusted installation, never a PR checkout.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {get} from 'node:https'
import {lstatSync, mkdirSync, readFileSync, rmdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import {origin, positiveId, requireThat, revision} from './policy.mjs'
import {imageReference} from './service.mjs'

const root = '/etc/magnum-oci/production'
const lock = '/run/magnum-oci/production.lock'
const runtime = root + '/runtime.env'
const label = 'ro.magnum.production'
const execute = promisify(execFile)
const containerId = value => {
  requireThat(/^[a-f0-9]{64}$/.test(value), 'Invalid container ID')
  return value
}

function configuration() {
  requireThat(process.platform === 'linux' && process.getuid() !== 0, 'Dedicated Linux account required')
  const file = root + '/provider.json'
  for (const path of [file, runtime, root + '/docker/config.json']) {
    const stat = lstatSync(path)
    requireThat(stat.isFile() && stat.nlink === 1 && !(stat.mode & 0o077) &&
      [0, process.getuid()].includes(stat.uid), 'Private service files required')
  }
  return JSON.parse(readFileSync(file, 'utf8'))
}

function check(input, config) {
  requireThat(config.enabled === true && Number.isInteger(config.port) && config.port >= 1024 && config.port <= 65535,
    'Provider is not enabled')
  requireThat(['deploy', 'rollback', 'withdraw'].includes(input.action) &&
    /^[a-zA-Z0-9-]+\/magnum-website-dev$/.test(config.repository) && input.repository === config.repository &&
    origin(config.url) === input.url && typeof input.run === 'number' && positiveId(input.run) &&
    imageReference(input.image).split('@')[0] === config.registry && revision(input.sha),
  'Unexpected operation or destination')
}

// Verify the local origin's HTTPS virtual host directly, independently of the CDN.
function originReady(url, sha) {
  const host = new URL(url).hostname
  return new Promise(resolve => {
    const request = get({
      hostname: '127.0.0.1', port: 443, servername: host, path: '/healthz', agent: false,
      rejectUnauthorized: true, minVersion: 'TLSv1.2', signal: AbortSignal.timeout(1100),
      headers: {host, 'cache-control': 'no-cache'}
    }, response => {
      let body = ''
      response.on('data', chunk => {
        body += chunk
        if (body.length > 4096) response.destroy(new Error('Unexpected health response'))
      })
      response.on('error', () => resolve(false))
      response.on('end', () => {
        try {
          const value = JSON.parse(body)
          resolve(response.statusCode === 200 && value.ok === true && value.revision === sha)
        } catch { resolve(false) }
      })
    })
    request.on('error', () => resolve(false))
  })
}

async function docker(args, timeout) {
  const socket = 'unix:///run/user/' + process.getuid() + '/docker.sock'
  const {stdout} = await execute('/usr/bin/docker', ['--host', socket, '--config', root + '/docker', ...args], {
    env: {PATH: '/usr/local/bin:/usr/bin:/bin'}, timeout, killSignal: 'SIGKILL', maxBuffer: 128 * 1024
  })
  return stdout.trim()
}

export async function provision(input, config, {command, ready, pause = delay}) {
  check(input, config)
  const {action, image, sha, run, url} = input
  const deadline = Date.now() + 26000 // reserve time for compensation within the gateway's 40 s timeout
  const call = (args, limit = 3000) => {
    const timeout = Math.min(limit, deadline - Date.now())
    requireThat(timeout > 0, 'Activation deadline exceeded')
    return command(args, timeout)
  }
  const find = () => call(['container', 'ls', '-aq', '--no-trunc', '--filter', 'label=' + label + '=' + config.repository])
  const inspect = async id => {
    const info = await call(['container', 'inspect', '--format',
      '{{.Config.Image}} {{index .Config.Labels "org.opencontainers.image.revision"}} {{.State.Running}}', id])
    const [current, version, running] = info.split(' ')
    requireThat(imageReference(current).split('@')[0] === config.registry && revision(version) && running === 'true',
      'Unexpected existing service')
    return {image: current, sha: version}
  }
  const previous = await find()
  // Refuse ambiguous, stopped or foreign state. Never remove by a user-supplied name.
  const old = previous && await inspect(containerId(previous))
  const same = old && old.image === image && old.sha === sha
  const receipt = {sha, image, originTls: true}
  if (action === 'withdraw') {
    requireThat(!previous || same, 'Refusing to withdraw a different version')
    if (previous) await call(['container', 'rm', '--force', previous])
    requireThat(!(await find()), 'Withdrawal unconfirmed')
    return {sha, image, inactive: true}
  }
  if (same) {
    requireThat(await ready(url, sha), 'Existing service is unhealthy')
    return receipt
  }
  // Pull the immutable manifest before interrupting service. Credentials stay on the host.
  await call(['pull', '--quiet', image], 12000)
  requireThat(await call(['image', 'inspect', '--format',
    '{{index .Config.Labels "org.opencontainers.image.revision"}}', image]) === sha, 'Image revision mismatch')
  const next = containerId(await call(['container', 'create', '--pull=never', '--restart=unless-stopped',
    '--read-only', '--cap-drop=ALL', '--security-opt=no-new-privileges', '--pids-limit=256',
    '--label', label + '=' + config.repository, '--label', 'ro.magnum.run=' + run,
    '--label', 'ro.magnum.action=' + action, '--publish', '127.0.0.1:' + config.port + ':4321',
    '--env-file', runtime, '--env', 'SITE_MODE=production', '--env', 'SITE_URL=' + url,
    '--env', 'RELEASE_SHA=' + sha, '--env', 'HOST=0.0.0.0', '--env', 'PORT=4321', image]))
  try {
    if (previous) await call(['container', 'stop', '-t', '2', previous], 5000)
    await call(['container', 'start', next])
    const running = await inspect(next)
    requireThat(running.image === image && running.sha === sha, 'Wrong running image')
    let healthy = false
    for (let attempt = 0; attempt < 12 && Date.now() < deadline; attempt++) {
      if (await ready(url, sha)) { healthy = true; break }
      await pause(450)
    }
    requireThat(healthy, 'Origin TLS or health check failed')
  } catch (error) {
    await command(['container', 'rm', '--force', next], 3000)
    if (previous) {
      await command(['container', 'start', previous], 4000)
      for (let i = 0; i < 3; i++) {
        if (await ready(url, old.sha)) throw error
        await pause(350)
      }
      throw new Error('Manual recovery required')
    }
    throw error
  }
  if (previous) await command(['container', 'rm', previous], 3000)
  return receipt
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    let raw = ''
    for await (const chunk of process.stdin) {
      raw += chunk
      requireThat(raw.length <= 8192, 'Invalid request')
    }
    const config = configuration()
    const input = JSON.parse(raw)
    check(input, config)
    mkdirSync(lock, {mode: 0o700})
    try {
      const result = await provision(input, config, {command: docker, ready: originReady})
      process.stdout.write(JSON.stringify(result))
    } finally { rmdirSync(lock) }
  } catch {
    process.stderr.write('OCI operation failed. Verify the active revision, lock and origin before retrying.\n')
    process.exitCode = 1
  }
}
