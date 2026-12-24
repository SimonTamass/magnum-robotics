// An editorial round-trip using a real isolated build and a local-only browser.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {chrome} from './test-app.mjs';
import {editorContext, json, prepareProposal} from '../ops/editor-data.mjs';
import {buildPreview, origin, preview, servePreview, snapshot} from '../ops/editor.mjs';

const before = snapshot();
const context = editorContext(before);
const path = '/ro/proba-editor-magnum/';
const title = 'O demonstrație în depozit';
const hint = 'Unde oprește robotul pe traseu?';
const demo = 'model-proba-magnum';
const hidden = 'model-ciorna-magnum';
const proposal = {revizie:context.revizie,sursa:'Test local',rezumat:'Pagină și model de probă',modificari:[
  {tip:'pagina',actiune:'creeaza',slug:'proba-editor-magnum',campuri:{
    title,lead:'Alege traseul.',published:true,sections:[
      {heading:'Punctul de plecare',text:'Pornește din zona de recepție a mărfii.'},
      {heading:'Opriri',text:'Notează opririle din depozit.'}
    ]}},
  {tip:'seo',actiune:'modifica',cale:path,campuri:{title:'Demonstrație de probă'}},
  {tip:'produs',actiune:'creeaza',slug:demo,campuri:{name:'Model de probă',type:'Robot de livrare',
    category:context.categorii[0].slug,summary:'Exemplu de transport între rafturi.',image:'cap-robot',published:true}},
  {tip:'produs',actiune:'creeaza',slug:hidden,campuri:{name:'Ciornă de probă'}},
  {tip:'meniu',actiune:'modifica',campuri:{links:[...context.meniu.links,{href:path,label:'Demonstrații'}]}},
  {tip:'continut',actiune:'modifica',campuri:{contact:{hints:{demonstratie:hint}}}}
]};
const prepared = prepareProposal(before,json(proposal));
const {folder, server} = await preview(before, prepared, true);
let browser;
try {
  assert.deepEqual(snapshot(),before);
  const sitemap = readFileSync(join(folder,'preview/dist/sitemap.xml'),'utf8');
  assert(sitemap.includes(path) && sitemap.includes('/ro/roboti/'+demo+'/') && !sitemap.includes(hidden));
  for (const route of ['/admin/', '/ro/roboti/'+hidden+'/', '/review.json', '/src/data/catalog.json']) {
    assert.equal((await fetch(origin+route)).status,404);
  }
  browser = await chromium.launch({executablePath:chrome,headless:true});
  const session = await browser.newContext({reducedMotion:'reduce'});
  const page = await session.newPage();
  const errors = [];
  page.setDefaultTimeout(9000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.route('**/*', route => {
    if (route.request().url().startsWith(origin+'/')) return route.continue();
    errors.push('External resource');
    return route.abort();
  });
  const open = async route => {
    assert.equal((await page.goto(origin+route)).status(), 200);
    await page.evaluate(() => document.fonts.ready);
  };
  for (const width of [320,390,720,1120,1366]) {
    await page.setViewportSize({width,height:900});
    await open('/ro/');
    if (width < 1120) await page.click('#menu-button');
    await page.click('#navigation a[href="'+path+'"]');
    await page.waitForURL(origin+path);
    assert.equal((await page.locator('h1').innerText()).trim(),title);
    assert.equal(await page.locator('article section').count(),2);
    assert.match(await page.title(),/Demonstrație de probă/);
    assert.equal(await page.locator('footer a[href="'+path+'"]').count(),1);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    if (width===390 || width===1366) {
      const results = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      assert.deepEqual(results.violations.map(v=>v.id),[]);
      await page.screenshot({path:join(folder,'page-'+width+'.png')});
    }
    await open('/ro/roboti/'+demo+'/');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    await page.locator('main a[href*="tip=demonstratie"]').first().click();
    await page.waitForSelector('#inquiry button[type="submit"]:enabled');
    assert.equal(await page.inputValue('#inquiry-product'),demo);
    assert.equal(await page.innerText('#inquiry-hint'),hint);
  }
  assert.deepEqual(errors,[]);
  console.log('Editorial site preview, menu, SEO, drafts, mobile, accessibility and inquiry prefill passed.');
} finally {
  await browser?.close();
  await new Promise(done=>server.close(done));
}

// Use the just-created, fictional model as the target in a second revision.
const next = {...prepared.after};
const metadata = JSON.parse(next['src/data/seo.json']);
const productPath = '/ro/roboti/'+demo+'/';
const alias = '/ro/roboti/proba-magnum-veche/';
metadata.redirects[alias] = productPath;
metadata.pages[productPath] = {title:'Model de probă'};
next['src/data/seo.json'] = json(metadata);
const removal = prepareProposal(next,json({
  revizie:editorContext(next).revizie,sursa:'Test local',rezumat:'Retragerea modelului de probă',
  modificari:[{tip:'produs',actiune:'sterge',slug:demo,nume:'Model de probă'}]
}));
const {stage} = buildPreview(removal);
const reviewed = await servePreview(stage);
try {
  for (const address of [productPath,alias]) {
    const response = await fetch(origin+address+'?test=1',{redirect:'manual'});
    assert.equal(response.status,308);
    assert.equal(response.headers.get('location'),'/ro/roboti/?test=1');
  }
  for (const address of ['/ro/','/ro/roboti/','/ro/compara/','/ro/ghid/','/ro/contact/',path,'/sitemap.xml']) {
    const response = await fetch(origin+address);
    assert.equal(response.status,200);
    const html = await response.text();
    assert(!html.includes(demo) && !html.includes(hidden),address);
  }
  assert.deepEqual(editorContext(removal.after).produse,context.produse);
  assert.deepEqual(snapshot(),before);
  console.log('Fictional product removed, old URLs redirect once, original products and source preserved.');
} finally {
  await new Promise(done=>reviewed.close(done));
}
