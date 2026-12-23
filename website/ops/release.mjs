import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {approvals, checkProposal, git, human, inspect, members, origin, positiveId, previewProof,
  requireThat, revision} from './policy.mjs'
import {context, deploy, github, imageReference, owners, report, required, withdraw} from './service.mjs'
import {acquire, materialize, scratch, snapshot, transfer} from './source.mjs'

const main = 'refs/heads/main'
const releaseTag = sha => 'refs/tags/releases/' + revision(sha)

export async function gate(ctx, proposal, technical, read = github) {
  const {repository, actor, event} = ctx
  const {number, head, base} = proposal
  const name = 'preview-' + positiveId(number) + '-' + revision(head)
  const {artifacts} = await read(repository, 'actions/artifacts?per_page=100&name=' + name)
  const artifact = artifacts.sort((a, b) => b.id - a.id)[0]
  requireThat(artifact, 'Preview artifact unavailable')
  const run = await read(repository, 'actions/runs/' + positiveId(artifact.workflow_run.id))
  const ready = previewProof({artifact, run, number, base, head})
  // Fetch every comment. Never truncate a later revocation.
  const comments = []
  for (let page = 1; ; page++) {
    const next = await read(repository, 'issues/' + number + '/comments?per_page=100&page=' + page)
    comments.push(...next)
    if (next.length < 100) break
    requireThat(page < 100, 'Too many comments for automatic approval')
  }
  const decision = approvals({comments, trigger: event.comment.id, actor, ready, head, technical,
    owners: owners(), developers: members(required('DEVELOPER_IDS'))})
  checkProposal(await read(repository, 'pulls/' + number), proposal, repository)
  return {...decision, pr: number, preview: run.id, artifact: artifact.id, technical}
}

export function record(commit, cwd) {
  const meta = JSON.parse(git(['show', '-s', '--format=%B', revision(commit)], {cwd}))
  requireThat(meta.kind === 'live', 'Not a successful release')
  return {sha: revision(meta.sha), image: imageReference(meta.image)}
}

export function selectRollback(commit, live, sha, cwd) {
  git(['merge-base', '--is-ancestor', revision(commit), revision(live)], {cwd})
  const entry = record(commit, cwd)
  requireThat(entry.sha === revision(sha), 'Tag and release mismatch')
  return entry
}

function buildAndPush(source, sha, url, run) {
  const registry = required('REGISTRY_IMAGE')
  imageReference(registry + '@sha256:' + '0'.repeat(64))
  const env = {PATH: process.env.PATH, HOME: process.env.HOME, DOCKER_CONFIG: join(scratch(), 'docker')}
  const tag = registry + ':' + sha + '-' + run
  const args = ['build', '--pull', '--build-arg', 'RELEASE_SHA=' + sha,
    '--build-arg', 'SITE_MODE=production', '--build-arg', 'SITE_URL=' + url,
    '--build-arg', 'PUBLIC_CF_ANALYTICS_TOKEN=' + (process.env.PUBLIC_CF_ANALYTICS_TOKEN || ''),
    '--label', 'org.opencontainers.image.revision=' + sha, '--tag', tag, source]
  execFileSync('docker', args, {env, stdio: 'inherit'})
  execFileSync('docker', ['login', registry.split('/')[0], '--username', required('REGISTRY_USER'),
    '--password-stdin'], {env, input: required('REGISTRY_PASSWORD')})
  execFileSync('docker', ['push', tag], {env, stdio: 'inherit'})
  const refs = JSON.parse(execFileSync('docker', ['image', 'inspect', '--format', '{{json .RepoDigests}}', tag],
    {env, encoding: 'utf8'}))
  return imageReference(refs.find(ref => ref.startsWith(registry + '@')))
}

// A failed push may have been committed remotely. Verify main before any compensating action.
export async function publish({current, next, previous, sha, image, url, rollback}, ctx,
  {push, readMain, fetcher, log = report}) {
  let failure
  try {
    await deploy({sha, image, url, rollback}, ctx, fetcher)
    await push()
  } catch (error) {
    failure = error
  }
  const actual = await readMain()
  if (actual === next) return
  requireThat(actual === current, 'Unexpected concurrent publication. Reconcile production before retrying')
  log({recovering: previous?.sha ?? 'unpublished'})
  if (previous) await deploy({...previous, url, rollback: true}, ctx, fetcher)
  else await withdraw({sha, image, url}, ctx, fetcher)
  throw failure ?? new Error('Production main did not advance. Previous state restored')
}

