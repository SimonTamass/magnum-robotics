import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createInquiries } from '../server/inquiries/index.mjs';
import { operation } from '../server/inquiries/operations.mjs';
import { challenges } from '../server/inquiries/validation.mjs';
import { eventually, launch, root, temporary } from './inquiries-fixture.mjs';

const catalog = JSON.parse(await readFile(join(root, 'src/data/catalog.json'), 'utf8'));
const product = catalog.products.find(item => item.published);
const application = catalog.applications[0];

async function local(t, siteRoot = root) {
  const temp = await temporary();
  const env = { SITE_MODE: 'local', INQUIRY_DATA_DIR: temp.dir };
  const app = await launch(env, siteRoot);
  const db = new DatabaseSync(join(temp.dir, 'inquiries.sqlite'));
  t.after(async () => { db.close(); await app.close(); await temp.remove(); });
  return { ...app, db, env, dir: temp.dir };
}

test('four request types persist, queue two private messages each and export only with authorization', async t => {
  const app = await local(t);
  const { db, dir, env } = app;
  assert.equal(await app.api.ready(), true);
  const variants = [
    { tip: 'oferta', quantity: '3', product: product?.slug || '' },
    { tip: 'demonstratie', place: 'Online' },
    { tip: 'proiect', period: '2027', application: application?.slug || '' },
    { tip: 'contact', subject: '＝2+2', company: '+1,"Demo"', name: ' =1+1', message: '@FORMULA\nLinia 2' }
  ];
  for (const variant of variants) {
    const body = await app.form(variant);
    const response = await app.post(body);
    assert.deepEqual(response.data, { ok: true, mode: 'local', id: body.id });
    assert.equal(response.status, 201);
    const row = db.prepare('SELECT * FROM inquiries WHERE id = ?').get(body.id);
    const data = JSON.parse(row.payload);
    assert.equal(data.tip, variant.tip);
    if (variant.product) assert.equal(data.productName, product.name);
    if (variant.application) assert.equal(data.applicationName, application.name);
    assert.ok(!['answer', 'token', 'website'].some(key => key in data));
  }
  await eventually(() => db.prepare('SELECT COUNT(*) AS n FROM inquiry_outbox WHERE sent_ms IS NOT NULL').get().n === 8);
  const files = await readdir(join(dir, 'mail'));
  assert.equal(files.length, 8);
  for (const file of files) {
    const mail = await readFile(join(dir, 'mail', file), 'utf8');
    assert.match(mail, /Message-ID: <[a-f0-9-]+\.(customer|magnum)@example\.com>/i);
    if (file.endsWith('-customer.eml')) {
      assert.match(mail, /To: test@example.com/);
      assert.doesNotMatch(mail, /FORMULA|Mesaj fictiv|Test Fictiv/);
    } else {
      assert.match(mail, /To: magnum@example.com/);
      assert.match(mail, /Reply-To: test@example.com/);
    }
  }

  const target = join(dir, 'records.csv');
  const token = randomBytes(32).toString('hex');
  const digest = createHash('sha256').update(token).digest('hex');
  function cli(supplied) {
    return spawnSync(process.execPath, ['server/inquiries/export.mjs', target], {
      cwd: root, encoding: 'utf8', windowsHide: true,
      env: { ...env, INQUIRY_EXPORT_KEY_SHA256: digest, INQUIRY_EXPORT_TOKEN: supplied }
    });
  }
  assert.notEqual(cli('x'.repeat(64)).status, 0);
  await assert.rejects(readFile(target), { code: 'ENOENT' });
  assert.equal(cli(token).status, 0);
  const csv = await readFile(target, 'utf8');
  for (const { tip } of variants) assert.ok(csv.includes('"' + tip + '"'));
  assert.ok(csv.includes('"3"') && csv.includes('"Online"') && csv.includes('"2027"'));
  if (product) assert.ok(csv.includes(product.slug));
  if (application) assert.ok(csv.includes(application.slug));
  for (const value of ["'=1+1", "'＝2+2", "'+1,\"\"Demo\"\"", "'@FORMULA\nLinia 2"]) {
    assert.ok(csv.includes('"' + value + '"'), value);
  }
  assert.notEqual(cli(token).status, 0);
  assert.equal(await readFile(target, 'utf8'), csv);
});

