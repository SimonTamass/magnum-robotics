import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';

export function privateDir(root, env) {
  const dir = resolve(root, env.INQUIRY_DATA_DIR || '.local-private');
  const path = relative(root, dir).toLowerCase().split(sep)[0];
  if (!path || ['public', 'dist', 'src'].includes(path)) throw new Error('Invalid INQUIRY_DATA_DIR');
  return dir;
}

// Hosted demo: count successful test submissions without keeping the contents
// or creating any delivery jobs. Ordinary, stateless previews do not open this.
export async function openPreviewTotals(root, env) {
  const { DatabaseSync } = await import('node:sqlite');
  const dir = privateDir(root, {INQUIRY_DATA_DIR:env.ADMIN_DATA_DIR || env.INQUIRY_DATA_DIR});
  await mkdir(dir, {recursive:true, mode:0o700});
  const db = new DatabaseSync(join(dir, 'preview-counts.sqlite'));
  db.exec(`PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS preview_counts (day INTEGER PRIMARY KEY, total INTEGER NOT NULL);`);
  const days = ms => Math.floor(ms / 86400000);
  const increment = db.prepare(`INSERT INTO preview_counts(day,total) VALUES (?,1)
    ON CONFLICT(day) DO UPDATE SET total=total+1`);
  const prune = db.prepare('DELETE FROM preview_counts WHERE day < ?');
  const current = () => {
    const today = days(Date.now());
    prune.run(today - 29);
    return today;
  };
  current();
  return {
    record: () => increment.run(current()),
    total: () => db.prepare('SELECT COALESCE(SUM(total),0) AS n FROM preview_counts WHERE day >= ?').get(days(Date.now())-29).n,
    dailyTotals: fromMs => db.prepare('SELECT day,total FROM preview_counts WHERE day >= ?').all(days(fromMs)),
    close: () => db.close()
  };
}

