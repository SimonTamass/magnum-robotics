import {readFileSync, appendFileSync} from 'node:fs'
import {authorizedOwners, members, origin, positiveId, requireThat, revision} from './policy.mjs'

export function required(key) {
  requireThat(process.env[key], 'Missing ' + key)
  return process.env[key]
}

export function context() {
  const event = JSON.parse(readFileSync(required('GITHUB_EVENT_PATH'), 'utf8'))
  const repository = required('GITHUB_REPOSITORY')
  requireThat(/^[a-zA-Z0-9-]+\/magnum-website-dev$/.test(repository) && event.repository?.private === true
    && event.repository.full_name === repository && event.repository.default_branch === 'main'
    && required('GITHUB_REF') === 'refs/heads/main', 'Only protected private dev/main may run')
  return {
    repository, run: positiveId(required('GITHUB_RUN_ID')), event,
    actor: positiveId(required('GITHUB_ACTOR_ID')), base: revision(required('GITHUB_SHA'))
  }
}

export const owners = () => authorizedOwners(members(required('MAGNUM_APPROVER_IDS')), members(required('DEVELOPER_IDS')))

export function report(data) {
  const line = JSON.stringify(data)
  console.log(line)
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, '\n```json\n' + line + '\n```\n')
}

async function request(url, options = {}, fetcher = fetch) {
  const response = await fetcher(url, {redirect: 'error', signal: AbortSignal.timeout(60000), ...options})
  requireThat(response.ok, 'Request failed at ' + new URL(url).pathname + ' (HTTP ' + response.status + ')')
  return response
}

export async function github(repository, path, body) {
  const headers = {authorization: 'Bearer ' + required('GH_TOKEN'), accept: 'application/vnd.github+json'}
  const options = body ? {headers, method: 'POST', body: JSON.stringify(body)} : {headers}
  return (await request('https://api.github.com/repos/' + repository + '/' + path, options)).json()
}

export async function gateway(endpoint, data, {repository, run}, fetcher = fetch) {
  requireThat(['proposal', 'preview', 'deploy'].includes(endpoint), 'Unknown endpoint')
  const root = origin(required('MAGNUM_GATEWAY'))
  const authorization = 'Bearer ' + required('ACTIONS_ID_TOKEN_REQUEST_TOKEN')
  const tokenUrl = new URL(required('ACTIONS_ID_TOKEN_REQUEST_URL'))
  requireThat(tokenUrl.protocol === 'https:', 'Invalid OIDC endpoint')
  tokenUrl.searchParams.set('audience', root)
  const oidc = await (await request(tokenUrl, {headers: {authorization}}, fetcher)).json()
  requireThat(typeof oidc.value === 'string' && oidc.value.length, 'OIDC unavailable')
  const headers = {'content-type': 'application/json', authorization: 'Bearer ' + oidc.value}
  const body = JSON.stringify({...data, repository, run})
  const signal = AbortSignal.timeout(endpoint === 'deploy' ? 60000 : endpoint === 'preview' ? 270000 : 180000)
  return (await request(root + '/v1/' + endpoint, {method: 'POST', headers, body, signal}, fetcher)).json()
}

export function imageReference(image) {
  requireThat(typeof image === 'string' && /^[a-z0-9.-]+\.[a-z]+\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+@sha256:[a-f0-9]{64}$/.test(image),
    'Immutable image reference required')
  return image
}

export async function smoke(url, sha, fetcher = fetch) {
  const headers = {'cache-control': 'no-cache'}
  const health = await (await request(origin(url) + '/healthz', {headers}, fetcher)).json()
  requireThat(health.revision === revision(sha), 'Unexpected deployed revision')
  const page = await request(url + '/ro/', {headers}, fetcher)
  requireThat(page.headers.get('strict-transport-security') && page.headers.get('content-security-policy')
    && /<html\b[^>]*lang=["']ro["']/i.test(await page.text()), 'Missing headers or Romanian homepage')
}

export async function previewSmoke(url, sha, fetcher = fetch) {
  const headers = {'cache-control': 'no-cache'}
  const get = path => request(origin(url) + path, {headers}, fetcher)
  const health = await (await get('/healthz')).json()
  requireThat(health.ok === true && health.revision === revision(sha), 'Incorrect preview revision')
  const page = await get('/ro/')
  requireThat(/\bnoindex\b/i.test(page.headers.get('x-robots-tag') || '') &&
    /<html\b[^>]*lang=["']ro["']/i.test(await page.text()), 'Preview is indexable or homepage missing')
  const challenge = await get('/api/challenge')
  requireThat(/\bno-store\b/i.test(challenge.headers.get('cache-control') || '') &&
    (await challenge.json()).mode === 'preview', 'Missing isolated preview API')
}

export async function withdraw({sha, image, url}, context, fetcher = fetch) {
  const response = await gateway('deploy', {
    sha: revision(sha), image: imageReference(image), url: origin(url), withdraw: true
  }, context, fetcher)
  requireThat(response.sha === sha && response.image === image && response.inactive === true,
    'Initial release could not be withdrawn. Operator action required')
}

export async function deploy({sha, image, url, rollback}, context, fetcher = fetch) {
  const response = await gateway('deploy', {
    sha: revision(sha), image: imageReference(image), url: origin(url), rollback
  }, context, fetcher)
  requireThat(response.sha === sha && response.image === image && response.originTls === true,
    'Unconfirmed revision, image digest or origin TLS')
  await smoke(url, sha, fetcher)
}