export function rollbackTime(requested, now = Date.now()) {
  const elapsedMs = now - Date.parse(requested)
  requireThat(Number.isFinite(elapsedMs) && elapsedMs >= 0, 'Invalid dispatch timestamp')
  return {elapsedMs, withinMinute: elapsedMs <= 60000}
}

async function release() {
  const ctx = context()
  const {event, actor, base, repository, run} = ctx
  requireThat(required('GITHUB_RUN_ATTEMPT') === '1' && actor === event.sender.id && human(event.sender, owners()),
    'Only designated MAGNUM users may initiate a fresh release')
  const rollback = required('GITHUB_EVENT_NAME') === 'workflow_dispatch'
  const requested = rollback && (await github(repository, 'actions/runs/' + run)).created_at
  if (rollback) rollbackTime(requested)
  requireThat(rollback || (process.env.GITHUB_EVENT_NAME === 'issue_comment' && event.issue.pull_request
    && event.action === 'created' && event.comment.user.id === actor), 'Unsupported trigger')
  const sha = revision(rollback ? event.inputs.revision : /^\/publica ([0-9a-f]{40})$/.exec(event.comment.body)?.[1])
  const prod = repository.replace(/-dev$/, '-prod')
  const token = required('PROMOTION_TOKEN')
  const url = origin(required('SITE_URL'))
  const current = transfer('fetch', prod, [main], token)
  // Seed the empty prod repo with ONE empty commit. Anything else requires a previous live receipt.
  const initial = git(['ls-tree', current]).length === 0 && !git(['show', '-s', '--format=%P', current]).trim()
  const previous = initial ? undefined : record(current)
  report({previous, sha, rollback, actor, run})
  let image, source, decision, recheck, staging
  if (rollback) {
    source = transfer('fetch', prod, [releaseTag(sha)], token)
    image = selectRollback(source, current, sha).image
    decision = {requestedBy: actor}
  } else {
    const proposal = {number: positiveId(event.issue.number), head: sha, base, repository}
    const diff = acquire(proposal, required('GH_TOKEN'))
    const technical = initial || diff.technical.length > 0 || inspect(current, sha).technical.length > 0
    recheck = () => gate(ctx, proposal, technical)
    decision = await recheck()
    staging = 'refs/heads/candidates/' + run
    const candidate = snapshot(sha, current, {kind: 'candidate', sha, run, decision})
    transfer('push', prod, [candidate + ':' + staging], token)
    source = transfer('fetch', prod, [staging], token)
    requireThat(source === candidate, 'Production candidate changed')
    image = buildAndPush(materialize(source, scratch()), sha, url, run)
    requireThat(JSON.stringify(decision) === JSON.stringify(await recheck()), 'Approval changed during build')
  }
  requireThat(transfer('fetch', prod, [main], token) === current
    && transfer('fetch', repository, [main], token) === base, 'Base changed during release')
  report({sha, image, decision})
  const next = snapshot(source, current, {kind: 'live', sha, image, rollback, run, decision})
  const refs = [next + ':' + main]
  if (!rollback) refs.push(next + ':' + releaseTag(sha), ':' + staging)
  await publish({current, next, previous, sha, image, url, rollback}, ctx, {
    push: () => transfer('push', prod, refs, token),
    readMain: () => transfer('fetch', prod, [main], token)
  })
  report({live: sha, commit: next, image, rollbackTiming: rollback ? rollbackTime(requested) : undefined})
  if (process.env.GITHUB_OUTPUT) {
    const {appendFileSync} = await import('node:fs')
    appendFileSync(process.env.GITHUB_OUTPUT, 'live=' + sha + '\n')
  }
  if (!rollback) {
    // Fast-forward only. A deployment has already succeeded if this separate synchronization fails.
    transfer('push', repository, [sha + ':' + main], token)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await release()