// Bind the ciphertext to the inquiry ID. Local records contain test data only.
function payloadCodec(env) {
  if (env.SITE_MODE !== 'production') {
    return { encode: (_, data) => data, decode: (_, data) => data };
  }
  const key = Buffer.from(env.INQUIRY_DATA_KEY || '', 'base64');
  if (key.length !== 32 || key.toString('base64') !== env.INQUIRY_DATA_KEY) {
    throw new Error('INQUIRY_DATA_KEY must contain 32 base64-encoded random bytes');
  }
  return {
    encode(id, data) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(id));
      const body = Buffer.concat([cipher.update(data, 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
    },
    decode(id, data) {
      const raw = Buffer.from(data, 'base64');
      const cipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
      cipher.setAAD(Buffer.from(id));
      cipher.setAuthTag(raw.subarray(12, 28));
      return Buffer.concat([cipher.update(raw.subarray(28)), cipher.final()]).toString('utf8');
    }
  };
}

async function sqlite(root, env, readOnly) {
  const { DatabaseSync } = await import('node:sqlite');
  const dir = privateDir(root, env);
  if (!readOnly) await mkdir(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, 'inquiries.sqlite'), { readOnly });
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  if (!readOnly) db.exec(await readFile(new URL('schema.sql', import.meta.url), 'utf8'));

  // node:sqlite has a single synchronous connection. Do not interleave transactions
  // across awaits, even when HTTP requests and the outbox run concurrently.
  let pending = Promise.resolve();
  function serial(work) {
    const next = pending.then(work);
    pending = next.catch(() => {});
    return next;
  }
  function execute(sql, params = []) {
    const values = Object.fromEntries(params.map((value, i) => ['$' + (i + 1), value]));
    return db.prepare(sql).all(values);
  }
  return {
    query: (...args) => serial(() => execute(...args)),
    transaction: work => serial(async () => {
      db.exec(readOnly ? 'BEGIN' : 'BEGIN IMMEDIATE');
      try {
        const result = await work(execute);
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }),
    close: () => serial(() => db.close())
  };
}

async function postgres(env, readOnly, connectionString) {
  const { Pool } = await import('pg');
  // Do not let URI options replace TLS settings or enable a different transport.
  if (!/^postgres(ql)?:\/\/[^?#]+$/i.test(connectionString || '')) throw new Error('Invalid PostgreSQL URL');
  let url;
  try { url = new URL(connectionString); } catch { throw new Error('Invalid PostgreSQL URL'); }
  if (!url.hostname || !url.username || !url.password || url.pathname.length < 2) throw new Error('Incomplete PostgreSQL URL');
  const ca = env.PG_CA_FILE && await readFile(env.PG_CA_FILE, 'utf8');
  const pool = new Pool({
    connectionString, max: 6, connectionTimeoutMillis: 5000, statement_timeout: 10000,
    ssl: { rejectUnauthorized: true, minVersion: 'TLSv1.2', ...(ca && { ca }) }
  });
  pool.on('error', () => console.error('[inquiries] idle database connection lost'));
  return {
    query: async (...args) => (await pool.query(...args)).rows,
    async transaction(work) {
      const client = await pool.connect();
      let discard = false;
      try {
        await client.query(readOnly ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN');
        const result = await work(async (...args) => (await client.query(...args)).rows);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        try { await client.query('ROLLBACK'); } catch { discard = true; }
        throw error;
      } finally {
        client.release(discard);
      }
    },
    close: () => pool.end()
  };
}

async function count(query, bucket, expires) {
  const [row] = await query(`INSERT INTO inquiry_limits (bucket, expires_ms, hits) VALUES ($1, $2, 1)
    ON CONFLICT (bucket) DO UPDATE SET hits = inquiry_limits.hits + 1 RETURNING hits`, [bucket, expires]);
  return row.hits;
}

export async function openStore(root, env, readOnly = false) {
  const codec = payloadCodec(env);
  const production = env.SITE_MODE === 'production';
  const db = production
    ? await postgres(env, readOnly, readOnly ? env.EXPORT_DATABASE_URL : env.DATABASE_URL)
    : await sqlite(root, env, readOnly);
  const decode = row => JSON.parse(codec.decode(row.id, row.payload));
  return {
    close: db.close,
    async checkAccess() {
      await this.ready();
      if (!production) return;
      const [role] = await db.query(`SELECT
        has_table_privilege('inquiries', 'INSERT')
        AND has_table_privilege('inquiry_outbox', 'INSERT')
        AND has_table_privilege('inquiry_outbox', 'UPDATE')
        AND has_table_privilege('inquiry_limits', 'INSERT')
        AND has_table_privilege('inquiry_limits', 'UPDATE')
        AND has_table_privilege('inquiry_limits', 'DELETE')
        AND NOT has_table_privilege('inquiries', 'DELETE, TRUNCATE')
        AND NOT pg_is_in_recovery() AS writable`);
      if (!role.writable) throw new Error('Missing PostgreSQL write access');
      // Avoid mixing incompatible data keys during a restart or rollback.
      const [old] = await db.query('SELECT id, payload FROM inquiries ORDER BY created_ms LIMIT 1');
      if (old) decode(old);
    },
    async ready() {
      await db.query(`SELECT i.id, i.created_ms, i.payload, i.challenge_nonce, o.sent_ms, o.attempts,
        o.due_ms, o.recipient, l.bucket, l.expires_ms, l.hits FROM inquiries i
        JOIN inquiry_outbox o ON i.id = o.inquiry_id CROSS JOIN inquiry_limits l WHERE 1=0`);
      return true;
    },
    async total() {
      const [row] = await db.query('SELECT COUNT(*) AS total FROM inquiries');
      return Number(row.total);
    },
    dailyTotals(fromMs) {
      return db.query(`SELECT CAST(created_ms / 86400000 AS BIGINT) AS day, COUNT(*) AS total
        FROM inquiries WHERE created_ms >= $1 GROUP BY 1`, [fromMs]);
    },
    count: (bucket, expires) => count(db.query, bucket, expires),
    clean: () => db.query('DELETE FROM inquiry_limits WHERE expires_ms <= $1', [Date.now()]),

    // Inserting the inquiry consumes the unique challenge and reserves the UUID.
    // The pair of delivery jobs becomes visible at the same commit, never earlier.
    save({ id, data, nonce, recipientBucket, expires }) {
      return db.transaction(async query => {
        const now = Date.now();
        const json = JSON.stringify(data);
        const inserted = await query(`INSERT INTO inquiries (id, created_ms, challenge_nonce, payload)
          VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id`, [id, now, nonce, codec.encode(id, json)]);
        if (!inserted.length) {
          const [old] = await query('SELECT payload FROM inquiries WHERE id = $1', [id]);
          if (!old) return 'challenge';
          return codec.decode(id, old.payload) === json ? 'duplicate' : 'conflict';
        }
        if (await count(query, recipientBucket, expires) > 5) {
          // No outbox or inquiry is retained on a recipient limit violation.
          throw new RecipientLimit();
        }
        await query(`INSERT INTO inquiry_outbox (inquiry_id, recipient, due_ms)
          VALUES ($1,'magnum',$2), ($1,'customer',$2)`, [id, now]);
        return 'saved';
      });
    },

    // Lease one delivery at a time. Never hold a database lock during SMTP.
    claim() {
      return db.transaction(async query => {
        const now = Date.now();
        const [row] = await query(`SELECT i.id, i.payload, o.recipient, o.attempts
          FROM inquiry_outbox o JOIN inquiries i ON i.id = o.inquiry_id
          WHERE o.sent_ms IS NULL AND o.due_ms <= $1 ORDER BY o.due_ms, o.recipient DESC
          LIMIT 1 ${production ? 'FOR UPDATE OF o SKIP LOCKED' : ''}`, [now]);
        if (!row) return null;
        const attempt = row.attempts + 1;
        await query(`UPDATE inquiry_outbox SET attempts=$1, due_ms=$2 WHERE inquiry_id=$3 AND recipient=$4`,
          [attempt, now + 5 * 60000, row.id, row.recipient]);
        return { id: row.id, recipient: row.recipient, attempt, data: () => decode(row) };
      });
    },
    finish({ id, recipient, attempt }, delivered) {
      const delay = Math.min(60 * 2 ** (attempt - 1), 21600) * 1000;
      const now = Date.now();
      return db.query(`UPDATE inquiry_outbox SET sent_ms=$1, due_ms=$2
        WHERE inquiry_id=$3 AND recipient=$4 AND attempts=$5 AND sent_ms IS NULL`,
        [delivered ? now : null, now + delay, id, recipient, attempt]);
    },
    eachRecord(write) {
      if (!readOnly) throw new Error('Read-only connection required');
      return db.transaction(async query => {
        if (production) {
          const [role] = await query(`SELECT
            NOT has_table_privilege('inquiries', 'DELETE, TRUNCATE')
            AND NOT has_any_column_privilege('inquiries', 'INSERT, UPDATE')
            AND NOT has_column_privilege('inquiries', 'challenge_nonce', 'SELECT')
            AND NOT has_any_column_privilege('inquiry_outbox', 'SELECT, INSERT, UPDATE')
            AS restricted`);
          if (!role.restricted) throw new Error('Restricted export role required');
        }
        let last = '';
        for (;;) {
          const rows = await query(`SELECT id, created_ms, payload FROM inquiries
            WHERE id > $1 ORDER BY id LIMIT 250`, [last]);
          if (!rows.length) return;
          for (const row of rows) {
            last = row.id;
            await write({ id: row.id, created: new Date(Number(row.created_ms)).toISOString(), ...decode(row) });
          }
        }
      });
    }
  };
}

export class RecipientLimit extends Error {}

// Separate maintenance connections deliberately have no access to the payload key.
export async function inspectOutbox(env) {
  if (env.SITE_MODE !== 'production') throw new Error('Expected production configuration');
  const db = await postgres(env, true, env.MONITOR_DATABASE_URL);
  try {
    return await db.transaction(async query => {
      const [role] = await query(`SELECT NOT has_any_column_privilege('inquiries', 'SELECT')
        AND NOT has_any_column_privilege('inquiry_outbox', 'UPDATE, INSERT')
        AND NOT has_table_privilege('inquiry_outbox', 'DELETE, TRUNCATE') AS restricted`);
      if (!role.restricted) throw new Error('Restricted monitor role required');
      const rows = await query(`SELECT recipient, count(*)::int AS pending,
        count(*) FILTER (WHERE attempts >= 2)::int AS repeated,
        count(*) FILTER (WHERE due_ms < $1)::int AS overdue,
        count(*) FILTER (WHERE due_ms = 9223372036854775807)::int AS held
        FROM inquiry_outbox WHERE sent_ms IS NULL GROUP BY recipient ORDER BY recipient`,
        [Date.now() - 300000]);
      return { alert: rows.some(row => row.repeated || row.overdue || row.held), queues: rows };
    });
  } finally { await db.close(); }
}

export async function expireInquiries(env, apply = false) {
  const days = Number(env.INQUIRY_RETENTION_DAYS);
  if (env.SITE_MODE !== 'production' || !/^[1-9]\d{0,4}$/.test(env.INQUIRY_RETENTION_DAYS || '')
      || typeof apply !== 'boolean') throw new Error('Approved retention required');
  const db = await postgres(env, !apply, env.RETENTION_DATABASE_URL);
  try {
    return await db.transaction(async query => {
      const [role] = await query(`SELECT has_table_privilege('inquiries', 'DELETE')
        AND NOT has_table_privilege('inquiries', 'TRUNCATE')
        AND NOT has_any_column_privilege('inquiries', 'INSERT, UPDATE')
        AND NOT has_column_privilege('inquiries', 'payload', 'SELECT') AS restricted`);
      if (!role.restricted) throw new Error('Restricted retention role required');
      const cutoff = Date.now() - days * 86400000;
      const [result] = await query(apply
        ? `WITH removed AS (DELETE FROM inquiries WHERE created_ms < $1 RETURNING 1)
           SELECT count(*)::int AS records FROM removed`
        : 'SELECT count(created_ms)::int AS records FROM inquiries WHERE created_ms < $1', [cutoff]);
      return { applied: apply, days, cutoff: new Date(cutoff).toISOString(), records: result.records };
    });
  } finally { await db.close(); }
}
