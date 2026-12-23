import {execFileSync} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {appendFileSync, existsSync, readFileSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {delimiter, join} from 'node:path';
import {Client} from 'pg';
import {root} from './inquiries-fixture.mjs';

const random = () => randomBytes(32).toString('hex');
const host = '127.0.0.1';
const sql = name => readFileSync(join(root, 'server/inquiries', name + '.sql'), 'utf8');

// Only used in opted-in test files, which run in their own Node process.
export async function testCluster(dir) {
  const bin = process.env.INQUIRY_TEST_PG_BIN;
  const openssl = process.env.INQUIRY_TEST_OPENSSL || 'openssl';
  const previous = {...process.env};
  for (const key of Object.keys(process.env)) if (/^PG/i.test(key)) delete process.env[key];
  if (bin) process.env.PATH = bin + delimiter + process.env.PATH;
  const owner = random(), data = join(dir, 'cluster');
  const auth = {runtime: random(), export: random(), monitor: random(), retention: random(), backup: random()};
  const run = (binary, ...args) => execFileSync(binary, args, {
    cwd: dir, windowsHide: true, encoding: 'utf8', timeout: 90000,
    // A daemon inheriting the capture pipe keeps execFileSync waiting on Windows.
    stdio: binary === 'pg_ctl' ? 'ignore' : 'pipe'
  })?.trim();
  const control = (...args) => run('pg_ctl', '-D', data, '-w', ...args);
  let db;
  async function close() {
    try { await db?.end(); } finally {
      try {
        if (existsSync(join(data, 'postmaster.pid'))) control('stop', '-m', 'fast');
      } finally {
        for (const key of Object.keys(process.env)) if (/^PG/i.test(key)) delete process.env[key];
        for (const [key, value] of Object.entries(previous)) if (/^(PG|PATH$)/i.test(key)) process.env[key] = value;
      }
    }
  }
  try {
    writeFileSync(join(dir, 'pw'), owner + '\n', {mode: 0o600});
    run('initdb', '-D', data, '--username=owner', '--auth=scram-sha-256', '--pwfile=pw',
      '--no-sync', '--locale=C', '--encoding=UTF8');
    run(openssl, 'req', '-new', '-x509', '-nodes', '-newkey', 'rsa:2048', '-days', '1',
      '-keyout', 'server.key', '-out', 'server.crt', '-subj', '/CN=localhost',
      '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1');
    const reserve = createServer();
    reserve.listen(0, host);
    await once(reserve, 'listening');
    const port = reserve.address().port;
    reserve.close();
    await once(reserve, 'close');
    appendFileSync(join(data, 'postgresql.conf'), [
      '', "listen_addresses='127.0.0.1'", "unix_socket_directories=''", 'port=' + port, 'ssl=on',
      "ssl_cert_file='../server.crt'", "ssl_key_file='../server.key'", ''
    ].join('\n'));
    control('-l', join(dir, 'postgres.log'), 'start');
    const caPath = join(dir, 'server.crt');
    const cert = readFileSync(caPath);
    db = new Client({host, port, user: 'owner', password: owner, database: 'postgres', ssl: {ca: cert}});
    await db.connect();
    await db.query(sql('groups'));
    for (const [role, pass] of Object.entries(auth)) {
      await db.query(`CREATE ROLE test_${role} LOGIN PASSWORD '${pass}' IN ROLE magnum_${role}`);
    }
    await db.query(sql('schema'));
    await db.query(sql('grants'));
    const target = 'magnum_restore_drill';
    const source = 'magnum_source';
    const services = join(dir, 'services.conf');
    writeFileSync(services, [[source, 'postgres', 'test_backup', auth.backup], [target, target, 'owner', owner]]
      .map(([service, database, user, pass]) => [
        '[' + service + ']', 'host=' + host, 'port=' + port, 'user=' + user, 'password=' + pass, 'dbname=' + database,
        'sslmode=verify-full', 'sslrootcert=' + caPath.replaceAll('\\', '/'), ''
      ].join('\n')).join('\n'), {mode: 0o600});
    process.env.PGSERVICEFILE = services;
    const secret = random(), token = random(), dataKey = randomBytes(32).toString('base64');
    function environment(database = 'postgres') {
      const url = role => `postgresql://test_${role}:${auth[role]}@${host}:${port}/${database}`;
      return {
        SITE_MODE: 'production', SITE_URL: 'https://magnum.test', INQUIRY_SECRET: secret,
        INQUIRY_DATA_KEY: dataKey, TRUSTED_PROXY_IP: host, PG_CA_FILE: caPath,
        DATABASE_URL: url('runtime'), EXPORT_DATABASE_URL: url('export'), MONITOR_DATABASE_URL: url('monitor'),
        RETENTION_DATABASE_URL: url('retention'), INQUIRY_EXPORT_TOKEN: token, INQUIRY_EXPORT_DIR: dir,
        INQUIRY_EXPORT_KEY_SHA256: createHash('sha256').update(token).digest('hex')
      };
    }
    return {db, run, cert, environment, source, target, close};
  } catch (error) {
    await close();
    throw error;
  }
}