test('same UUID is safe under concurrent POST, conflict and CAPTCHA replay are different failures', async t => {
  const app = await local(t);
  const form = await app.form();
  const responses = await Promise.all([app.post(form), app.post(form), app.post(form)]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 200, 201]);
  assert.equal((await app.post({ ...form, name: 'Other' })).status, 409);
  assert.equal((await app.post({ ...form, id: randomUUID() })).data.error, 'challenge');
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM inquiries').get().n, 1);
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM inquiry_outbox').get().n, 2);
});

test('HTTP boundary rejects malformed data, wrong origins, non-JSON, unsupported methods and exports', async t => {
  const app = await local(t);
  const form = await app.form();
  for (const headers of [{ Origin: '' }, { Origin: 'https://other.test' }, { Host: 'other.test' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
    assert.equal((await app.post(form, headers)).status, 403);
  }
  assert.equal((await app.send('/api/inquiries', 'GET')).status, 405);
  assert.equal((await app.send('/api/inquiries?name=example', 'POST')).status, 404);
  assert.equal((await app.send('/api/export', 'GET')).status, 404);
  assert.equal((await app.send('/api/inquiries', 'POST', 'invalid')).status, 400);
  assert.equal((await app.send('/api/inquiries', 'POST', 'x'.repeat(25000))).status, 413);
  assert.equal((await app.post(form, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await app.post(form, { 'Content-Encoding': 'gzip' })).status, 415);
  assert.equal((await app.post({ ...form, website: 'bot.example' })).status, 422);
  assert.equal((await app.post({ ...form, answer: '99' })).data.error, 'challenge');
  assert.equal((await app.post({ ...form, token: form.token + 'x' })).data.error, 'challenge');
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM inquiries').get().n, 0);
});

test('strict validation including active catalog, type-specific fields, demo addresses and header injection', async t => {
  const temp = await temporary();
  await mkdir(join(temp.dir, 'src/data'), { recursive: true });
  await writeFile(join(temp.dir, 'src/data/catalog.json'), JSON.stringify({
    products: [{ slug: 'private', name: 'Hidden', published: false }],
    applications: [{ slug: 'archived', name: 'Hidden', enabled: false }]
  }));
  const app = await local(t, temp.dir);
  t.after(temp.remove);
  const form = await app.form();
  for (const override of [
    { tip: 'other' }, { tip: '__proto__' }, { product: 'private' }, { application: 'archived' },
    { email: 'bad@test' }, { email: 'bad@example.com\r\nCC: other@test.test' }, { name: ' ' }, { name: '\0' },
    { message: 'x'.repeat(2001) }, { company: [] }, { product: 'unknown' }, { tip: 'oferta', quantity: '-1' },
    { tip: 'oferta', quantity: '3.2' }, { tip: 'oferta', quantity: 3 }, { tip: 'contact', place: 'online' },
    { email: 'fiction@example.invalid' }, { name: 'A\nB' }, { id: 'random' }
  ]) {
    const { status, data } = await app.post({ ...form, ...override });
    assert.equal(status, 422);
    assert.ok(!JSON.stringify(data).includes(form.email));
  }
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM inquiries').get().n, 0);
});

test('anti-spam challenge is bound to the client and expires even without a browser session', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const challenge = challenges(randomBytes(32));
  const { token, question } = challenge.issue('first');
  const [a, b] = question.match(/\d+/g).map(Number);
  const answer = String(a + b);
  assert.ok(challenge.verify('first', token, answer));
  assert.equal(challenge.verify('other', token, answer), null);
  t.mock.timers.tick(1200001);
  assert.equal(challenge.verify('first', token, answer), null);
});

test('recipient and client quotas survive spoofed forwarding headers and leave no partial writes', async t => {
  const app = await local(t);
  for (let i = 0; i < 5; i++) assert.equal((await app.post(await app.form())).status, 201);
  const recipient = await app.post(await app.form({ email: 'TEST@EXAMPLE.COM' }));
  assert.equal(recipient.status, 429);
  assert.ok(Number(recipient.headers['retry-after']) > 0);
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM inquiries').get().n, 5);
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM inquiry_outbox').get().n, 10);
  let response;
  for (let i = 0; i < 21; i++) {
    response = await app.post({}, { 'X-Real-IP': '192.0.2.' + i, 'X-Forwarded-For': '192.0.2.' + i });
  }
  assert.equal(response.status, 429);
  const rows = app.db.prepare('SELECT * FROM inquiry_limits').all();
  assert.doesNotMatch(JSON.stringify(rows), /127\.0\.0\.1|@|192\.0\.2/);
});

test('simulated preview accepts fictional requests and never creates storage', async t => {
  const temp = await temporary();
  const app = await launch({ SITE_MODE: 'preview', SITE_URL: 'https://preview.test', INQUIRY_DATA_DIR: temp.dir });
  t.after(async () => { await app.close(); await temp.remove(); });
  const response = await app.post(await app.form());
  assert.deepEqual(response.data, { ok: true, mode: 'preview' });
  assert.deepEqual(await readdir(temp.dir), []);
});

async function hostedPreview(t, notify) {
  const temp = await temporary();
  const env = { SITE_MODE:'preview', SITE_URL:'https://preview.test', ADMIN_HOSTED:'1', ADMIN_DATA_DIR:temp.dir };
  const app = await launch(env, root, { notificationFactory: () => notify });
  t.after(async () => { await app.close(); await temp.remove(); });
  return { ...app, dir:temp.dir };
}

test('hosted preview invalidates open forms when notifications are enabled, redirected or disabled', async t => {
  const sent = [];
  const app = await hostedPreview(t, async (...args) => sent.push(args));
  assert.equal(app.api.notificationsAvailable, true);
  for (const recipient of ['first@example.test', 'second@example.test', '']) {
    const form = await app.form();
    app.setRecipient(recipient);
    const response = await app.post(form);
    assert.equal(response.status, 422);
    assert.deepEqual(response.data, { error:'challenge', fields:['answer'] });
  }
  assert.equal(await app.api.total(), 0);
  assert.deepEqual((await app.post(await app.form())).data, { ok:true, mode:'preview' });
  assert.equal(await app.api.total(), 1);
  assert.deepEqual(sent, []);
  const unavailable = await hostedPreview(t, undefined);
  unavailable.setRecipient('unused@example.test');
  assert.equal(unavailable.api.notificationsAvailable, false);
  assert.deepEqual((await unavailable.post(await unavailable.form())).data, { ok:true, mode:'preview' });
});

test('hosted preview sends all four validated forms only to the configured mailbox and stores anonymous counts', async t => {
  const sent = [];
  const app = await hostedPreview(t, async (id,data,to) => sent.push({id,data,to}));
  const recipient = 'team+forms@example.test';
  app.setRecipient(recipient);
  const challenge = await app.send('/api/challenge', 'GET');
  assert.equal(challenge.data.notification, true);
  assert(!JSON.stringify(challenge).includes(recipient));
  const privateValues = [recipient];
  for (const variant of [
    {tip:'oferta', quantity:'7'}, {tip:'demonstratie', place:'Online'},
    {tip:'proiect', period:'2027'}, {tip:'contact', subject:'Solicitare fictivă'}
  ]) {
    const form = await app.form(variant);
    privateValues.push(form.name,form.email,form.id,form.message,form.token);
    const injected = await app.post({...form,recipient:'other@example.test'});
    assert.equal(injected.status, 422);
    const response = await app.post(form);
    assert.equal(response.status, 200);
    assert.deepEqual(response.data, {ok:true,mode:'preview',notification:true});
    for (const value of privateValues) assert(!JSON.stringify([injected,response]).includes(value));
    const mail = sent.at(-1);
    assert.equal(mail.to, recipient);
    assert.equal(mail.id, form.id);
    for (const [field,value] of Object.entries(variant)) assert.equal(mail.data[field], value);
    for (const field of ['name','email','message']) assert.equal(mail.data[field], form[field]);
    for (const field of ['website','token','answer','recipient']) assert(!Object.hasOwn(mail.data,field));
  }
  assert.equal(sent.length, 4);
  assert.equal(await app.api.total(), 4);
  assert.deepEqual(await readdir(app.dir), ['preview-counts.sqlite']);
  const counts = await readFile(join(app.dir,'preview-counts.sqlite'));
  for (const value of privateValues) assert(!counts.includes(value));
});

test('hosted preview retries failed delivery and counts concurrent duplicates only once', async t => {
  const gate = Promise.withResolvers();
  let attempts = 0;
  const app = await hostedPreview(t, async (_id,data,to) => {
    if (++attempts===1) throw Error('Rejected '+to+' '+data.email);
    await gate.promise;
  });
  app.setRecipient('retry@example.test');
  const form = await app.form();
  const failure = await app.post(form);
  assert.equal(failure.status, 503);
  assert.deepEqual(failure.data, {error:'unavailable'});
  assert.equal(await app.api.total(), 0);
  const retries = Promise.all([app.post(form),app.post(form),app.post(form)]);
  try {
    await eventually(() => attempts>=2);
    assert.equal(await app.api.total(), 0);
  } finally { gate.resolve(); }
  for (const response of await retries) {
    assert.equal(response.status, 200);
    assert.deepEqual(response.data, {ok:true,mode:'preview',notification:true});
  }
  assert.equal((await app.post(form)).status, 200);
  assert.equal((await app.post({...form,id:randomUUID()})).data.error, 'challenge');
  assert.equal(attempts, 2);
  assert.equal(await app.api.total(), 1);
  assert.equal((await app.api.dailyTotals(0)).reduce((sum,row) => sum+row.total,0), 1);
});

test('a failed delivery stays pending and resumes after restart without recreating the inquiry', async t => {
  const temp = await temporary();
  const env = { SITE_MODE: 'local', INQUIRY_DATA_DIR: temp.dir };
  await writeFile(join(temp.dir, 'mail'), 'simulate unavailable spool');
  let app = await launch(env);
  const db = new DatabaseSync(join(temp.dir, 'inquiries.sqlite'));
  t.after(async () => { db.close(); await app.close(); await temp.remove(); });
  const form = await app.form();
  assert.equal((await app.post(form)).status, 201);
  await eventually(() => db.prepare('SELECT COUNT(*) n FROM inquiry_outbox WHERE sent_ms IS NULL AND attempts = 1').get().n === 2);
  await app.close();
  assert.equal(await app.api.ready(), false);
  assert.equal(db.prepare('SELECT id FROM inquiries').get().id, form.id);
  await rename(join(temp.dir, 'mail'), join(temp.dir, 'mail-blocker'));
  db.exec('UPDATE inquiry_outbox SET due_ms=0');
  app = await launch(env);
  await eventually(() => db.prepare('SELECT COUNT(*) n FROM inquiry_outbox WHERE sent_ms IS NOT NULL AND attempts = 2').get().n === 2);
  assert.equal((await readdir(join(temp.dir, 'mail'))).length, 2);
});

test('unsafe mode, public local URL and incomplete production configuration fail before serving', async () => {
  for (const env of [
    { SITE_MODE: 'prod' }, { SITE_URL: 'https://magnum.test' }, { SITE_MODE: 'production' },
    { SITE_MODE: 'production', SITE_URL: 'https://magnum.test' },
    { SITE_MODE: 'production', SITE_URL: 'https://magnum.test', INQUIRY_SECRET: 's'.repeat(32) },
    { SITE_MODE: 'local', INQUIRY_DATA_DIR: join(root, 'dist') }
  ]) await assert.rejects(createInquiries({ root, env }));
});

test('maintenance commands require deliberate configuration and never default to deletion', async () => {
  for (const command of [[], ['delete'], ['monitor', '--apply'], ['retention', '--force'], ['retention', '--apply', 'all']])
    await assert.rejects(operation(command, {}), /Unknown operation/);
  for (const days of [undefined, '', '0', '-1', '1e2', '1.5', '0001', '100000'])
    await assert.rejects(operation(['retention', '--apply'], {
      SITE_MODE: 'production', INQUIRY_RETENTION_DAYS: days
    }), /Approved retention/);
  await assert.rejects(operation(['monitor'], {SITE_MODE: 'local'}), /production configuration/);
  await assert.rejects(operation(['smtp'], {SITE_MODE: 'local'}), /SMTP configuration/);
});
