import {execFileSync} from 'node:child_process'

export function requireThat(condition, reason) {
  if (!condition) throw new Error(reason)
}

export function revision(value) {
  requireThat(typeof value === 'string' && /^[a-f0-9]{40}$/.test(value), 'Full lowercase Git SHA required')
  return value
}

export function positiveId(value) {
  const parsed = Number(value)
  requireThat(/^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(parsed), 'Invalid numeric ID')
  return parsed
}

export function members(value) {
  return new Set(String(value).split(',').map(s => positiveId(s.trim())))
}

export function human(user, allowed) {
  return user?.type === 'User' && !user?.login?.endsWith('[bot]') && allowed.has(user.id)
}

export function origin(value) {
  const url = new URL(value)
  requireThat(url.protocol === 'https:' && url.origin === value && url.hostname.includes('.')
    && !url.port && /^[a-z0-9.-]+$/.test(url.hostname), 'Expected a canonical HTTPS origin without path')
  return url.origin
}

export function previewUrl(sha, domain) {
  requireThat(domain && domain.includes('.'), 'Missing preview domain')
  return origin(`https://${revision(sha)}.${domain}`)
}

export function previewCatalog({products, applications}) {
  const active = item => item.published !== false && item.enabled !== false
  const entry = ({slug, name}) => ({slug, name})
  return {
    products: products.filter(item => item.published === true && active(item))
      .map(item => ({...entry(item), published: true})),
    applications: applications.filter(active).map(entry)
  }
}

const editable = /^(?:src\/data\/(?:catalog|media|navigation|content|seo)\.json|public\/img\/[a-z0-9]+(?:-[a-z0-9]+)*-[1-9]\d{1,3}\.webp)$/

// Raw records preserve both modes. Disabling rename detection checks the deleted path too.
export function classify(raw) {
  const fields = raw.split('\0')
  requireThat(fields.pop() === '' && fields.length % 2 === 0, 'Truncated Git diff')
  const technical = []
  for (let i = 0; i < fields.length; i += 2) {
    const header = /^:(\d{6}) (\d{6}) [a-f0-9]+ [a-f0-9]+ ([ADMT])$/.exec(fields[i])
    const path = fields[i + 1]
    requireThat(header && path, 'Unsupported Git diff')
    if (![header[1], header[2]].every(mode => ['000000', '100644'].includes(mode)) || !editable.test(path))
      technical.push(path)
  }
  return {count: fields.length / 2, technical}
}

export function git(args, options = {}) {
  return execFileSync('git', args, {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options})
}

export function inspect(base, head, cwd) {
  revision(base)
  revision(head)
  const tree = git(['ls-tree', '-r', '-z', head], {cwd}).split('\0')
  requireThat(tree.every(entry => !entry || /^100(?:644|755) blob /.test(entry)),
    'Only regular files are supported (no symlinks or submodules)')
  return classify(git(['diff', '--raw', '--no-renames', '--no-ext-diff', '-z', base, head, '--'], {cwd}))
}

export function checkProposal(pr, expected, repo) {
  requireThat(pr.state === 'open' && !pr.draft && !pr.merged && pr.base?.ref === 'main'
    && pr.base.repo?.full_name === repo && pr.head?.repo?.full_name === repo
    && pr.base.sha === revision(expected.base) && pr.head.sha === revision(expected.head)
    && pr.number === positiveId(expected.number), 'PR is stale, closed, draft, forked or targets another branch')
}

export function previewProof({artifact, run, number, base, head}) {
  requireThat(artifact?.name === `preview-${positiveId(number)}-${revision(head)}`
    && artifact.expired === false && artifact.size_in_bytes > 0 && run?.id === artifact.workflow_run?.id
    && run.path === '.github/workflows/preview.yml' && run.event === 'pull_request_target'
    && run.head_sha === revision(base) && run.status === 'completed' && run.conclusion === 'success',
  'Missing successful, current hosted preview')
  const ready = Date.parse(run.updated_at)
  requireThat(Number.isFinite(ready), 'Invalid preview timestamp')
  return ready
}

export function authorizedOwners(owners, developers) {
  requireThat(owners.size >= 1 && owners.size <= 2 && [...owners].every(id => !developers.has(id)),
    'Configure one or two MAGNUM approvers and separate developers')
  return owners
}

// Only NEW, unedited comments count. The actual webhook must be the final human decision.
export function approvals({comments, trigger, actor, ready, head, technical, owners, developers}) {
  authorizedOwners(owners, developers)
  const decisions = new Map()
  for (const comment of comments) {
    const {user, body, created_at: created, updated_at: updated} = comment
    if (!(Date.parse(created) > ready) || !human(user, owners) && !human(user, developers)) continue
    if (body === `/revoca ${revision(head)}`) decisions.delete(user.id)
    if (created !== updated || comment.performed_via_github_app) continue
    if (body === `/publica ${head}` && owners.has(user.id) || body === `/tehnic ${head}` && developers.has(user.id))
      decisions.set(user.id, {id: user.id, login: user.login, comment: positiveId(comment.id), at: created})
  }
  const owner = decisions.get(positiveId(actor))
  requireThat(owner && owners.has(owner.id) && owner.comment === positiveId(trigger),
    'Missing fresh MAGNUM approval for this exact revision')
  const developer = [...decisions.values()].find(d => developers.has(d.id) && d.comment < owner.comment
    && Date.parse(d.at) <= Date.parse(owner.at))
  requireThat(!technical || developer, 'A prior technical approval is required')
  return {owner, developer}
}

export function proposalIssue(event, allowed) {
  const {issue, sender, comment} = event
  const message = comment ?? issue
  const body = message?.body?.trim()
  const command = comment ? /^@claude +\S/i : /^@claude\s+\S/im
  requireThat(issue?.state === 'open' && (!issue.pull_request || comment)
    && !message.performed_via_github_app && sender?.id === message.user?.id && human(sender, allowed)
    && (!event.action || event.action === (comment ? 'created' : 'opened'))
    && (!comment || comment.created_at && comment.created_at === comment.updated_at)
    && command.test(body) && body.length <= 16000, 'Explicit authorized @claude request required')
  return {issue: positiveId(issue.number), requester: sender.id, body,
    comment: comment ? positiveId(comment.id) : null, pull: Boolean(issue.pull_request)}
}
