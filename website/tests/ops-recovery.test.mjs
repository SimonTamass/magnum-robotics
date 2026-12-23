import test from 'node:test'
import assert from 'node:assert/strict'
import {basename, dirname, join} from 'node:path'
import {randomBytes, randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs'
import {checksum, config, destinations, dump, pack, repositoryBundle, restoreDatabase, seal, unpack, verifyLocation,
  retention, verifyLifecycle} from '../ops/backup.mjs'
import {exportInquiries} from '../server/inquiries/export.mjs'
import {openStore} from '../server/inquiries/storage.mjs'
import {operation} from '../server/inquiries/operations.mjs'
import {testCluster} from './inquiries-cluster.mjs'
import {root} from './inquiries-fixture.mjs'
import {git, inspect} from '../ops/policy.mjs'
import {materialize, snapshot} from '../ops/source.mjs'
import {record, selectRollback} from '../ops/release.mjs'

const image = 'registry.example/site/robotics@sha256:' + 'd'.repeat(64)
const policy = {daily: 30, monthly: 365, release: 14, manual: 7, noncurrent: 1}
const inventory = {dns: 'dns-v1', tls: 'tls-v2', cdn: 'cdn-v1', hosting: 'host-v1', database: 'pg-v1', mail: 'smtp-v1',
  analytics: 'disabled', alerts: 'alerts-v1', access: 'roles-v1', keyInventory: 'keys-v3', postgresMajor: 17, smtpPort: 465}
const profiles = {
  "dns": {
    "apex": "origin.example.org",
    "www": "example.org",
    "preview": "preview-eu.example.org",
    "ttl": 300
  },
  "tls": {
    "edge": "auto",
    "origin": "acme",
    "strict": true
  },
  "cdn": {
    "cacheStaticSeconds": 31536000,
    "cacheHtmlSeconds": 0,
    "cacheApi": false,
    "redirectHttps": true,
    "canonical": "apex"
  },
  "hosting": {
    "region": "eu-central-1",
    "port": 4321,
    "replicas": 1
  },
  "database": {
    "host": "pg.example.org",
    "port": 5432,
    "database": "magnum",
    "tls": "verify-full",
    "retentionDays": 30
  },
  "mail": {
    "host": "smtp.example.org",
    "security": "tls",
    "senderDomain": "example.org"
  },
  "analytics": {
    "service": "disabled",
    "consentRequired": true
  },
  "alerts": {
    "channel": "mail",
    "intervalMinutes": 5
  },
  "access": {
    "twoFactor": true,
    "privateRepos": true,
    "productionBotOnly": true
  },
  "keyInventory": {
    "escrow": "offline",
    "copies": 2
  }
}
const settings = {BACKUP_PROFILES_JSON: JSON.stringify(profiles), S3_BUCKET: 'magnum-backup', S3_REGION: 'eu-central-1', S3_ENDPOINT: 'https://s3.example',
  BACKUP_RETENTION_DAYS_JSON: JSON.stringify(policy), BACKUP_INVENTORY_JSON: JSON.stringify(inventory),
  GITHUB_RUN_ID: '98', GITHUB_RUN_ATTEMPT: '1', PREVIEW_DOMAIN: 'preview.example',
  SITE_URL: 'https://www.example', MAGNUM_GATEWAY: 'https://ops.example', REGISTRY_IMAGE: 'registry.example/site'}

test('EU policy, encrypted key layout and explicit nonsecret config allowlist', () => {
  const first = new Date('2026-02-01T04:30:00Z')
  const plan = destinations(settings, 'daily', first)
  assert.deepEqual(plan.keys, ['daily/2026-02-01/98-1.tar.age', 'monthly/2026-02-01/98-1.tar.age'])
  verifyLocation(plan, 'eu-central-1')
  assert.throws(() => verifyLocation(plan, 'eu-west-2'))
  assert.equal(destinations(settings, 'manual', first).keys.length, 1)
  assert.equal(destinations(settings, 'release', first).keys.length, 1)
  for (const change of [{S3_BUCKET: 'b/path'}, {S3_REGION: 'us-west-1'}, {S3_ENDPOINT: 'http://example.org'},
    {S3_REGION: 'eu-west-2'}, {GITHUB_RUN_ID: '../../x'}])
    assert.throws(() => destinations({...settings, ...change}, 'daily'))
  const sanitized = config({...settings, PGPASSWORD: 'secret', AGE_IDENTITY: 'secret', PRIVATE: 'secret'})
  assert.doesNotMatch(JSON.stringify(sanitized), /secret/)
  assert.deepEqual(sanitized.inventory, inventory)
  assert.deepEqual(sanitized.profiles, profiles)
  for (const bad of [undefined, {...profiles, keyInventory: undefined}, {...profiles, access: {...profiles.access, password:'unsafe'}},
    {...profiles, dns:{...profiles.dns, apex:'user:pwd@example.org'}}, {...profiles, tls:{...profiles.tls, strict:false}},
    {...profiles, mail:{...profiles.mail, security:'starttls'}}, {...profiles, cdn:{...profiles.cdn, cacheApi:true}}])
    assert.throws(() => config({...settings, BACKUP_PROFILES_JSON: JSON.stringify(bad)}))
  assert.deepEqual(sanitized.storage.retentionDays, policy)
  for (const bad of [{...inventory, smtpPass: 'bad'}, {...inventory, database: 'postgresql://test:test@db/test'},
    {...inventory, keyInventory: undefined}, {...inventory, smtpPort: 25}])
    assert.throws(() => config({...settings, BACKUP_INVENTORY_JSON: JSON.stringify(bad)}))
  assert.throws(() => restoreDatabase('.', 'production'), /dedicated restore/)
})

test('daily, monthly, manual and release retention must cover all versions of every object', () => {
  const enabled = {Status: 'Enabled'}
  const rules = ['daily', 'monthly', 'manual', 'release'].map(name => ({
    ...enabled, Filter: {Prefix: name + '/'}, Expiration: {Days: policy[name]},
    NoncurrentVersionExpiration: {NoncurrentDays: policy.noncurrent}
  }))
  const validate = list => verifyLifecycle(retention(settings), enabled, {Rules: list})
  validate(rules)
  assert.throws(() => verifyLifecycle(policy, {Status: 'Suspended'}, {Rules: rules}))
  assert.throws(() => retention({...settings, BACKUP_RETENTION_DAYS_JSON: ''}))
  assert.throws(() => retention({...settings, BACKUP_RETENTION_DAYS_JSON: JSON.stringify({...policy, daily: 0})}))
  assert.throws(() => validate(rules.slice(1)))
  assert.throws(() => validate([...rules, {...rules[0], Filter: {Prefix: ''}}]))
  for (const invalid of [{Status: 'Disabled'}, {Expiration: {Days: 2}}, {NoncurrentVersionExpiration: undefined},
    {NoncurrentVersionExpiration: {NoncurrentDays: 1, NewerNoncurrentVersions: 5}},
    {Filter: {Prefix: 'daily/', Tag: {Key: 'limited', Value: 'true'}}}])
    assert.throws(() => validate([{...rules[0], ...invalid}, ...rules.slice(1)]))
})

function fixture(t) {
  const tmp = mkdtempSync(join(tmpdir(), 'magnum-ops-'))
  t.after(() => {
    const actual = realpathSync(tmp)
    assert.equal(dirname(actual), realpathSync(tmpdir()))
    assert.match(basename(actual), /^magnum-ops-[\w-]{6}$/)
    rmSync(actual, {recursive: true, force: true, maxRetries: 3})
  })
  const folder = name => {
    const path = join(tmp, name)
    mkdirSync(path, {recursive: true})
    return path
  }
  const cwd = folder('repo')
  const local = (...args) => git(args, {cwd}).trim()
  const commit = message => {
    local('add', '-A')
    local('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', message)
    return local('rev-parse', 'HEAD')
  }
  local('init', '-q', '--initial-branch=main')
  local('config', 'core.autocrlf', 'false')
  writeFileSync(join(folder('repo/public/img'), 'cleaner-800.webp'), 'fixture')
  writeFileSync(join(folder('repo/src/data'), 'catalog.json'), '{}')
  const initial = commit('start')
  local('tag', 'history', initial)
  local('branch', 'extra', initial)
  writeFileSync(join(cwd, 'src/data/catalog.json'), '{"updated":true}')
  return {tmp, folder, cwd, local, commit, initial, updated: commit('content')}
}

test('real Git diff, isolated materialization, production snapshots and rollback lineage', t => {
  const {cwd, initial, updated, commit, folder, local} = fixture(t)
  assert.deepEqual(inspect(initial, updated, cwd), {count: 1, technical: []})
  const copy = materialize(initial, folder('snapshot'), cwd)
  assert.equal(readFileSync(join(copy, 'src/data/catalog.json'), 'utf8'), '{}')
  writeFileSync(join(cwd, 'index.js'), 'export default 42')
  const code = commit('technical')
  assert.deepEqual(inspect(updated, code, cwd).technical, ['index.js'])
  const first = snapshot(updated, initial, {kind: 'live', sha: updated, image}, cwd)
  const staged = snapshot(code, first, {kind: 'candidate', sha: code}, cwd)
  const second = snapshot(staged, first, {kind: 'live', sha: code, image}, cwd)
  assert.equal(local('rev-parse', second + '^{tree}'), local('rev-parse', code + '^{tree}'))
  assert.equal(local('rev-parse', second + '^'), first)
  assert.deepEqual(selectRollback(first, second, updated, cwd), {sha: updated, image})
  assert.throws(() => selectRollback(first, second, code, cwd), /mismatch/)
  assert.throws(() => selectRollback(staged, second, code, cwd))
  assert.throws(() => record(staged, cwd), /successful release/)
})

test('repository backup round-trip retains full branches, tags, media, config and opaque dump', async t => {
  const {cwd, tmp, folder, initial, updated} = fixture(t)
  const out = folder('backup')
  const dev = repositoryBundle(cwd, 'dev', out)
  const prod = repositoryBundle(cwd, 'prod', out)
  assert.equal(updated, dev)
  writeFileSync(join(out, 'config.json'), JSON.stringify(config(settings)))
  writeFileSync(join(out, 'inquiries.dump'), 'synthetic data for archive verification')
  const tar = await pack(out, {dev, prod})
  const recovered = join(tmp, 'restored')
  await unpack(tar, recovered)
  assert.deepEqual(JSON.parse(readFileSync(join(recovered, 'config.json'), 'utf8')).profiles, profiles)
  for (const name of ['dev', 'prod']) {
    const restored = join(recovered, name + '.git')
    assert.equal(git(['rev-parse', 'refs/heads/extra'], {cwd: restored}).trim(), initial)
    assert.equal(git(['rev-parse', 'refs/tags/history'], {cwd: restored}).trim(), initial)
    assert.equal(git(['show', 'refs/heads/main:public/img/cleaner-800.webp'], {cwd: restored}), 'fixture')
  }
  assert.equal(readFileSync(join(recovered, 'inquiries.dump'), 'utf8'), 'synthetic data for archive verification')
  await assert.rejects(unpack(tar, recovered), /EEXIST/)
  const damaged = readFileSync(tar)
  const index = damaged.indexOf('synthetic data')
  assert.ok(index > 0)
  damaged[index] ^= 1
  writeFileSync(tar, damaged)
  await assert.rejects(unpack(tar, join(tmp, 'corrupted')), /Checksum mismatch/)
})

// Explicit opt-in on a clean host. All DB credentials, records and keys are generated for this test.
const drill = process.env.RECOVERY_DRILL
test('isolated PostgreSQL app restore, role separation, decrypted CSV and retention (' + (drill || 'opt-in') + ')',
  {skip: !['postgres', 'full'].includes(drill), timeout: 180000}, async t => {
    const {cwd, tmp, folder} = fixture(t)
    const cluster = await testCluster(tmp)
    const {db, run, source, target, environment} = cluster
    const id = randomUUID()
    const sample = {id, nonce: randomUUID(), recipientBucket: randomUUID(), expires: Date.now() + 60000,
      data: {tip: 'contact', name: 'Persoană fictivă', email: 'drill@example.test', message: 'Test recuperare 4832'}}
    let initial, restored
    try {
      await db.query('CREATE DATABASE ' + target)
      const configSource = environment()
      initial = await openStore(root, configSource)
      await initial.checkAccess()
      assert.equal(await initial.save(sample), 'saved')
      const delivered = await initial.claim()
      assert.equal(delivered.recipient, 'magnum')
      await initial.finish(delivered, true)
      const retry = await initial.claim()
      await initial.finish(retry, false)
      await db.query('UPDATE inquiry_outbox SET due_ms = 0, attempts = 2 WHERE sent_ms IS NULL')
      assert.deepEqual(await operation(['monitor'], configSource), {
        alert: true, queues: [{recipient: 'customer', pending: 1, repeated: 1, overdue: 1, held: 0}]
      })
      const out = folder('staging')
      dump(out, source)
      if (drill === 'full') {
        const dev = repositoryBundle(cwd, 'dev', out)
        const prod = repositoryBundle(cwd, 'prod', out)
        writeFileSync(join(out, 'config.json'), JSON.stringify(config(settings)))
        const file = await pack(out, {dev, prod, release: prod})
        const identity = join(tmp, 'key')
        run('age-keygen', '-o', identity)
        const encrypted = seal(file, run('age-keygen', '-y', identity))
        process.env.AGE_IDENTITY = identity
        process.env.ARCHIVE_SHA256 = await checksum(encrypted)
        process.env.RESTORE_PGSERVICE = target
        const command = fileURLToPath(new URL('../ops/backup.mjs', import.meta.url))
        const folder = join(tmp, 'restore')
        run(process.execPath, command, 'restore', encrypted, folder, '--database')
        assert.deepEqual(JSON.parse(readFileSync(join(folder, 'config.json'), 'utf8')), config(settings))
      } else {
        restoreDatabase(out, target)
      }
      assert.throws(() => restoreDatabase(out, target), /fresh database/)
      const recovered = environment(target)
      const wrong = await openStore(root, {...recovered, INQUIRY_DATA_KEY: randomBytes(32).toString('base64')})
      try { await assert.rejects(wrong.checkAccess()) } finally { await wrong.close() }
      restored = await openStore(root, recovered)
      await restored.checkAccess()
      assert.equal(await restored.ready(), true)
      assert.equal(await restored.save(sample), 'duplicate')
      assert.equal(await restored.claim(), null, 'Unverified restored jobs must never be resent')
      assert.deepEqual(await operation(['monitor'], recovered), {
        alert: true, queues: [{recipient: 'customer', pending: 1, repeated: 1, overdue: 0, held: 1}]
      })
      const csv = join(tmp, 'recovered.csv')
      for (const role of ['DATABASE_URL', 'RETENTION_DATABASE_URL', 'MONITOR_DATABASE_URL']) {
        await assert.rejects(exportInquiries({root, env: {...recovered, EXPORT_DATABASE_URL: recovered[role]}, target: csv}))
      }
      await exportInquiries({root, env: recovered, target: csv})
      const record = readFileSync(csv, 'utf8')
      for (const field of [id, sample.data.message, sample.data.name, sample.data.email]) assert.ok(record.includes(field))
      assert.equal(record.split('\r\n').length, 3)
      // Runtime insert survives the restore. Age only the original synthetic inquiry for the deletion drill.
      assert.equal(await restored.save({...sample, id: randomUUID(), nonce: randomUUID()}), 'saved')
      const query = sql => run('psql', '-XAtw', '--set=ON_ERROR_STOP=1', '-d', 'service=' + target, '-c', sql)
      assert.equal(query('SELECT count(*) FROM inquiry_limits'), '1')
      assert.equal(query('SELECT count(*) FROM inquiry_outbox WHERE sent_ms IS NOT NULL'), '1')
      assert.doesNotMatch(query('SELECT payload FROM inquiries'), /Test recuperare|example[.]test/)
      query("UPDATE inquiries SET created_ms = 1 WHERE id = '" + id + "'")
      await assert.rejects(operation(['retention', '--apply'], recovered), /Approved retention/)
      const policyEnv = {SITE_MODE: 'production', PG_CA_FILE: recovered.PG_CA_FILE,
        RETENTION_DATABASE_URL: recovered.RETENTION_DATABASE_URL, INQUIRY_RETENTION_DAYS: '30'}
      await assert.rejects(operation(['retention', '--apply'], {...policyEnv, RETENTION_DATABASE_URL: recovered.DATABASE_URL}),
        /Restricted retention/)
      assert.equal((await operation(['retention'], policyEnv)).records, 1)
      assert.equal(query('SELECT count(*) FROM inquiries'), '2')
      assert.equal((await operation(['retention', '--apply'], policyEnv)).records, 1)
      assert.equal(query('SELECT count(*) FROM inquiries'), '1')
      assert.equal(query('SELECT count(*) FROM inquiry_outbox'), '2')
      assert.equal((await operation(['retention', '--apply'], policyEnv)).records, 0)
      assert.equal((await db.query('SELECT count(*)::int AS n FROM inquiries')).rows[0].n, 1)
    } finally {
      await initial?.close()
      await restored?.close()
      await cluster.close()
    }
  })
