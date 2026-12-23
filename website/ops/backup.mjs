import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {createReadStream, lstatSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {git, origin, positiveId, previewUrl, requireThat, revision} from './policy.mjs'
import {context, imageReference, report, required} from './service.mjs'
import {credentials, remote, scratch} from './source.mjs'

const files = ['dev.bundle', 'prod.bundle', 'media.tar', 'config.json', 'inquiries.dump']
const regions = ['eu-west-1', 'eu-west-3', 'eu-central-1', 'eu-north-1', 'eu-south-1', 'eu-south-2']

function run(program, args, options = {}) {
  return execFileSync(program, args, {encoding: 'utf8', windowsHide: true, ...options})
}

export async function checksum(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

export function destinations(env, reason, date = new Date()) {
  const {S3_BUCKET: bucket, S3_REGION: region, S3_ENDPOINT: endpoint} = env
  requireThat(['daily', 'manual', 'release'].includes(reason), 'Unknown backup reason')
  requireThat(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket || ''), 'Invalid bucket')
  requireThat(regions.includes(region), 'An approved EU location is required')
  const args = ['--region', region, '--no-cli-pager']
  if (endpoint) args.push('--endpoint-url', origin(endpoint))
  const id = positiveId(env.GITHUB_RUN_ID) + '-' + positiveId(env.GITHUB_RUN_ATTEMPT)
  const key = date.toISOString().slice(0, 10) + '/' + id + '.tar.age'
  const keys = [reason + '/' + key]
  if (reason === 'daily' && date.getUTCDate() === 1) keys.push('monthly/' + key)
  return {bucket, region, args, keys}
}

export function verifyLocation(plan, location) {
  requireThat((location === 'EU' ? 'eu-west-1' : location) === plan.region, 'S3 location mismatch')
}

function fields(raw, keys) {
  let value
  try { value = JSON.parse(raw) } catch { throw new Error('Missing or invalid backup settings') }
  requireThat(value && typeof value === 'object' && !Array.isArray(value) &&
    keys.length === Object.keys(value).length && keys.every(key => Object.hasOwn(value, key)), 'Unexpected backup settings')
  return value
}

const prefixes = ['daily', 'monthly', 'release', 'manual']
export function retention(env) {
  const days = fields(env.BACKUP_RETENTION_DAYS_JSON, [...prefixes, 'noncurrent'])
  for (const n of Object.values(days))
    requireThat(Number.isSafeInteger(n) && n > 0 && n <= 99999, 'Positive integer retention days required')
  return days
}

export function verifyLifecycle(days, versioning, lifecycle) {
  requireThat(versioning?.Status === 'Enabled', 'Enable backup bucket versioning')
  const remaining = new Set(prefixes.map(prefix => prefix + '/'))
  for (const rule of lifecycle?.Rules || []) {
    if (rule.Status !== 'Enabled' || (!rule.Expiration && !rule.NoncurrentVersionExpiration)) continue
    // A standalone expired-marker cleanup rule does not remove any stored content.
    if (rule.Expiration?.ExpiredObjectDeleteMarker === true && !rule.NoncurrentVersionExpiration) continue
    const filter = rule.Filter ?? {Prefix: rule.Prefix}
    const prefix = filter.Prefix
    requireThat(remaining.delete(prefix) && Object.keys(filter).length === 1 &&
      rule.Expiration?.Days === days[prefix.slice(0, -1)] &&
      rule.NoncurrentVersionExpiration?.NoncurrentDays === days.noncurrent &&
      !Object.hasOwn(rule.NoncurrentVersionExpiration, 'NewerNoncurrentVersions'),
    'Unexpected, incomplete or overlapping lifecycle rule in the dedicated backup bucket')
  }
  requireThat(!remaining.size, 'Missing backup lifecycle rules')
}

// Strictly typed, non-secret settings for a clean rebuild. No arbitrary service exports.
export function recoveryProfiles(raw, inventory) {
  const policies = {
    dns: {apex:'host', www:'host', preview:'host', ttl:[1,86400]},
    tls: {edge:['auto','managed'], origin:['acme','managed','origin-ca'], strict:true},
    cdn: {cacheStaticSeconds:[0,31536000], cacheHtmlSeconds:[0,86400], cacheApi:false, redirectHttps:true, canonical:['apex','www']},
    hosting: {region:'region', port:[1,65535], replicas:[1,1000]},
    database: {host:'host', port:[1,65535], database:'database', tls:['verify-full'], retentionDays:[1,99999]},
    mail: {host:'host', security:[inventory.smtpPort === 465 ? 'tls' : 'starttls'], senderDomain:'host'},
    analytics: {service:['disabled','cloudflare','matomo','plausible'], consentRequired:true},
    alerts: {channel:['mail','pager','webhook'], intervalMinutes:[1,1440]},
    access: {twoFactor:true, privateRepos:true, productionBotOnly:true},
    keyInventory: {escrow:['offline','vault','combined'], copies:[1,100]}
  }
  const profiles = fields(raw, Object.keys(policies))
  for (const [area, policy] of Object.entries(policies)) {
    const row = fields(JSON.stringify(profiles[area]), Object.keys(policy))
    for (const [key, spec] of Object.entries(policy)) {
      const value = row[key]
      const ok = spec === 'host' ? typeof value === 'string' && value.length <= 253 && value.includes('.') &&
        value.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
        : spec === 'database' ? typeof value === 'string' && /^[a-z][a-z0-9_]{0,62}$/.test(value)
        : spec === 'region' ? typeof value === 'string' && /^[a-z0-9][a-z0-9-]{1,39}$/.test(value)
        : typeof spec === 'boolean' ? spec === value
        : typeof spec[0] === 'number' ? Number.isSafeInteger(value) && value >= spec[0] && value <= spec[1]
        : spec.includes(value)
      requireThat(ok, 'Invalid recovery setting ' + area + '.' + key)
    }
  }
  return profiles
}

export function config(env) {
  // Never serialize the process environment or local .env files.
  const previewDomain = env.PREVIEW_DOMAIN
  previewUrl('0'.repeat(40), previewDomain)
  imageReference(env.REGISTRY_IMAGE + '@sha256:' + '0'.repeat(64))
  const profiles = ['dns', 'tls', 'cdn', 'hosting', 'database', 'mail', 'analytics', 'alerts', 'access', 'keyInventory']
  const inventory = fields(env.BACKUP_INVENTORY_JSON, [...profiles, 'postgresMajor', 'smtpPort'])
  for (const key of profiles)
    requireThat(typeof inventory[key] === 'string' && /^[a-z0-9][a-z0-9.-]{0,62}$/.test(inventory[key]),
      'Use versioned non-secret inventory references')
  requireThat(Number.isInteger(inventory.postgresMajor) && inventory.postgresMajor >= 14 &&
    [465, 587].includes(inventory.smtpPort), 'Invalid PostgreSQL or SMTP inventory')
  const {bucket, region} = destinations(env, 'daily')
  return {site: origin(env.SITE_URL), previewDomain, registry: env.REGISTRY_IMAGE, gateway: origin(env.MAGNUM_GATEWAY),
    inventory, profiles: recoveryProfiles(env.BACKUP_PROFILES_JSON, inventory), storage: {bucket, region, endpoint: env.S3_ENDPOINT || null, retentionDays: retention(env)}}
}

export function repositoryBundle(repo, kind, folder, token) {
  requireThat(['dev', 'prod'].includes(kind), 'Invalid repository kind')
  const clone = join(folder, kind + '.git')
  const file = join(folder, kind + '.bundle')
  git(['clone', '--quiet', '--mirror', '--no-local', repo, clone], {env: token ? credentials(token) : process.env})
  const cwd = {cwd: clone}
  const head = revision(git(['rev-parse', 'refs/heads/main'], cwd).trim())
  git(['bundle', 'create', file, '--all'], cwd)
  git(['bundle', 'verify', file], {...cwd, stdio: 'ignore'})
  if (kind === 'prod') {
    git(['archive', '--format=tar', '--output=' + join(folder, 'media.tar'), head, 'public'], cwd)
  }
  return head
}

export async function pack(folder, details) {
  const hashes = {}
  for (const file of files) {
    const path = join(folder, file)
    requireThat(lstatSync(path).isFile() && lstatSync(path).size > 0, 'Missing backup component ' + file)
    hashes[file] = await checksum(path)
  }
  writeFileSync(join(folder, 'manifest.json'), JSON.stringify({format: 1, ...details, hashes}, null, 2), {flag: 'wx'})
  const archive = join(folder, 'backup.tar')
  run('tar', ['-cf', archive, '-C', folder, ...files, 'manifest.json'])
  return archive
}

export async function unpack(archive, target) {
  mkdirSync(target, {mode: 0o700}) // intentionally refuse reuse or overwrite
  const listing = run('tar', ['-tf', archive]).trim().split(/\r?\n/).sort()
  requireThat(JSON.stringify(listing) === JSON.stringify([...files, 'manifest.json'].sort()), 'Unexpected archive contents')
  run('tar', ['-xf', archive, '-C', target, ...files, 'manifest.json'])
  for (const name of listing) {
    const stat = lstatSync(join(target, name))
    requireThat(stat.isFile() && stat.nlink === 1, 'Expected regular files only')
  }
  const manifest = JSON.parse(readFileSync(join(target, 'manifest.json'), 'utf8'))
  requireThat(manifest.format === 1, 'Unknown backup format')
  for (const name of files)
    requireThat(await checksum(join(target, name)) === manifest.hashes[name], 'Checksum mismatch for ' + name)
  for (const kind of ['dev', 'prod']) {
    const repo = join(target, kind + '.git')
    git(['clone', '--mirror', '--quiet', join(target, kind + '.bundle'), repo])
    git(['fsck', '--full', '--no-progress'], {cwd: repo})
    const head = revision(git(['rev-parse', 'refs/heads/main'], {cwd: repo}).trim())
    requireThat(head === manifest[kind], 'Repository head mismatch')
    if (kind === 'prod') {
      const expected = join(scratch(), 'media.tar')
      git(['archive', '--format=tar', '--output=' + expected, head, 'public'], {cwd: repo})
      requireThat(await checksum(expected) === manifest.hashes['media.tar'], 'Media and prod source differ')
    }
  }
  return manifest
}

export function dump(folder, service) {
  requireThat(/^[a-zA-Z0-9_-]+$/.test(service || ''), 'PG service required')
  const output = join(folder, 'inquiries.dump')
  run('pg_dump', ['--format=custom', '--no-password', '--no-owner', '--no-privileges', '--strict-names',
    '--table=public.inquiries', '--table=public.inquiry_outbox', '--table=public.inquiry_limits', '--file', output],
    {env: {...process.env, PGSERVICE: service}})
  run('pg_restore', ['--list', output], {stdio: 'ignore'})
}

export function restoreDatabase(target, service) {
  requireThat(/^magnum_restore_[a-z0-9_]+$/.test(service || ''), 'Use a dedicated restore service')
  const db = 'service=' + service
  const query = sql => run('psql', ['-XAtw', '--set=ON_ERROR_STOP=1', '-d', db, '-c', sql]).trim()
  requireThat(query('SELECT current_database()') === service, 'Require matching disposable database name')
  requireThat(query("SELECT count(*) FROM pg_class WHERE relnamespace >= 16384 OR relnamespace = 'public'::regnamespace") === '0',
    'Restore needs a fresh database')
  requireThat(query(`SELECT count(*) FROM pg_roles WHERE NOT rolcanlogin AND NOT rolsuper
    AND rolname IN ('magnum_runtime','magnum_export','magnum_retention','magnum_monitor','magnum_backup')`) === '5',
    'Provision the five NOLOGIN groups from server/inquiries/groups.sql before restoring')
  run('pg_restore', ['--no-password', '--single-transaction', '--exit-on-error', '--no-owner', '--no-privileges',
    '--dbname', db, join(target, 'inquiries.dump')])
  // The snapshot may predate a successful SMTP delivery. Quarantine pending jobs before granting access.
  const grants = readFileSync(new URL('../server/inquiries/grants.sql', import.meta.url), 'utf8')
  query(`BEGIN;
    UPDATE public.inquiry_outbox SET due_ms = 9223372036854775807 WHERE sent_ms IS NULL;
    ${grants}
    COMMIT;`)
}

function checkRecipient(recipient) {
  // Both native age recipient encodings. The age executable validates the full public key.
  requireThat(/^age1(?:[a-z0-9]{58}|pq1[a-z0-9]{1000,3000})$/.test(recipient || ''), 'Invalid public age recipient')
}

export function seal(archive, recipient) {
  checkRecipient(recipient)
  const sealed = archive + '.age'
  run('age', ['--encrypt', '--recipient', recipient, '--output', sealed, archive])
  return sealed
}

async function save() {
  const {event, repository, run: runId} = context()
  const reason = required('BACKUP_REASON')
  const now = new Date()
  const plan = destinations(process.env, reason, now)
  const {bucket, args, keys} = plan
  const aws = (...command) => run('aws', [...args, ...command]).trim()
  const location = aws('s3api', 'get-bucket-location', '--bucket', bucket, '--query', 'LocationConstraint', '--output', 'text')
  verifyLocation(plan, location)
  const settings = config(process.env)
  const inspect = op => JSON.parse(aws('s3api', op, '--bucket', bucket, '--output', 'json'))
  verifyLifecycle(settings.storage.retentionDays, inspect('get-bucket-versioning'), inspect('get-bucket-lifecycle-configuration'))
  const recipient = required('AGE_RECIPIENT')
  checkRecipient(recipient)
  const token = required('BACKUP_TOKEN')
  const folder = scratch()
  const dev = repositoryBundle(remote(repository), 'dev', folder, token)
  const prod = repositoryBundle(remote(repository.replace(/-dev$/, '-prod')), 'prod', folder, token)
  const live = JSON.parse(git(['show', '-s', '--format=%B', prod], {cwd: join(folder, 'prod.git')}))
  requireThat(live.kind === 'live' && revision(live.sha), 'Missing live receipt')
  if (reason === 'release')
    requireThat(live.sha === revision(required('EXPECTED_SHA')), 'Another release is already live')
  writeFileSync(join(folder, 'config.json'), JSON.stringify(settings, null, 2), {flag: 'wx'})
  dump(folder, required('PGSERVICE'))
  const archive = await pack(folder, {created: now.toISOString(), dev, prod, release: live.sha,
    reason, run: runId, repository: event.repository.full_name})
  const sealed = seal(archive, recipient)
  const sha256 = await checksum(sealed)
  for (const key of keys) {
    aws('s3', 'cp', sealed, 's3://' + bucket + '/' + key, '--sse', 'AES256',
      '--only-show-errors', '--metadata', 'sha256=' + sha256, '--checksum-algorithm', 'SHA256')
    const result = JSON.parse(aws('s3api', 'head-object', '--bucket', bucket, '--key', key, '--output', 'json'))
    requireThat(result.Metadata?.sha256 === sha256 && result.ContentLength === lstatSync(sealed).size
      && result.ServerSideEncryption === 'AES256' && result.VersionId && result.VersionId !== 'null',
      'S3 backup verification failed')
    report({key, sha256, version: result.VersionId, dev, prod, release: live.sha})
  }
}

async function restore(input, target, withDb) {
  requireThat(input && target && (!withDb || withDb === '--database'), 'restore <archive.tar.age> <new directory> [--database]')
  const path = resolve(input)
  requireThat(await checksum(path) === required('ARCHIVE_SHA256'), 'Incorrect archive digest. Use the independent release log.')
  const temp = join(scratch(), 'decrypted.tar')
  run('age', ['--decrypt', '--identity', resolve(required('AGE_IDENTITY')), '--output', temp, path])
  const folder = resolve(target)
  const manifest = await unpack(temp, folder)
  run('pg_restore', ['--list', join(folder, 'inquiries.dump')], {stdio: 'ignore'})
  if (withDb) restoreDatabase(folder, required('RESTORE_PGSERVICE'))
  report({verified: manifest.release, databaseRestored: Boolean(withDb)})
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.umask(0o077)
  switch (process.argv[2]) {
    case 'save': await save(); break
    case 'restore': await restore(...process.argv.slice(3)); break
    case 'plan': report({destination: destinations(process.env, 'daily'), config: config(process.env)}); break
    default: throw new Error('Choose plan, save or restore')
  }
}
