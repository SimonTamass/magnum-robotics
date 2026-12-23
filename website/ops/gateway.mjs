import {createPublicKey, verify} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {isAbsolute} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFile} from 'node:child_process'
import {authorizedOwners, checkProposal, members, origin, positiveId, previewUrl, requireThat, revision} from './policy.mjs'
import {askClaude, propose} from './proposal.mjs'
import {withPreviewPackage} from './preview-package.mjs'
import {imageReference, required} from './service.mjs'

const issuer = 'https://token.actions.githubusercontent.com'
const routes = {
  proposal: {environment: 'proposals', workflow: 'proposal', events: ['issues', 'issue_comment']},
  preview: {environment: 'preview', workflow: 'preview', events: ['pull_request_target']},
  deploy: {environment: 'production', workflow: 'release', events: ['issue_comment', 'workflow_dispatch']}
}

async function keys() {
  const response = await fetch(issuer + '/.well-known/jwks', {signal: AbortSignal.timeout(10000), redirect: 'error'})
  requireThat(response.ok, 'Signing keys unavailable')
  return (await response.json()).keys
}

// One instance per endpoint and trust boundary. Never derive the issuer or key URL from the request.
export function verifier(mode, config, getKeys = keys) {
  requireThat(Object.hasOwn(routes, mode), 'Unknown gateway mode')
  const rule = routes[mode]
  const {repository, repositoryId, ownerId, audience} = config
  requireThat(/^[a-zA-Z0-9-]+\/magnum-website-dev$/.test(repository), 'Wrong repository')
  const seen = new Map()
  return async function verifyRequest(token, data, now = Math.floor(Date.now() / 1000)) {
    const parts = token.split('.')
    requireThat(parts.length === 3 && parts.every(s => /^[a-zA-Z0-9_-]+$/.test(s)), 'Malformed JWT')
    const decode = s => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'))
    const header = decode(parts[0])
    requireThat(header.alg === 'RS256' && typeof header.kid === 'string' && !header.crit, 'Unexpected JWT header')
    const key = (await getKeys()).find(k => k.kid === header.kid && k.kty === 'RSA' &&
      (!k.use || k.use === 'sig') && (!k.alg || k.alg === 'RS256'))
    requireThat(key && verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]),
      createPublicKey({key, format: 'jwk'}), Buffer.from(parts[2], 'base64url')), 'Invalid OIDC signature')
    const c = decode(parts[1])
    requireThat(c.iss === issuer && c.aud === origin(audience) && Number.isInteger(c.exp) &&
      Number.isInteger(c.iat) && c.iat <= now + 30 && c.exp > now && c.exp - c.iat <= 900 &&
      (c.nbf === undefined || c.nbf <= now) && typeof c.jti === 'string' && c.jti.length > 0, 'Invalid OIDC claims')
    requireThat(c.repository === repository && data.repository === repository &&
      positiveId(c.repository_id) === positiveId(repositoryId) &&
      positiveId(c.repository_owner_id) === positiveId(ownerId) && c.repository_visibility === 'private' &&
      c.ref === 'refs/heads/main' && c.environment === rule.environment &&
      c.workflow_ref === repository + '/.github/workflows/' + rule.workflow + '.yml@refs/heads/main' &&
      c.workflow_sha === c.sha && rule.events.includes(c.event_name) &&
      positiveId(c.run_id) === positiveId(data.run) && (mode === 'preview' || positiveId(c.run_attempt) === 1),
    'Unexpected OIDC workflow identity')
    for (const [id, expiry] of seen) if (expiry <= now) seen.delete(id)
    requireThat(!seen.has(c.jti), 'Replayed request')
    seen.set(c.jti, c.exp)
    return {repository, event: c.event_name, actor: positiveId(c.actor_id), run: positiveId(c.run_id), base: revision(c.sha)}
  }
}

export function githubClient(repository, tokenFile, fetcher = fetch) {
  return async (path, method = 'GET', body) => {
    requireThat(/^[a-z0-9]/.test(path) && !path.includes('\\') && !path.startsWith('../'), 'Invalid API route')
    const url = new URL('https://api.github.com/repos/' + repository + '/' + path)
    requireThat(url.pathname.startsWith('/repos/' + repository + '/'), 'Wrong repository route')
    const token = readFileSync(tokenFile, 'utf8').trim()
    requireThat(token, 'Installation token unavailable')
    const response = await fetcher(url, {
      method, signal: AbortSignal.timeout(10000), redirect: 'error',
      headers: {authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'content-type': 'application/json'},
      body: body && JSON.stringify(body)
    })
    requireThat(response.ok, 'GitHub request failed')
    return response.json()
  }
}

// The provider command receives only a validated request on stdin. Its credentials belong
// to the provider service account, not to the adapter's process environment.
export function provider(command, payload) {
  requireThat(isAbsolute(command), 'Use an absolute provider command')
  const module = command.endsWith('.mjs')
  return new Promise((resolve, reject) => {
    const child = execFile(module ? process.execPath : command, module ? [command] : [], {
      timeout: payload.artifact ? 140000 : 40000, maxBuffer: 65536, cwd: '/',
      env: {PATH: '/usr/local/bin:/usr/bin:/bin'}, shell: false
    }, (error, stdout) => {
      if (error) return reject(new Error('Provider failed'))
      try { resolve(JSON.parse(stdout)) } catch { reject(new Error('Invalid provider response')) }
    })
    child.stdin.on('error', reject)
    child.stdin.end(JSON.stringify(payload))
  })
}

