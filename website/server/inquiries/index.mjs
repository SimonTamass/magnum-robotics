import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import { join } from 'node:path';
import { makeDelivery, startWorker } from './mail.mjs';
import { openStore, openPreviewTotals, RecipientLimit } from './storage.mjs';
import { challenges, validate } from './validation.mjs';

const loopback = ['127.0.0.1', 'localhost', '[::1]'];
const maxBody = 24 * 1024;
const windowMs = 10 * 60000;

function configuration(env) {
  const mode = env.SITE_MODE || 'local';
  if (!['production', 'local', 'preview'].includes(mode)) throw new Error('Invalid SITE_MODE');
  const site = new URL(env.SITE_URL || `http://127.0.0.1:${env.PORT || 4321}`);
  if (!['http:', 'https:'].includes(site.protocol) || site.href !== site.origin + '/' ||
      (mode === 'local' && !loopback.includes(site.hostname)) ||
      (mode === 'production' && (site.protocol !== 'https:' || loopback.includes(site.hostname)))) {
    throw new Error('Invalid SITE_URL');
  }
  if (mode === 'production' && (!env.INQUIRY_SECRET || env.INQUIRY_SECRET.trim().length < 32 ||
      env.INQUIRY_SECRET === env.INQUIRY_DATA_KEY)) throw new Error('A separate INQUIRY_SECRET is required');
  if (env.TRUSTED_PROXY_IP && !isIP(env.TRUSTED_PROXY_IP)) throw new Error('Invalid TRUSTED_PROXY_IP');
  return { mode, site };
}

function address(value) {
  return value?.replace(/^::ffff:(?=\d+\.)/i, '');
}

function requester(req, env, mode, site) {
  const { host, origin, 'sec-fetch-site': fetchSite } = req.headers;
  if (host?.toLowerCase() !== site.host || ((req.method === 'POST' || origin) && origin !== site.origin)
      || (fetchSite && fetchSite !== 'same-origin')) return null;
  const hostedSocket = mode === 'preview' && env.ADMIN_HOSTED === '1' && !req.socket.remoteAddress;
  let ip = address(hostedSocket ? req.headers['x-real-ip'] || '127.0.0.1' : req.socket.remoteAddress);
  if (mode === 'local' && ip !== '127.0.0.1' && ip !== '::1') return null;
  if (mode !== 'local' && env.TRUSTED_PROXY_IP && ip === address(env.TRUSTED_PROXY_IP)) {
    ip = address(req.headers['x-real-ip']);
  }
  if (!isIP(ip)) return null;
  // Group the same IPv6 /64, including its compressed representations.
  if (isIP(ip) === 6) {
    const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
    const [left, right = ''] = canonical.split('::');
    const before = left ? left.split(':') : [];
    const after = right ? right.split(':') : [];
    return [...before, ...Array(8 - before.length - after.length).fill('0'), ...after].slice(0, 4).join(':');
  }
  return ip;
}

export async function parseBody(req) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '')
      || req.headers['content-encoding']) return { status: 415 };
  if (Number(req.headers['content-length']) > maxBody) return { status: 413 };
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBody) return { status: 413 };
    chunks.push(chunk);
  }
  try {
    return { input: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))) };
  } catch {
    return { status: 400 };
  }
}

