import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {chrome} from '../scripts/test-app.mjs';

// No server, site build, live token, browser profile or third-party traffic.
test('Chromium withdraws analytics after a storage error and a real page reload',
  {skip: process.env.CONSENT_BROWSER !== '1', timeout: 60000}, async () => {
    const source = await readFile(new URL('../src/components/Cookie.astro', import.meta.url), 'utf8');
    const [, client] = source.match(/<script is:inline>([\s\S]*?)<\/script>/);
    const html = `<!doctype html><meta charset="utf-8">
      <button data-cookie-open>Show</button>
      <section data-cookie hidden data-analytics="synthetic">
        <p data-cookie-error hidden>Storage error</p>
        <div class="options" hidden><input type="checkbox" id="ck-s-live"></div>
        <button data-cookie-close>Accept</button><button data-cookie-close>Deny</button>
        <button data-cookie-more data-save="Save" data-customize="Change">Change</button>
      </section>
      <script>${client}</script>`;
    const browser = await chromium.launch({executablePath: chrome, headless: true});
    try {
      for (const fail of [false, true]) {
        const context = await browser.newContext({serviceWorkers: 'block'});
        const page = await context.newPage();
        page.setDefaultTimeout(5000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        let requests = 0;
        const url = 'https://consent.example.test/';
        await context.route('**/*', route => {
          if (route.request().url() === url) return route.fulfill({contentType: 'text/html', body: html});
          if (route.request().url() === 'https://static.cloudflareinsights.com/beacon.min.js') {
            requests++;
            return route.fulfill({contentType: 'text/javascript', body: 'window.mockAnalyticsRunning = true;'});
          }
          return route.abort();
        });
        await page.goto(url);
        assert.equal(requests, 0);
        await page.getByText('Accept', {exact: true}).click();
        await page.waitForFunction(() => window.mockAnalyticsRunning);
        assert.equal(requests, 1);
        await page.click('[data-cookie-open]');
        if (fail) await page.evaluate(() => {
          const set = Storage.prototype.setItem;
          Storage.prototype.setItem = function (key, value) {
            if (this === localStorage) throw new DOMException('Full', 'QuotaExceededError');
            return set.call(this, key, value);
          };
        });
        await Promise.all([page.waitForEvent('load'), page.getByText('Deny', {exact: true}).click()]);
        assert.equal(await page.isVisible('[data-cookie-error]'), fail);
        assert.equal(await page.evaluate(() => localStorage.getItem('magnum-preferences-v1')), fail ? null : 'necessary');
        assert.equal(await page.evaluate(() => Boolean(window.mockAnalyticsRunning)), false);
        await page.reload();
        assert.equal(requests, 1);
        assert.deepEqual(errors, []);
        await context.close();
      }
    } finally { await browser.close(); }
  });