export async function dispatch(mode, data, ctx, {api, runProvider, generate, config, fetcher}) {
  const {actor, event, repository, run, base} = ctx
  if (mode === 'proposal') {
    const allowed = members(config.MAGNUM_REQUESTER_IDS)
    requireThat(allowed.has(actor) && (event === 'issue_comment') === Boolean(data.comment), 'Unauthorized request')
    return propose(data, {...ctx, allowed, bot: positiveId(config.PROPOSAL_BOT_ID)}, api, generate, config)
  }
  const sha = revision(data.sha)
  const url = origin(data.url)
  if (mode === 'preview') {
    const {digest} = data
    const pr = positiveId(data.pr)
    const artifact = positiveId(data.artifact)
    requireThat(url === previewUrl(sha, config.PREVIEW_DOMAIN) && /^[a-f0-9]{64}$/.test(digest),
      'Unexpected preview target')
    checkProposal(await api('pulls/' + pr), {number: pr, head: sha, base}, repository)
    const meta = await api('actions/artifacts/' + artifact)
    requireThat(meta.id === artifact && meta.workflow_run?.id === run && meta.expired === false &&
      meta.name === 'preview-' + pr + '-' + sha && meta.digest === 'sha256:' + digest, 'Unverified artifact')
    const payload = {action: 'preview', repository, run, pr, artifact, digest, sha, url}
    const result = await withPreviewPackage({...payload, size: meta.size_in_bytes}, config, async sourceDirectory => {
      checkProposal(await api('pulls/' + pr), {number: pr, head: sha, base}, repository)
      return runProvider({...payload, sourceDirectory})
    }, fetcher)
    requireThat(result.url === url && result.sha === sha && result.digest === digest, 'Invalid preview receipt')
    return {url, sha, digest}
  }
  const owners = authorizedOwners(members(config.MAGNUM_APPROVER_IDS), members(config.DEVELOPER_IDS))
  requireThat(mode === 'deploy' && owners.has(actor) && url === config.SITE_URL,
    'Unauthorized deployment')
  const image = imageReference(data.image)
  requireThat(image.startsWith(config.REGISTRY_IMAGE + '@sha256:'), 'Unknown image repository')
  const withdraw = data.withdraw === true
  requireThat(withdraw ? event === 'issue_comment' && data.rollback === undefined :
    typeof data.rollback === 'boolean' && (event !== 'workflow_dispatch' || data.rollback), 'Invalid release operation')
  const action = withdraw ? 'withdraw' : data.rollback ? 'rollback' : 'deploy'
  const result = await runProvider({action, repository, run, sha, image, url})
  requireThat(result.sha === sha && result.image === image &&
    (withdraw ? result.inactive === true : result.originTls === true), 'Unconfirmed deployment')
  return {sha, image, ...(withdraw ? {inactive: true} : {originTls: true})}
}

export function gatewayHandler(mode) {
  const verifyRequest = verifier(mode, {
    repository: required('MAGNUM_REPOSITORY'), repositoryId: required('MAGNUM_REPOSITORY_ID'),
    ownerId: required('MAGNUM_OWNER_ID'), audience: required('MAGNUM_GATEWAY')
  })
  return async (req, res) => {
    res.setHeader('content-type', 'application/json')
    res.setHeader('cache-control', 'no-store')
    try {
      requireThat(req.method === 'POST' && req.url === '/v1/' + mode &&
        req.headers['content-type'] === 'application/json', 'Wrong endpoint')
      const auth = /^Bearer ([\w.-]+)$/.exec(req.headers.authorization)
      requireThat(auth, 'OIDC required')
      const parts = []
      let length = 0
      for await (const chunk of req) {
        length += chunk.length
        requireThat(length <= 128 * 1024, 'Body too large')
        parts.push(chunk)
      }
      const data = JSON.parse(Buffer.concat(parts))
      const ctx = await verifyRequest(auth[1], data)
      const result = await dispatch(mode, data, ctx, {
        config: process.env,
        api: mode === 'deploy' ? undefined : githubClient(ctx.repository, required('DEV_TOKEN_FILE')),
        runProvider: payload => provider(required('PROVIDER_COMMAND'), payload),
        generate: prompt => askClaude(prompt, {
          model: required('CLAUDE_MODEL'), key: readFileSync(required('ANTHROPIC_KEY_FILE'), 'utf8').trim()
        })
      })
      console.log(JSON.stringify({mode, run: ctx.run, ok: true}))
      res.end(JSON.stringify(result))
    } catch {
      // Neither upstream messages, model data nor credentials belong in Actions or gateway logs.
      console.error(JSON.stringify({mode, ok: false}))
      res.writeHead(403)
      res.end('{"ok":false}')
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = positiveId(required('GATEWAY_PORT'))
  requireThat(port <= 65535, 'Invalid port')
  createServer({requestTimeout: 20000, headersTimeout: 10000}, gatewayHandler(process.argv[2]))
    .listen(port, '127.0.0.1')
}