export async function createInquiries({ root, env }) {
  const { mode, site } = configuration(env);
  const source = JSON.parse(await readFile(join(root, 'src/data/catalog.json'), 'utf8'));
  const published = item => item.published !== false && item.enabled !== false;
  const entry = item => [item.slug, item.name];
  const catalog = {
    product: new Map(source.products.filter(item => item.published === true && item.enabled !== false).map(entry)),
    application: new Map(source.applications.filter(published).map(entry))
  };
  const proof = challenges(mode === 'production' ? env.INQUIRY_SECRET : randomBytes(32));
  const previewCounts = new Map();
  const previewTotals = mode === 'preview' && env.ADMIN_HOSTED === '1' ? await openPreviewTotals(root,env) : null;
  // In-memory retry suppression lasts for the challenge lifetime. Never save
  // submission IDs, tokens, contact information or answers in the preview.
  const seen = new Map();
  function countPreview(id, nonce) {
    const now = Date.now();
    for (const [digest,until] of seen) {
      if (until >= now) break;
      seen.delete(digest);
    }
    const keys = [proof.bucket('preview-id',id,0),proof.bucket('preview-nonce',nonce,0)];
    if (keys.some(key => seen.has(key))) return;
    if (seen.size >= 20000) throw new Error('Preview capacity exceeded');
    previewTotals.record();
    for (const key of keys) seen.set(key,now + 1200000);
  }
  let previewExpiry = 0;
  let store, worker, closed = false;
  if (mode !== 'preview') {
    const deliver = await makeDelivery(root, { ...env, SITE_MODE: mode });
    store = await openStore(root, env);
    try {
      await store.checkAccess();
      worker = startWorker(store, deliver);
    } catch {
      await store.close();
      throw new Error('Inquiry database unavailable. Check connection, grants and schema.sql');
    }
  }

  async function allowed(bucket, expires, limit) {
    if (store) return await store.count(bucket, expires) <= limit;
    if (expires > previewExpiry) {
      previewCounts.clear();
      previewExpiry = expires;
    }
    if (!previewCounts.has(bucket) && previewCounts.size >= 10000) return false;
    const hits = (previewCounts.get(bucket) || 0) + 1;
    previewCounts.set(bucket, hits);
    return hits <= limit;
  }

  async function handle(req, res, activeCatalog = catalog) {
    const reply = (status, data) => {
      if (!req.complete) {
        res.setHeader('Connection', 'close');
        req.resume();
      }
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'
      });
      res.end(JSON.stringify(data));
    };
    const expires = (Math.floor(Date.now() / windowMs) + 1) * windowMs;
    const limited = () => {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((expires - Date.now()) / 1000))));
      reply(429, { error: 'limit' });
    };
    try {
      if (closed) return reply(503, { error: 'unavailable' });
      const challenge = req.url === '/api/challenge';
      if (!challenge && req.url !== '/api/inquiries') return reply(404, { error: 'not_found' });
      const method = challenge ? 'GET' : 'POST';
      if (req.method !== method) {
        res.setHeader('Allow', method);
        return reply(405, { error: 'method' });
      }
      const client = requester(req, env, mode, site);
      if (!client) return reply(403, { error: 'origin' });
      if (!await allowed(proof.bucket(method, client, expires), expires, challenge ? 60 : 20)) return limited();
      if (challenge) return reply(200, { mode, ...proof.issue(client) });

      const { input, status } = await parseBody(req);
      if (status) return reply(status, { error: 'invalid' });
      const result = validate(input, activeCatalog, mode);
      if (result.error) return reply(422, result);
      const nonce = proof.verify(client, input.token, input.answer);
      if (!nonce) return reply(422, { error: 'challenge', fields: ['answer'] });
      if (!store) {
        if (previewTotals) countPreview(input.id,nonce);
        return reply(200, { ok: true, mode });
      }

      const recipientBucket = proof.bucket('email', result.data.email.toLowerCase(), expires);
      const state = await store.save({ id: input.id, data: result.data, nonce, recipientBucket, expires });
      if (state === 'challenge') return reply(422, { error: 'challenge', fields: ['answer'] });
      if (state === 'conflict') return reply(409, { error: 'conflict' });
      worker.wake();
      return reply(state === 'saved' ? 201 : 200, { ok: true, mode, id: input.id });
    } catch (error) {
      if (res.destroyed || res.headersSent) return;
      if (error instanceof RecipientLimit) return limited();
      console.error('[inquiries] request unavailable');
      reply(503, { error: 'unavailable' });
    }
  }

  return {
    handle,
    total: () => (store || previewTotals)?.total() ?? 0,
    dailyTotals: fromMs => (store || previewTotals)?.dailyTotals(fromMs) ?? [],
    async ready() {
      if (closed) return false;
      try { return store ? await store.ready() : true; } catch { return false; }
    },
    async close() {
      closed = true;
      await worker?.stop();
      await store?.close();
      previewTotals?.close();
    }
  };
}
