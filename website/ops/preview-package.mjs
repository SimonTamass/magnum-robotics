import {execFile} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtemp, open, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {isAbsolute, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'
import {positiveId, previewUrl, requireThat} from './policy.mjs'

const run = promisify(execFile)
const unpacker = fileURLToPath(new URL('./preview-unpack.py', import.meta.url))
const limit = 520 * 1024 ** 2

// GitHub issues a short-lived URL for the artifact. Never forward the installation
// token or follow further redirects. Fail closed if the storage host has changed.
async function download({repository, artifact, digest, size}, file, config, fetcher) {
  requireThat(/^[a-zA-Z0-9-]+\/magnum-website-dev$/.test(repository) &&
    /^[a-f0-9]{64}$/.test(digest) && positiveId(size) <= limit, 'Invalid artifact parameters')
  const hosts = (config.PREVIEW_ARTIFACT_HOSTS || '').split(',').map(host => host.trim())
  requireThat(hosts.every(host => /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(host)),
    'Configure exact preview download hosts')
  requireThat(config.DEV_TOKEN_FILE && isAbsolute(config.DEV_TOKEN_FILE), 'Token file path required')
  const token = (await readFile(config.DEV_TOKEN_FILE, 'utf8')).trim()
  requireThat(token, 'Installation token unavailable')
  const endpoint = 'https://api.github.com/repos/' + repository + '/actions/artifacts/' + positiveId(artifact) + '/zip'
  const signal = AbortSignal.timeout(45000)
  const ticket = await fetcher(endpoint, {redirect: 'manual', signal,
    headers: {authorization: 'Bearer ' + token, accept: 'application/vnd.github+json'}})
  await ticket.body?.cancel()
  requireThat(ticket.status === 302, 'Expected signed download redirect')
  const url = new URL(ticket.headers.get('location'))
  requireThat(url.protocol === 'https:' && !url.port && !url.username && !url.password && !url.hash &&
    hosts.includes(url.hostname), 'Unapproved artifact host')
  const response = await fetcher(url, {redirect: 'error', signal, headers: {'accept-encoding': 'identity'}})
  const length = response.headers.get('content-length')
  requireThat(response.status === 200 && !response.redirected && response.body &&
    (!length || Number(length) === size) && ['identity', null].includes(response.headers.get('content-encoding')),
  'Invalid archive response')
  const zip = await open(file, 'wx', 0o600)
  const hash = createHash('sha256')
  let bytes = 0
  try {
    for await (const chunk of response.body) {
      bytes += chunk.length
      requireThat(bytes <= size, 'Archive exceeds expected size')
      hash.update(chunk)
      await zip.writeFile(chunk)
    }
    requireThat(bytes === size && hash.digest('hex') === digest, 'Preview archive digest or size mismatch')
  } finally {
    await zip.close()
  }
}

// The only program invoked here is this deployment's trusted unpacker. Candidate
// files are always data. The separate provider consumes the tree before returning.
export async function withPreviewPackage(request, config, consume, fetcher = fetch) {
  requireThat(request.url === previewUrl(request.sha, config.PREVIEW_DOMAIN), 'Unexpected preview origin')
  const python = config.PREVIEW_PYTHON || (process.platform === 'win32' ? 'python' : '/usr/bin/python3')
  requireThat(isAbsolute(python) || process.platform === 'win32' && python === 'python',
    'Absolute Python path required')
  const root = await mkdtemp(join(tmpdir(), 'magnum-preview-'))
  try {
    const file = join(root, 'artifact.zip')
    const sourceDirectory = join(root, 'candidate')
    await download(request, file, config, fetcher)
    try {
      await run(python, ['-I', '-S', '-B', unpacker, file, sourceDirectory, request.url], {
        cwd: root, shell: false, windowsHide: true, timeout: 30000, maxBuffer: 16384,
        env: process.platform === 'win32' ? {SystemRoot: process.env.SystemRoot, PATH: process.env.PATH} : {}
      })
    } catch {
      throw new Error('Rejected preview package or unavailable unpacker')
    }
    return await consume(sourceDirectory)
  } finally {
    await rm(root, {recursive: true, force: true, maxRetries: 3})
  }
}
