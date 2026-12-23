// Opt in with an absolute INQUIRY_TEST_PG_BIN and an OpenSSL binary.
// The test provisions its own short-lived loopback cluster and a TLS mail sink.
// It never reads DATABASE_URL or real SMTP settings.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { createServer as createTLS } from 'node:tls';
import { operation } from '../server/inquiries/operations.mjs';
import { testCluster } from './inquiries-cluster.mjs';
import { exportInquiries } from '../server/inquiries/export.mjs';
import { createInquiries } from '../server/inquiries/index.mjs';
import { makeDelivery } from '../server/inquiries/mail.mjs';
import { eventually, launch, root, temporary } from './inquiries-fixture.mjs';

const bin = process.env.INQUIRY_TEST_PG_BIN;
const host = '127.0.0.1';
const random = () => randomBytes(32).toString('hex');

async function smtpSink(cert, key, password) {
  const messages = [];
  const server = createTLS({ cert, key }, socket => {
    let buffer = '', content = '', authenticated = false, inData = false;
    const respond = line => socket.write(line + '\r\n');
    respond('220 localhost ESMTP');
    socket.setEncoding('utf8');
    socket.on('data', chunk => {
      buffer += chunk;
      while (buffer.includes('\r\n')) {
        const end = buffer.indexOf('\r\n');
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (inData && line === '.') {
          messages.push(content);
          inData = false;
          respond('250 Accepted');
        } else if (inData) content += line + '\r\n';
        else if (line.startsWith('EHLO ')) respond('250-localhost\r\n250 AUTH PLAIN');
        else if (line.startsWith('AUTH PLAIN ')) {
          authenticated = Buffer.from(line.slice(11), 'base64').toString() === '\0tester\0' + password;
          respond(authenticated ? '235 Authenticated' : '535 Denied');
        } else if (!authenticated) respond('530 Authentication required');
        else if (line.startsWith('MAIL FROM:') || line.startsWith('RCPT TO:')) respond('250 OK');
        else if (line === 'DATA') { inData = true; respond('354 Send data'); }
        else if (line === 'QUIT') socket.end('221 Closing\r\n');
        else respond('502 Not implemented');
      }
    });
  });
  server.listen(465, host);
  await once(server, 'listening');
  return { messages, close: () => server.close() };
}

test('isolated PostgreSQL over TLS, two sites, encrypted inquiry, SMTP AUTH and a read-only CSV role',
  { skip: !bin, timeout: 90000 }, async () => {
    const temp = await temporary();
    let smtp, cluster, app, second;
    try {
      cluster = await testCluster(temp.dir);
      const {db, cert} = cluster;
      const env = {
        ...cluster.environment(), SMTP_HOST: host, SMTP_PORT: '465', SMTP_USER: 'tester', SMTP_PASS: random(),
        MAIL_FROM: 'robot@example.com', MAIL_TO: 'magnum@example.com', SMTP_CA_FILE: join(temp.dir, 'server.crt')
      };
      smtp = await smtpSink(cert, await readFile(join(temp.dir, 'server.key')), env.SMTP_PASS);
      assert.deepEqual(await operation(['smtp'], env), {alert: false});
      assert.equal(smtp.messages.length, 0);
      await assert.rejects(operation(['smtp'], {...env, SMTP_PASS: random()}));
      app = await launch(env);
      second = await launch(env);
      const headers = { 'X-Real-IP': '192.0.2.1' };
      const form = await app.form({ tip: 'proiect', period: '2027', message: 'SECRET012345' }, headers);
      assert.equal((await app.post(form, { 'X-Real-IP': '192.0.2.2' })).data.error, 'challenge');
      const results = await Promise.all([app.post(form, headers), second.post(form, headers)]);
      assert.deepEqual(results.map(r => r.status).sort(), [200, 201]);
      await eventually(() => smtp.messages.length === 2);
      await eventually(async () => (await db.query('SELECT 1 FROM inquiry_outbox WHERE sent_ms IS NOT NULL')).rowCount === 2);
      const rows = await db.query('SELECT * FROM inquiries');
      assert.equal(rows.rowCount, 1);
      assert.doesNotMatch(JSON.stringify(rows.rows), /SECRET012345|@example|Test Fictiv|192\.0\.2/);
      assert.equal(smtp.messages.filter(msg => msg.includes('SECRET012345')).length, 1);
      assert.ok(smtp.messages.some(msg => msg.includes('To: test@example.com') && !msg.includes('SECRET012345')));
      assert.ok(smtp.messages.some(msg => msg.includes('To: magnum@example.com') && msg.includes('SECRET012345')));
      for (const overrides of [{ SMTP_PASS: random() }, { SMTP_CA_FILE: undefined }]) {
        const delivery = await makeDelivery(root, { ...env, ...overrides });
        await assert.rejects(delivery({ id: form.id, recipient: 'customer', data: () => form }));
      }
      assert.equal(smtp.messages.length, 2);
      const target = join(temp.dir, 'test.csv');
      await assert.rejects(exportInquiries({root, env: {...env, INQUIRY_EXPORT_DIR: undefined}, target}),
        /Private export directory/);
      await assert.rejects(exportInquiries({root, env: {...env, INQUIRY_EXPORT_DIR: root}, target}),
        /Private export directory/);
      for (const invalid of [{ DATABASE_URL: env.EXPORT_DATABASE_URL }, { INQUIRY_DATA_KEY: randomBytes(32).toString('base64') }]) {
        await assert.rejects(createInquiries({ root, env: { ...env, ...invalid } }));
      }
      await exportInquiries({ root, env: { ...env, DATABASE_URL: undefined }, target });
      assert.match(await readFile(target, 'utf8'), /SECRET012345/);
      await assert.rejects(exportInquiries({
        root, env: { ...env, INQUIRY_DATA_KEY: randomBytes(32).toString('base64') }, target: join(temp.dir, 'bad.csv')
      }));
      await assert.rejects(readFile(join(temp.dir, 'bad.csv')), { code: 'ENOENT' });
      await assert.rejects(exportInquiries({
        root, env: { ...env, EXPORT_DATABASE_URL: env.DATABASE_URL }, target: join(temp.dir, 'writable.csv')
      }), /Restricted export/);
      await assert.rejects(readFile(join(temp.dir, 'writable.csv')), { code: 'ENOENT' });
      assert.deepEqual(await operation(['monitor'], env), { alert: false, queues: [] });
      await assert.rejects(operation(['monitor'], { ...env, MONITOR_DATABASE_URL: env.DATABASE_URL }), /Restricted/);
    } finally {
      await app?.close();
      await second?.close();
      smtp?.close();
      await cluster?.close();
      await temp.remove();
    }
  });
