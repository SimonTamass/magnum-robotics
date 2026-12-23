import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

// Run the actual inline client. The DOM is synthetic and never downloads a beacon.
const source = await readFile(new URL('../src/components/Cookie.astro', import.meta.url), 'utf8');
const scripts = [...source.matchAll(/<script is:inline>([\s\S]*?)<\/script>/g)];
assert.equal(scripts.length, 1);
const key = 'magnum-preferences-v1';
function storage() {
  const entries = new Map();
  return {
    getItem(name) {
      if (this.noRead) throw new DOMException('Denied', 'SecurityError');
      return entries.get(name) ?? null;
    },
    setItem(name, value) {
      if (this.noWrite) throw new DOMException('Full', 'QuotaExceededError');
      if (!this.ignored) entries.set(name, value);
    },
    removeItem(name) {
      if (this.noDelete) throw new DOMException('Denied', 'SecurityError');
      entries.delete(name);
    }
  };
}
function button() {
  return { dataset: {}, addEventListener(type, cb) { this[type] = cb; }, focus() {}, setAttribute() {} };
}
function page(localStorage, sessionStorage = storage(), token = 'offline', search = '') {
  const open = button(), accept = button(), deny = button(), customize = button(), options = {}, stats = button();
  const error = { hidden: true };
  const panel = {
    hidden: true, dataset: { analytics: token },
    querySelector(selector) {
      return ({ '[data-cookie-more]': customize, '[data-cookie-error]': error, '.options': options,
        '#ck-s-live': stats, 'button:enabled': accept })[selector];
    },
    querySelectorAll(selector) {
      assert.equal(selector, '[data-cookie-close]');
      return [accept, deny];
    }
  };
  let script, loads = 0;
  const document = {
    querySelector(selector) { assert.equal(selector, '[data-cookie]'); return panel; },
    querySelectorAll(selector) { assert.equal(selector, '[data-cookie-open]'); return [open]; },
    addEventListener() {},
    getElementById(id) { assert.equal(id, 'web-analytics'); return script; },
    createElement(tag) {
      assert.equal(tag, 'script');
      return { dataset: {}, remove() { script = null; } };
    },
    head: { appendChild(node) {
      assert.equal(node.src, 'https://static.cloudflareinsights.com/beacon.min.js');
      assert.deepEqual(JSON.parse(node.dataset.cfBeacon), {token, spa: false});
      script = node;
      loads++;
    } }
  };
  const events = {};
  const location = { search, hash: '', reload() { this.reloaded = true; }, replace(url) { this.redirect = url; } };
  runInNewContext(scripts[0][1], {
    document, location, localStorage, sessionStorage, URLSearchParams, addEventListener(type, cb) { events[type] = cb; }
  }, { timeout: 1000 });
  return {
    open, accept, deny, customize, stats, error, panel, location, events,
    get active() { return Boolean(script); }, get loads() { return loads; }
  };
}

test('no token, no valid decision or an explicit denial cannot start analytics', () => {
  const db = storage();
  db.setItem(key, 'analytics');
  assert.equal(page(db, storage(), '').loads, 0);
  db.setItem(key, 'bad-value');
  const first = page(db);
  assert.ok(!first.active && !first.panel.hidden);
  first.deny.click();
  assert.equal(db.getItem(key), 'necessary');
  assert.equal(page(db).loads, 0);
});

test('consent loads one script. A custom withdrawal removes it and requests a fresh document', () => {
  const db = storage();
  const first = page(db);
  first.accept.click();
  assert.equal(db.getItem(key), 'analytics');
  first.accept.click();
  assert.equal(first.loads, 1);
  const next = page(db);
  assert.equal(next.loads, 1);
  next.open.click();
  next.customize.click();
  assert.equal(next.stats.checked, true);
  next.stats.checked = false;
  next.customize.click();
  assert.ok(!next.active && next.location.reloaded);
  assert.equal(db.getItem(key), 'necessary');
  assert.equal(page(db).loads, 0);
});

test('storage errors and ignored writes never grant consent', () => {
  for (const option of ['noRead', 'noWrite', 'ignored']) {
    const db = storage();
    db[option] = true;
    const view = page(db);
    view.accept.click();
    assert.ok(!view.error.hidden && !view.panel.hidden);
    assert.equal(view.loads, 0);
    assert.equal(page(db).loads, 0);
  }
});

test('withdrawal after a write error removes the old opt-in and explains the failure after reload', () => {
  const db = storage(), session = storage();
  const view = page(db, session);
  view.accept.click();
  view.open.click();
  db.noWrite = true;
  view.deny.click();
  assert.ok(!view.active && view.location.reloaded);
  assert.equal(db.getItem(key), null);
  const fresh = page(db, session);
  assert.ok(!fresh.error.hidden && !fresh.panel.hidden && !fresh.active);
  db.noWrite = false;
  fresh.deny.click();
  assert.equal(db.getItem(key), 'necessary');
  assert.ok(page(db, session).panel.hidden);
});

test('read-only storage with an old opt-in cannot resume tracking on reload, a new tab or history navigation', () => {
  const db = storage(), session = storage();
  const view = page(db, session);
  view.accept.click();
  db.noWrite = db.noDelete = true;
  view.deny.click();
  assert.equal(db.getItem(key), 'analytics');
  assert.ok(!view.active && view.location.reloaded);
  assert.equal(page(db, session).loads, 0);
  assert.equal(page(db).loads, 0);
  db.noWrite = db.noDelete = false;
  assert.equal(page(db, session).loads, 0);
  const a = page(db), b = page(db);
  db.setItem(key, 'necessary');
  a.events.storage({ key });
  b.events.pageshow({ persisted: true });
  for (const tab of [a, b]) assert.ok(!tab.active && tab.location.reloaded);
});

test('both stores blocked during withdrawal signal the error in the replacement URL', () => {
  const db = storage(), session = storage();
  const view = page(db, session, 'offline', '?tip=contact');
  view.accept.click();
  session.noWrite = db.noWrite = db.noDelete = true;
  view.deny.click();
  assert.ok(!view.active);
  assert.equal(view.location.redirect, '?tip=contact&cookie=storage-error');
  const next = page(db, session, 'offline', view.location.redirect);
  assert.ok(!next.error.hidden && !next.active);
});
