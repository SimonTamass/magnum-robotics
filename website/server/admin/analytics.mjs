import { parseBody } from '../inquiries/index.mjs';
import { check } from './accounts.mjs';

const dayMs = 86400000;
const retention = 30;
const validId = /^G-[A-Z0-9]{6,20}$/;
const publicPage = /^\/(?:ro|hu|en)\/(?:[a-z0-9-]+\/)*$/;
const dayNumber = () => Math.floor(Date.now() / dayMs);

// Keep only UTC day, approved public path and total. No visitor IDs, IPs,
// request parameters, individual timestamps, referrers or form fields.
export function analytics({db, base, inquiries, current}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS page_views (
      day INTEGER NOT NULL, path TEXT NOT NULL, views INTEGER NOT NULL,
      PRIMARY KEY (day, path)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS analytics_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1), measurementId TEXT NOT NULL
    );
    INSERT OR IGNORE INTO analytics_settings VALUES (1, '');
  `);
  const config = db.prepare('SELECT measurementId FROM analytics_settings WHERE id = 1');
  const setting = () => ({measurementId: config.get().measurementId});
  const hosted = base.protocol === 'https:' && !['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname);
  const publicId = () => {
    const id = hosted && setting().measurementId;
    return id && validId.test(id) ? id : '';
  };
  const record = db.prepare(`INSERT INTO page_views (day, path, views) VALUES (?, ?, 1)
    ON CONFLICT(day, path) DO UPDATE SET views = views + 1`);
  const purge = db.prepare('DELETE FROM page_views WHERE day < ?');
  let lastPurge;
  function prune(today) {
    if (lastPurge === today) return;
    purge.run(today - retention + 1);
    lastPurge = today;
  }
  prune(dayNumber());

  // The caller records the revision inside the same write transaction.
  function save(value) {
    check(typeof value === 'string' && (value === '' || validId.test(value)),
      'Introdu un ID de măsurare GA4, de exemplu G-ABC123DEF4. Pentru dezactivare, lasă câmpul gol.',422);
    const before = setting();
    db.prepare('UPDATE analytics_settings SET measurementId = ? WHERE id = 1').run(value);
    return {before, after: setting()};
  }

  async function report(count = 7) {
    check(count === 7 || count === 30, 'Alege o perioadă de 7 sau 30 de zile.', 400);
    const today = dayNumber(), start = today - count + 1;
    prune(today);
    const days = Array.from({length: count}, (_, index) => ({
      date: new Date((start + index) * dayMs).toISOString().slice(0,10), views: 0, inquiries: 0
    }));
    const totals = await inquiries.dailyTotals(start * dayMs);
    for (const {day, total} of totals) if (days[day - start]) days[day - start].inquiries = Number(total);
    const rows = db.prepare(`SELECT day, SUM(views) AS views FROM page_views
      WHERE day BETWEEN ? AND ? GROUP BY day`).all(start, today);
    for (const row of rows) days[row.day - start].views = row.views;
    const topPages = db.prepare(`SELECT path, SUM(views) AS views FROM page_views
      WHERE day BETWEEN ? AND ? GROUP BY path ORDER BY views DESC, path LIMIT 10`).all(start, today);
    return {
      ...setting(), gaActive: !!publicId(), timeZone: 'UTC', days, topPages,
      totalViews: days.reduce((sum,d) => sum + d.views, 0),
      totalInquiries: days.reduce((sum,d) => sum + d.inquiries, 0)
    };
  }

  // Limit public writes globally without building a visitor fingerprint.
  let bucket = 0, hits = 0;
  async function handle(req, res) {
    function reply(status, body = {ok: false}) {
      if (!req.complete) { res.setHeader('Connection','close'); req.resume(); }
      res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
      res.end(JSON.stringify(body));
    }
    const {host, origin, 'sec-fetch-site': from} = req.headers;
    if (req.url !== '/api/analytics') return reply(404);
    if (host?.toLowerCase() !== base.host || (from && from !== 'same-origin') ||
        ((origin || req.method === 'POST') && origin !== base.origin)) return reply(403);
    if (req.method === 'GET') return reply(200, {measurementId: publicId()});
    if (req.method !== 'POST') return reply(405);
    if (Number(req.headers['content-length']) > 512) return reply(413);
    const {input, status} = await parseBody(req);
    if (status) return reply(status);
    if (input?.consent !== true || Object.keys(input).length !== 2 ||
        typeof input.path !== 'string' || input.path.length > 256 || !publicPage.test(input.path) ||
        !current().files.has(input.path + 'index.html')) return reply(422);
    const second = Math.floor(Date.now()/1000);
    if (bucket !== second) { bucket = second; hits = 0; }
    if (++hits > 60) return reply(429);
    const today = dayNumber();
    prune(today);
    record.run(today, input.path);
    return reply(200, {ok:true, measurementId:publicId()});
  }

  return {handle, report, save, setting, active: () => !!publicId()};
}
