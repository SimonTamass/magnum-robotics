// Exercise the exported file from disk, including the CSP and untrusted JSON.
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {chrome} from './test-app.mjs';

const revizie = 'b'.repeat(64);
const context = {
  revizie, pagini: [], imagini: [], categorii: [{slug: 'livrare', name: 'Livrare'}],
  produse: [{slug: 'model', name: 'Model de test', category: 'livrare', published: true,
    summary: 'Rezumat inițial', specs: [{label: 'Tăvi', value: 'Două'}]},
    {slug: 'draft', name: 'Model nepublicat', published: false}],
  continut: {home: {title: 'Titlu existent'}}, meniu: {links: []}, seo: {}
};
const hostile = '<img src="https://invalid.example/" onerror="alert(1)">';
const proposal = {revizie, sursa: 'Exemplu fictiv', rezumat: 'Vizită la atelier', modificari: [
  {tip: 'pagina', actiune: 'creeaza', slug: 'vizita', campuri: {
    title: 'Ziua porților deschise', lead: 'Pregătește vizita la atelier.',
    sections: [{heading: 'Traseul', text: 'Vizitezi atelierul în grupuri mici.'}], published: true}},
  {tip: 'produs', actiune: 'modifica', slug: 'model', campuri: {summary: 'Rezumat nou'}},
  {tip: 'produs', actiune: 'creeaza', slug: 'schita', campuri: {name: 'Schiță exemplu'}},
  {tip: 'continut', actiune: 'modifica', campuri: {home: {lead: hostile}}},
  {tip: 'seo', actiune: 'modifica', cale: '/ro/vizita/', campuri: {description: 'Atelier demonstrativ'}},
  {tip: 'meniu', actiune: 'modifica', campuri: {links: [{label: 'Acasă', href: '/ro/'}]}}
]};
const removal = {tip: 'produs', actiune: 'sterge', slug: 'model', nume: 'Model de test'};
const request = (...modificari) => ({revizie, sursa: 'Mesajul solicitantului', rezumat: 'Retragerea modelului de test.', modificari});
const template = await readFile(new URL('../ops/editor-chat/previzualizare.html', import.meta.url), 'utf8');
const directory = await mkdtemp(join(tmpdir(), 'magnum-editor-test-'));
const output = join(directory, 'previzualizare.html');
let browser;
try {
  await writeFile(output, template.replace('__CONTEXT_BASE64__', Buffer.from(JSON.stringify(context)).toString('base64')));
  browser = await chromium.launch({executablePath: chrome, headless: true});
  const page = await browser.newPage({offline: true});
  page.setDefaultTimeout(5000);
  const problems = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('console', message => { if (message.type() === 'error') problems.push(message.text()); });
  page.on('request', request => { if (request.url() !== pathToFileURL(output).href) problems.push(request.url()); });
  page.on('dialog', async dialog => { problems.push('Unexpected dialog'); await dialog.dismiss(); });
  await page.goto(pathToFileURL(output).href);
  const picker = page.locator('input[type=file]');
  assert(await picker.isEnabled(), 'Preview offline script disabled or CSP hash stale');
  const select = data => picker.setInputFiles({name: 'propunere.json', mimeType: 'application/json',
    buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data))});
  await select(proposal);
  await page.locator('article').first().waitFor();
  assert.equal(await page.locator('article').count(), 6);
  await page.locator('#import summary').click();
  const command = await page.locator('#message').inputValue();
  assert(command.startsWith('@claude importa\n```json\n'));
  assert.deepEqual(JSON.parse(command.split('\n')[2]), proposal);
  await page.fill('#head','bad');
  assert(await page.locator('#select').isDisabled());
  await page.fill('#head','a'.repeat(40));
  assert((await page.locator('#message').inputValue()).startsWith('@claude importa '+'a'.repeat(40)+'\n'));
  await page.locator('#import summary').click();
  await page.evaluate(() => window.scrollTo(0,0));
  assert.equal(await page.locator('.draft').count(), 1);
  assert.equal(await page.locator('article h2').first().textContent(), 'Ziua porților deschise');
  assert.equal(await page.locator('article dd').first().textContent(), 'Două');
  assert.equal(await page.locator('img,a,iframe,form').count(), 0);
  assert((await page.locator('#review').textContent()).includes(hostile));
  await page.locator('summary').nth(1).click();
  assert((await page.locator('article').nth(1).innerText()).includes('Rezumat inițial'));
  await mkdir('reports/editor-preview', {recursive: true});
  async function screenshots(prefix) {
    for (const width of [1366, 375]) {
      await page.setViewportSize({width, height: 900});
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({path: 'reports/editor-preview/' + prefix + width + '.png', fullPage: !!prefix});
    }
  }
  await screenshots('');
  await select(request(removal));
  const warning = page.locator('article.removal');
  await warning.waitFor();
  assert.equal(await page.locator('article').count(), 1);
  assert.equal(await warning.locator('h2').textContent(), removal.nume);
  assert.match(await warning.innerText(), /Ștergere propusă/i);
  assert.match(await warning.innerText(), /Necesită aprobare umană/);
  assert.match(await warning.innerText(), /Previzualizarea nu șterge produsul/);
  assert.deepEqual(await warning.locator('dd').allTextContents(), ['/ro/roboti/model/', '/ro/roboti/']);
  assert.equal(await page.locator('a,form,article button').count(), 0);
  assert.equal(await page.locator('#head').inputValue(), '');
  assert.deepEqual(JSON.parse((await page.locator('#message').inputValue()).split('\n')[2]), request(removal));
  await screenshots('removal-');
  for (const [invalid, reason] of [[{...proposal, revizie: '0'.repeat(64)}, 'altă revizie'],
    [request(proposal.modificari[0], removal), 'separată'], [request(removal, removal), 'separată'],
    [request({...removal, campuri: {}}), 'suplimentare'], [request({...removal, tip: 'pagina'}), 'suplimentare'],
    [request({...removal, nume: 'model de test'}), 'denumirea exactă'],
    [request({...removal, slug: 'absent'}), 'denumirea exactă'],
    [request({...removal, slug: 'draft', nume: 'Model nepublicat'}), 'denumirea exactă'],
    ['{', 'JSON valid'], ['{"a":1,"a":2}', 'duplicat'], ['x'.repeat(262145), 'depășește'], [{...proposal, modificari: []}, 'incorectă']]) {
    await select(invalid);
    await page.getByRole('alert').filter({hasText: reason}).waitFor();
    assert.equal(await page.locator('article').count(), 0);
    assert(await page.locator('#import').isHidden());
    assert.equal(await page.locator('#message').inputValue(), '');
  }
  await select(proposal);
  await page.locator('article').first().waitFor();
  assert.equal(await page.locator('article').nth(1).locator('h2').textContent(), removal.nume);
  assert.deepEqual(problems, []);
  console.log('Offline preview, mobile widths, isolated removal requests, private import and text rendering passed.');
} finally {
  await browser?.close();
  await rm(directory, {recursive: true, force: true});
}
