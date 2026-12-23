import { strict as assert } from 'node:assert';
import { mkdir } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { testApp, origin, engine } from './test-app.mjs';
import { products, services, applications, applicationPath } from '../src/data/site.ts';
import { scenarios } from '../src/data/advice.ts';

const folder = 'reports/' + engine + '-journeys';
await mkdir(folder,{recursive:true});
await testApp(async ({launch}) => {
  const context = await (await launch()).newContext({reducedMotion:'reduce'});
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
  await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
  const open = async path => {
    assert.equal((await page.goto(origin+path)).status(), 200);
    await page.evaluate(() => document.fonts.ready);
  };
  const waitForm = () => page.waitForSelector('#inquiry button[type=submit]:enabled');
  const screenshot = async name => page.screenshot({path:folder+'/'+name+'.png', animations:'disabled'});
  for (const width of [1440,390]) {
    await page.setViewportSize({width,height:width===390?844:940});
    for (const [view,path] of [['guide','/ro/ghid/'],['compare','/ro/compara/'],['services','/ro/servicii/'],
      ['about','/ro/despre-noi/'],['apps','/ro/aplicatii/'],['legal','/ro/cookie/'],
      ...(services.length ? [['service','/ro/servicii/'+services[0].slug+'/']] : [])]) {
      await open(path);
      await screenshot(view+width);
      const scan = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      for (const v of scan.violations) errors.push([view,width,v.id,v.nodes[0].target,v.nodes[0].failureSummary]);
    }
    await open('/ro/');
    if (products.length) {
      await page.click('#search-button');
      await page.fill('#header-search input',products[0].name);
      await screenshot('search'+width);
      await page.keyboard.press('ArrowDown');
      assert(await page.isVisible('#suggestions [data-index]:focus'));
      await page.keyboard.press('Escape');
      assert(await page.isVisible('#search-button:focus'));
      const pins = page.locator('.hero .pin');
      assert.equal(await pins.count(), Math.min(4, products.length));
      for (let i=0;i<await pins.count();i++) {
        const pin = pins.nth(i);
        const model = products[i];
        assert.equal(await pin.getAttribute('href'), '/ro/roboti/'+model.slug+'/');
        assert.equal(await pin.textContent(), model.name);
        const hero = page.locator('.hero [data-model="'+model.slug+'"] img');
        const image = model.slug === 'greetingbot-ad' && model.image === 'orionstar-greetingbot-ad-complet'
          ? 'orionstar-greetingbot-ad-hero' : model.image;
        assert((await hero.getAttribute('src')).startsWith('/img/'+image+'-'));
        if (image !== model.image) assert.equal(await page.locator('img[src^="/img/'+image+'-"]').count(), 1);
        await hero.evaluate(img => img.decode());
        await pin.click({trial:true});
      }
      await page.click('.find-fit');
      await page.waitForURL('**/ro/ghid/');
      const product = products.find(p=>p.applications.length) || products[0];
      const domain = product.applications[0] || '';
      await page.selectOption('#domain',domain);
      await page.click('[data-model="'+product.slug+'"]');
      if(width < 720) assert(await page.isVisible('#recommend:focus'));
      await page.reload();
      assert.equal(await page.inputValue('#domain'),domain);
      assert.equal(await page.locator('#recommend article:visible').getAttribute('data-product'),product.slug);
      await page.click('article:visible [data-demo]');
      await waitForm();
      assert.equal(await page.inputValue('#inquiry-product'),product.slug);
      assert.equal(await page.inputValue('#inquiry-application'),domain);
      assert.equal(await page.inputValue('#inquiry input[name=tip]:checked'),'demonstratie');
      await open('/ro/roboti/');
      assert.equal(await page.locator('img[src^="/img/orionstar-greetingbot-ad-hero-"]').count(), 0);
      await screenshot('catalog'+width);
      await page.fill('.start input',product.name);
      await page.keyboard.press('Enter');
      assert.equal(await page.inputValue('#f-q'),product.name);
      assert(await page.locator('#results .card:visible').count());
    }
    if (products.length>1) {
      await open('/ro/compara/?a='+products[0].slug+'&b='+products[0].slug);
      const [left,right] = await page.locator('.column select').all();
      assert.notEqual(await left.inputValue(),await right.inputValue());
      await right.selectOption(products.at(-1).slug);
      await page.reload();
      assert.equal(await right.inputValue(),products.at(-1).slug);
      assert(await page.isVisible('.compare-table'));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth+1));
      await page.click('#share');
      await page.waitForFunction(()=>document.querySelector('#copy-status').textContent.length > 0);
      await page.click('#ask-both');
      await waitForm();
      const text = await page.inputValue('#inquiry-message');
      assert(text.includes(products[0].name) && text.includes(products.at(-1).name));
      await page.click('#picked-clear');
      assert.equal(await page.inputValue('#inquiry-message'),'');
      await open('/ro/compara/');
      await page.emulateMedia({media:'print'});
      assert(!await page.isVisible('#comparator .tools'));
      assert(await page.isVisible('.compare-table'));
      await open('/ro/roboti/'+products[0].slug+'/');
      if (products[0].specs.length) {
        assert(await page.isVisible('#specs'));
        assert(!await page.isVisible('#print-specs'));
        await screenshot('print'+width);
      }
      await page.emulateMedia({media:'screen'});
    }
    const app = applications.find(a=>Object.hasOwn(scenarios,a.slug));
    if (app) {
      await open(applicationPath(app.slug));
      await page.click('.calc-link');
      assert(await page.isVisible('#calculator'));
      const inputs = page.locator('#workload input');
      for (const [i,n] of [5,3,7].entries()) await inputs.nth(i).fill(String(n));
      assert.equal(await page.innerText('#workload output'),'1 h 45 min pe lună');
      await inputs.nth(2).fill('32');
      assert(await page.isVisible('#workload .error'));
      assert(!await page.isVisible('#add-estimate'));
      await inputs.nth(2).fill('7');
      await page.locator('#workload').evaluate(el=>el.scrollIntoView({block:'center'}));
      await screenshot('time'+width);
      await page.click('#workload a');
      await waitForm();
      await page.fill('#inquiry-message','Test');
      await page.click('#add-estimate');
      await page.click('#add-estimate');
      const body = await page.inputValue('#inquiry-message');
      assert(body.startsWith('Test') && body.split('1 h 45 min').length===2);
      assert(!page.url().includes('Test'));
    }
    console.log('Search, chooser, comparison, calculator and prefill OK at',width);
  }
  for(const service of services) {
    await open('/ro/servicii/'+service.slug+'/');
    await page.click('a.start');
    await waitForm();
    assert((await page.inputValue('#inquiry-message')).includes(service.name));
  }
  await open('/ro/contact/?tip=contact&serviciu=unlisted-value&alternativa=other-value');
  await waitForm();
  assert.equal(await page.inputValue('#inquiry-message'),'');
  assert.deepEqual(errors,[]);
  console.log(services.length,'service journeys OK. No axe violations or browser errors.');
});
