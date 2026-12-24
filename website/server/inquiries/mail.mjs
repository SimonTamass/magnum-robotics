import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import nodemailer from 'nodemailer';
import { privateDir } from './storage.mjs';
import { types, validEmail } from './validation.mjs';

function message(job, from, magnum) {
  const data = job.data();
  const type = types[data.tip];
  const headers = {
    from,
    messageId: `<${job.id}.${job.recipient}@${from.split('@')[1]}>`
  };
  if (job.recipient === 'customer') {
    // Do not turn the confirmation into a relay for visitor-supplied content.
    return {
      ...headers, to: data.email, subject: 'MAGNUM ROBOTICS · Am primit solicitarea ta',
      text: `Îți mulțumim pentru mesaj. Am înregistrat solicitarea ta.\n\nReferință: ${job.id}\n\nMAGNUM ROBOTICS`
    };
  }
  return {
    ...headers, to: magnum, replyTo: data.email, subject: `MAGNUM ROBOTICS · ${type.label} · ${job.id}`,
    text: [
      'Referință: ' + job.id,
      'Tip: ' + type.label,
      'Nume: ' + data.name,
      'E-mail: ' + data.email,
      data.company && 'Companie: ' + data.company,
      data.product && `Produs: ${data.productName} (${data.product})`,
      data.application && `Aplicație: ${data.applicationName} (${data.application})`,
      data[type.field] && type.detail + ': ' + data[type.field],
      '\nMesaj:\n' + data.message
    ].filter(Boolean).join('\n')
  };
}

// The hosting provider's local MTA accepts mail on the loopback interface.
// Only the owner-configured team mailbox gets the test message.
export function makeTestNotification(env, site) {
  if (env.SITE_MODE !== 'preview' || env.ADMIN_HOSTED !== '1' || env.INQUIRY_RELAY !== 'loopback') return;
  const from = env.MAIL_FROM || 'noreply@' + site.hostname;
  if (!validEmail(from) || site.protocol !== 'https:') throw new Error('Invalid test mail configuration');
  const transport = nodemailer.createTransport({
    host:'127.0.0.1', port:25, secure:false, ignoreTLS:true, name:site.hostname,
    connectionTimeout:3000, greetingTimeout:4000, socketTimeout:8000,
    disableFileAccess:true, disableUrlAccess:true, logger:false, debug:false
  });
  return async (id, data, recipient) => {
    if (!validEmail(recipient)) throw new Error('Invalid test recipient');
    const mail = message({id,recipient:'magnum',data:()=>data},from,recipient);
    mail.subject = '[TEST] ' + mail.subject;
    const info = await transport.sendMail(mail);
    if (info.accepted?.length !== 1) throw new Error('Test message rejected');
  };
}

export async function makeDelivery(root, env) {
  if (env.SITE_MODE === 'local') {
    const dir = join(privateDir(root, env), 'mail');
    const transport = nodemailer.createTransport({ streamTransport: true, buffer: true });
    return async job => {
      const file = join(dir, job.id + '-' + job.recipient + '.eml');
      const info = await transport.sendMail(message(job, 'robot@example.com', 'magnum@example.com'));
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await writeFile(file + '.tmp', info.message, { mode: 0o600 });
      await rename(file + '.tmp', file);
    };
  }
  const { MAIL_FROM: from, MAIL_TO: magnum } = env;
  if (!validEmail(from) || !validEmail(magnum)) throw new Error('Missing or invalid SMTP configuration');
  const transport = await smtp(env);
  return async job => {
    const info = await transport.sendMail(message(job, from, magnum));
    if (info.accepted?.length !== 1) throw new Error('Message rejected');
  };
}

async function smtp(env) {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass } = env;
  const port = Number(env.SMTP_PORT);
  if (env.SITE_MODE !== 'production' || !host || !user || !pass || ![465, 587].includes(port))
    throw new Error('Missing or invalid SMTP configuration');
  const ca = env.SMTP_CA_FILE && await readFile(env.SMTP_CA_FILE, 'utf8');
  return nodemailer.createTransport({
    host, port, secure: port === 465, requireTLS: true, forceAuth: true, auth: { user, pass },
    tls: { rejectUnauthorized: true, minVersion: 'TLSv1.2', ...(ca && { ca }) },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 30000,
    disableFileAccess: true, disableUrlAccess: true, logger: false, debug: false
  });
}

// Verify TLS and credentials without sending a message. Caller never prints provider errors.
export async function verifySmtp(env) {
  const transport = await smtp(env);
  try { return await transport.verify(); }
  finally { transport.close(); }
}

export function startWorker(store, deliver) {
  let running, closed = false, cleanAt = 0;
  async function processBatch() {
    if (Date.now() >= cleanAt) {
      await store.clean();
      cleanAt = Date.now() + 60000;
    }
    for (let i = 0; i < 20 && !closed; i++) {
      const job = await store.claim();
      if (!job) return;
      let sent = false;
      try {
        await deliver(job);
        sent = true;
      } catch {
        // SMTP errors may contain addresses or message content. Do not log them.
        console.error('[inquiries] delivery deferred', job.recipient, job.attempt);
      }
      await store.finish(job, sent);
    }
  }
  function wake() {
    if (running || closed) return;
    running = processBatch()
      .catch(() => console.error('[inquiries] outbox unavailable'))
      .finally(() => { running = undefined; });
  }
  const timer = setInterval(wake, 5000);
  timer.unref();
  wake();
  return {
    wake,
    async stop() {
      closed = true;
      clearInterval(timer);
      await running;
    }
  };
}
