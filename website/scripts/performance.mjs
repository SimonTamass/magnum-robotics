import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import lighthouse from 'lighthouse';
import { chromium } from 'playwright';
import { chrome, root } from './test-app.mjs';
import { traceSummary, pairedMedians } from './mobile-metrics.mjs';
import { makeServer } from '../server/site.mjs';
import { createInquiries } from '../server/inquiries/index.mjs';
import { products, productPath } from '../src/data/site.ts';

// Keep this smoke independent of the browser suite on port 4588.
const port = 4589;
const release = JSON.parse(await readFile(join(root, 'dist/.release.json'), 'utf8'));
assert(['local', 'preview'].includes(release.mode), 'Run performance checks against local or preview builds only');
const remote = process.argv.includes('--deployed-preview');
const origin = remote ? release.origin : 'http://127.0.0.1:' + port;
if (remote) {
  assert(release.mode === 'preview' && new URL(origin).protocol === 'https:' &&
    origin === process.env.SITE_URL, 'Set SITE_URL to the deployed HTTPS preview origin');
}
const paired = process.argv.includes('--home');
const cold = process.argv.includes('--cold-home');
assert(!(paired && cold), 'Choose one mobile test');
const rounds = cold ? 10 : paired ? 3 : 1;
const routes = cold ? ['/ro/'] : paired ? ['/ro/', '/ro/'] : ['/ro/', '/ro/roboti/', ...products.slice(0, 1).map(item => productPath(item.slug)), '/ro/contact/'];
const temp = await mkdtemp(join(tmpdir(), 'magnum-lighthouse-'));
const env = { SITE_MODE: release.mode, SITE_URL: origin, INQUIRY_DATA_DIR: join(temp, 'inquiries') };
let api, server, browser;
try {
  if (!remote) {
    api = await createInquiries({ root, env });
    server = await makeServer({ root, env, inquiries: api });
    server.listen(port, '127.0.0.1');
    await once(server, 'listening');
  }
  const report = {mode:release.mode, origin, pages:[]};
  const configured = Number(process.env.LIGHTHOUSE_MIN_SCORE || 0);
  const floor = cold ? Math.max(91, configured) : configured;
  assert(Number.isInteger(floor) && floor>=0 && floor<=100,'Expected LIGHTHOUSE_MIN_SCORE from 0 to 100');
  // No warm-up navigation. A new profile for every first visit. Lighthouse
  // resets site storage on both visits. Never merge repeat and first scores.
  for (let round = 1; round <= rounds; round++) {
    const profile = join(temp, 'profile-' + round);
    // Chromium chooses a free debugging port and reports it in this isolated profile.
    browser = await chromium.launchPersistentContext(profile, {
      executablePath: chrome, headless: true, args: ['--remote-debugging-port=0']
    });
    const debugPort = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]);
    assert(Number.isInteger(debugPort) && debugPort > 0, 'Chromium did not provide a debugging port');
    const options = {
      port: debugPort, hostname: '127.0.0.1', onlyCategories: ['performance'], output: 'json',
      logLevel: 'error', formFactor: 'mobile', throttlingMethod: 'simulate'
    };
    for (const [index,path] of routes.entries()) {
      const url = origin + path;
      const { lhr, artifacts } = await lighthouse(url, options);
      assert(!lhr.runtimeError, path + ' ' + lhr.runtimeError?.message);
      assert.equal(lhr.finalDisplayedUrl, url, 'Unexpected redirect for ' + path);
      const requests = lhr.audits['network-requests'].details.items;
      assert(requests.some(req => req.url === url && req.statusCode === 200), 'Missing document for ' + path);
      for (const req of requests) assert(!(req.statusCode >= 400), path + ' HTTP ' + req.statusCode + ' ' + req.url);
      const metric = id => {
        const value = lhr.audits[id]?.numericValue;
        assert(Number.isFinite(value) && value >= 0, path + ' missing ' + id);
        return value;
      };
      const score = lhr.categories.performance.score;
      assert(Number.isFinite(score), 'No performance score for ' + path);
      const page = {
        path, ...(paired || cold ? {round, phase:index===0 ? 'first' : 'repeat'} : {}),
        requests:requests.length, cssRequests:requests.filter(r => r.resourceType === 'Stylesheet').length,
        benchmarkIndex:lhr.environment.benchmarkIndex,
        trace:traceSummary(artifacts.Trace?.traceEvents, lhr.audits.metrics?.details?.items?.[0]?.observedNavigationStartTs),
        score: Math.round(score * 100),
        fcpMs: Math.round(metric('first-contentful-paint')),
        lcpMs: Math.round(metric('largest-contentful-paint')),
        cls: Number(metric('cumulative-layout-shift').toFixed(4)),
        tbtMs: Math.round(metric('total-blocking-time')),
        transferBytes: metric('total-byte-weight'),
        mainThread: (lhr.audits['mainthread-work-breakdown']?.details?.items ?? []).map(
          ({group,duration}) => ({group,ms:Math.round(duration)})),
        tasks: (lhr.audits['long-tasks']?.details?.items ?? []).slice(0,5).map(
          ({url,duration}) => ({source:url?.startsWith(origin) ? url.slice(origin.length) : 'unattributed',ms:Math.round(duration)}))
      };
      assert(page.lcpMs > 0 && page.transferBytes > 0, 'Empty page measurement for ' + path);
      report.lighthouse = lhr.lighthouseVersion;
      report.browser = lhr.environment.hostUserAgent;
      report.profile = { formFactor: lhr.configSettings.formFactor, throttling: lhr.configSettings.throttlingMethod };
      report.pages.push(page);
      console.log(path, page.score + '/100', 'LCP', page.lcpMs + 'ms', 'CLS', page.cls, 'TBT', page.tbtMs + 'ms', Math.ceil(page.transferBytes / 1024) + 'KiB');
    }
    await browser.close();
    browser = undefined;
  }
  if (paired) {
    report.medians = pairedMedians(report.pages);
    console.log('Mobile medians', report.medians);
  }
  if (cold) {
    const scores = report.pages.map(p=>p.score);
    report.cold = {rounds, floor, passed:scores.filter(s=>s>=floor).length, min:Math.min(...scores), max:Math.max(...scores)};
    console.log('Cold homepage',report.cold);
  }
  await mkdir(join(root, 'reports'), { recursive: true });
  const file = (remote ? 'deployed-' : '') + (cold ? 'performance-mobile-cold.json' : paired ? 'performance-mobile.json' : 'performance.json');
  await writeFile(join(root, 'reports', file), JSON.stringify(report, null, 2) + '\n');
  for (const page of report.pages) assert(page.score>=floor,page.path+' below configured performance budget '+floor);
} finally {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  await api?.close();
  await rm(temp, { recursive: true, force: true, maxRetries: 3 });
}
