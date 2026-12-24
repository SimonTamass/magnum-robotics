import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createInquiries } from '../server/inquiries/index.mjs';

export const root = fileURLToPath(new URL('../', import.meta.url));

export async function temporary() {
  const parent = tmpdir();
  const dir = await mkdtemp(join(parent, 'inquiry-test-'));
  return {
    dir,
    async remove() {
      const actual = await realpath(dir);
      assert.equal(dirname(actual), await realpath(parent));
      assert.match(basename(actual), /^inquiry-test-[\w-]{6}$/);
      await rm(actual, { recursive: true, force: true, maxRetries: 3 });
    }
  };
}

export async function launch(env, siteRoot = root, { notificationFactory } = {}) {
  const api = await createInquiries({ root: siteRoot, env, notificationFactory });
  let recipient = '';
  const server = createServer((req,res) => api.handle(req,res,undefined,recipient));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const site = new URL(env.SITE_URL || 'http://127.0.0.1:4321');

  function send(path, method, raw, extra = {}) {
    return new Promise((resolve, reject) => {
      const headers = { Host: site.host, Origin: site.origin, 'Content-Type': 'application/json', ...extra };
      if (!headers.Origin) delete headers.Origin;
      const req = request({ host: '127.0.0.1', port: server.address().port, method, path, headers }, res => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', chunk => body += chunk);
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, data: JSON.parse(body) }));
      });
      req.on('error', reject);
      req.end(raw);
    });
  }
  async function form(overrides = {}, headers = {}) {
    const { status, data, headers: response } = await send('/api/challenge', 'GET', null, { Origin: '', ...headers });
    assert.equal(status, 200);
    assert.equal(response['cache-control'], 'no-store');
    assert.equal(response['set-cookie'], undefined);
    const [a, b] = data.question.match(/\d+/g).map(Number);
    assert.deepEqual(data.operands, [a, b]);
    return {
      id: randomUUID(), tip: 'contact', name: 'Test Fictiv', email: 'test@example.com',
      message: 'Mesaj fictiv', website: '', token: data.token, answer: String(a + b), ...overrides
    };
  }
  return {
    api, send, form,
    setRecipient(value) { recipient = value; },
    post: (form, headers) => send('/api/inquiries', 'POST', JSON.stringify(form), headers),
    async close() {
      server.close();
      await once(server, 'close');
      await api.close();
    }
  };
}

export async function eventually(check) {
  const end = Date.now() + 12000;
  while (!await check()) {
    if (Date.now() > end) assert.fail('Outbox timeout');
    await delay(50);
  }
}
