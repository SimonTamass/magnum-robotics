import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { testApp, origin, engine } from './test-app.mjs';
import { errorStatus } from '../server/error-pages.mjs';
import { checkErrorPages } from './check-error-pages.mjs';
import { products, categories, applications, requestPath, searchText } from '../src/data/site.ts';

const folder=engine==='chromium' ? 'reports' : 'reports/'+engine;
await mkdir(folder+'/screens',{recursive:true});
await testApp(async ({launch,release})=>{
  const browser=await launch();
  await checkErrorPages(browser,origin,folder+'/screens',release.mode==='local' && !!release.local);
  const context=await browser.newContext({reducedMotion:'reduce'});
  const page=await context.newPage();
  const issues=[];
  // All assets in these local tests must be local, even on a developer machine.
  await page.route('**/*',route=>{
    if (route.request().url().startsWith(origin+'/')) return route.continue();
    return route.abort();
  });
  page.setDefaultTimeout(12000);
  const waitForm=()=>page.waitForSelector('#inquiry button[type="submit"]:enabled');
  page.on('pageerror',e=>issues.push('pageerror '+e.message));
  page.on('console',m=>{ if(m.type()==='error') issues.push(m.text()); });
  page.on('request',req=>{ if(!req.url().startsWith(origin+'/')) issues.push('Unexpected request: '+req.url()); });
  const open=async path=>{
    const response=await page.goto(origin+path);
    assert.equal(response.status(),200,path);
    await page.evaluate(()=>document.fonts.ready);
  };
  const first=products[0];
  const views=[['home','/ro/'],['catalog','/ro/roboti/'],['category','/ro/roboti/categorie/'+categories[0].slug+'/'],
    ...(first ? [['product','/ro/roboti/'+first.slug+'/']] : []),
    ['application','/ro/aplicatii/'+applications[0].slug+'/'],['contact','/ro/contact/'],
    ['offer',requestPath('oferta',first)]];
  const result={engine,version:browser.version(),products:products.length,views:views.map(([name])=>name),widthChecks:0,accessibility:[],issues};
  assert.equal((await (await fetch(origin+'/healthz')).json()).revision,'test');
  assert.equal((await fetch(origin+'/')).url, origin+'/ro/');
  assert.equal((await fetch(origin+'/.release.json')).status,404);
  assert.equal((await fetch(origin+'/ro/absent/')).status,404);
  assert.match((await fetch(origin+'/ro/')).headers.get('content-security-policy'),/script-src 'self'/);
  const routes=Object.keys(release.hashes).filter(k=>!errorStatus(k)).map(k=>k.replace(/index\.html$/,''));
  for(const path of routes) {
    await open(path);
    for(const width of [ 320,390,720,834,1024,1120,1440]) {
      await page.setViewportSize({width,height:width<500?844:930});
      // Wait until the browser has applied the new media queries, fonts and visual viewport.
      const extra=await page.evaluate(async width=>{
        await document.fonts.ready;
        const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
        for (let n=0;n<12;n++) {
          await frame();
          if(window.innerWidth===width && document.documentElement.scrollWidth<=width+1) return 0;
        }
        return document.documentElement.scrollWidth-width;
      },width);
      if(extra>1) issues.push('Horizontal overflow '+path+' '+width+' by '+extra);
      result.widthChecks++;
    }
  }
  for(const [name,path] of views) {
    for(const width of [1440,390]) {
      await page.setViewportSize({width,height:width===390?844:900});
      await open(path);
      if (await page.locator('#inquiry').count()) await waitForm();
      if (name==='offer' && first) {
        await page.waitForSelector('#picked');
        assert.equal(await page.innerText('#picked-name'),products[0].name);
        assert.equal(await page.inputValue('#inquiry input[name=tip]:checked'),'oferta');
      }
      await page.evaluate(async()=>{
        const images=Array.from(document.querySelectorAll('img[src]'));
        await Promise.all(images.map(im=>{im.loading='eager';return im.decode();}));
      });
      await page.screenshot({path:folder+'/screens/'+name+'-'+width+'.png',fullPage:true,animations:'disabled'});
      if (name==='home') await page.screenshot({path:folder+'/screens/intro-'+width+'.png',animations:'disabled'});
      const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      for(const rule of scan.violations) result.accessibility.push({name,width,id:rule.id,impact:rule.impact,
        matches:rule.nodes.slice(0,4).map(n=>({target:n.target,why:n.failureSummary}))});
    }
  }
  await writeFile(folder+'/browser.json',JSON.stringify(result,null,2));
  console.log('Widths:',result.widthChecks,'Axe violations:',result.accessibility.length,'browser errors:',issues.length);
  const count=()=>page.locator('#results > div:visible').count();
  await open('/ro/?cookie=1');
  assert(await page.isVisible('[data-cookie]'));
  const capturePanel = async name => {
    await page.screenshot({path:folder+'/screens/'+name+'.png',animations:'disabled'});
    const scan = await new AxeBuilder({page}).include('[data-cookie]').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
    assert.deepEqual(scan.violations.map(v=>[v.id,v.nodes[0].failureSummary]),[]);
  };
  await capturePanel('cookies-mobile');
  await page.setViewportSize({width:1440,height:940});
  await capturePanel('cookies-desktop');
  if (await page.isVisible('[data-cookie-more]')) {
    assert(!await page.isChecked('#ck-s-live'));
    await page.click('[data-cookie-more]');
    assert(await page.isVisible('#ck-s-live:focus'));
    assert(await page.isDisabled('#ck-n-live') && await page.isChecked('#ck-n-live'));
    await page.keyboard.press('Space');
    assert(await page.isChecked('#ck-s-live'));
    await capturePanel('cookies-options');
    for (const width of [720,390,320]) {
      await page.setViewportSize({width,height:width===320 ? 480 : 844});
      assert(await page.locator('[data-cookie]').evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().bottom<=innerHeight));
      if (width===390) await capturePanel('cookies-options-mobile');
    }
    await page.click('[data-cookie-dismiss]');
    assert(!await page.isVisible('[data-cookie]'));
    await open('/ro/?cookie=1');
    assert(!await page.isChecked('#ck-s-live'), 'Closing without saving must discard draft changes');
  }
  await page.setViewportSize({width:390,height:844});
  await page.click('#menu-button');
  assert(await page.isVisible('#navigation'));
  assert(!await page.isVisible('[data-cookie]'));
  await page.keyboard.press('Escape');
  assert(!await page.isVisible('#navigation'));
  assert(await page.isVisible('[data-cookie]'));
  if (first) {
    await page.click('#menu-button');
    await page.click('#search-button');
    assert(!await page.isVisible('#navigation'));
    assert(await page.isVisible('#header-search input:focus'));
    await page.keyboard.press('Escape');
    assert(!await page.isVisible('#header-search'));
    assert(await page.isVisible('#search-button:focus'));
    assert(await page.isVisible('[data-cookie]'));
  }
  await page.keyboard.press('Escape');
  assert(!await page.isVisible('[data-cookie]'));
  await page.click('footer [data-cookie-open]');
  if (await page.isVisible('[data-cookie-more]')) await page.click('[data-cookie-more]');
  await page.getByText('Doar necesare',{exact:true}).click();
  assert(!await page.isVisible('[data-cookie]'));
  assert(await page.isVisible('footer [data-cookie-open]:focus'));
  assert(await page.isVisible('[data-cookie-saved].visible'));
  await page.waitForSelector('.back-top:visible');
  await page.click('.back-top');
  await page.waitForFunction(()=>window.scrollY===0);
  assert(await page.isVisible('#continut:focus'));
  await open('/ro/');
  assert(!await page.isVisible('[data-cookie]'));
  if (release.mode==='local') {
    await page.click('footer [data-cookie-open]');
    await page.click('[data-cookie-more]');
    assert(!await page.isChecked('#ck-s-live'));
    await page.check('#ck-s-live');
    await Promise.all([
      page.waitForResponse(r=>r.url()===origin+'/api/analytics' && r.request().method()==='POST' && r.ok()),
      page.click('[data-cookie-more]')
    ]);
    await open('/ro/cookie/');
    assert(!await page.isVisible('[data-cookie]'));
    await page.click('article [data-cookie-open]');
    await page.click('[data-cookie-more]');
    assert(await page.isChecked('#ck-s-live'));
    await page.uncheck('#ck-s-live');
    await page.click('[data-cookie-more]');
    await open('/ro/');
    assert.equal(await page.evaluate(()=>localStorage.getItem('magnum-preferences-v2')), 'necessary');
  }
  if (first) {
    await page.keyboard.press('Control+k');
    assert(await page.isVisible('#header-search input:focus'));
    await page.fill('#header-search input',first.name);
    await page.keyboard.press('ArrowDown');
    assert(await page.isVisible('#suggestions [data-index]:focus'));
    await page.keyboard.press('ArrowUp');
    assert(await page.isVisible('#header-search input:focus'));
    await page.click('#clear-search');
    assert.equal(await page.inputValue('#header-search input'),'');
    await page.keyboard.press('Escape');
    for (const width of [1440,390]) {
      await page.setViewportSize({width,height:900});
      await open('/ro/');
      await page.click('#search-button');
      await page.fill('#header-search input',first.name);
      if (width===390) await page.click('#header-search button[type=submit]');
      else await page.keyboard.press('Enter');
      await page.waitForURL(/\/ro\/roboti\/\?q=.*#filters$/);
      assert.equal(await page.inputValue('#f-q'),first.name);
      assert(await page.locator('#results > div').first().isVisible());
    }
  } else {
    assert.equal(await page.locator('#search-button').count(),0);
  }
  await open('/ro/roboti/');
  assert.equal(await count(),products.length);
  if (first) {
    await page.fill('#f-q','fără-rezultate-xyz');
    await page.waitForSelector('#empty');
    assert.equal(await count(),0);
    await page.click('#empty [data-reset]');
    assert.equal(await count(),products.length);
    await page.click('#filter-toggle');
    assert.equal(await page.locator('#filter-toggle').getAttribute('aria-expanded'),'true');
    await page.setViewportSize({width:1440,height:900});
    const plain=first.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    await page.fill('#f-q',plain);
    for(const [field,val] of [['categorie',first.category],['tip',first.type],['functie',first.features[0]],['domeniu',first.applications[0]]]) {
      if(val) await page.selectOption('#f-'+field,val);
    }
    await page.reload();
    // A catalog can contain product names which are substrings of other names.
    const expected=products.filter(p=>p.category===first.category && p.type===first.type
      && (!first.features.length || p.features.includes(first.features[0]))
      && (!first.applications.length || p.applications.includes(first.applications[0]))
      && searchText(p).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().includes(plain));
    assert.equal(await count(),expected.length);
    assert(await page.locator('#results > div').first().isVisible());
    assert.equal(await page.inputValue('#f-q'),plain);
    await page.click('#clear');
    assert.equal(await count(),products.length);
    for (const kind of ['oferta','demonstratie','proiect','header']) {
      await open('/ro/roboti/'+first.slug+'/');
      if(kind==='oferta' && await page.locator('.gallery label').count()>1) {
        await page.locator('.gallery label').nth(1).click();
        assert(await page.locator('.gallery input[type=radio]').nth(1).isChecked());
      }
      await page.locator(kind==='header'?'header .quote':'main a[href*="tip='+kind+'"]').first().click();
      await page.waitForURL(/\/ro\/contact\//);
      await waitForm();
      assert.equal(await page.inputValue('#inquiry-product'),first.slug,kind+' CTA '+page.url());
      assert.equal(await page.inputValue('#inquiry input[name=tip]:checked'),kind==='header'?'oferta':kind);
    }
  } else {
    assert.equal(await page.locator('#filters').count(),0);
    const empty = page.locator('main .empty');
    assert(await empty.getByRole('heading').isVisible(), 'Empty catalog needs an explanation');
    await empty.locator('a[href*="tip=proiect"]').click();
    await page.waitForURL(/\/ro\/contact\//);
    await waitForm();
    assert.equal(await page.inputValue('#inquiry input[name=tip]:checked'),'proiect');
    if(await page.locator('#inquiry-product').count()) assert.equal(await page.inputValue('#inquiry-product'),'');
  }
  await open('/ro/aplicatii/'+applications[0].slug+'/');
  await waitForm();
  await page.locator('a[href="#inquiry"]').first().click();
  assert.equal(await page.inputValue('#inquiry-application'),applications[0].slug);
  assert.equal(await page.inputValue('#inquiry input[name=tip]:checked'),'proiect');
  await open('/ro/contact/');
  await waitForm();
  assert.equal(await page.inputValue('#inquiry input[name=tip]:checked'),'contact');
  await page.click('#inquiry [type=submit]');
  assert(await page.isVisible('#name-error'));
  assert.equal(await page.locator('[data-face]').first().getAttribute('data-mood'),'trist');
  await page.fill('#inquiry-name','Browser Test');
  await page.fill('#inquiry-email','fixture@example.org');
  await page.fill('#inquiry-message','Verificare locală a formularului');
  const operands=(await page.innerText('#inquiry-question')).match(/\d+/g).map(Number);
  await page.fill('#inquiry-answer',String(operands[0]+operands[1]));
  const submission=page.waitForResponse(r=>r.url().endsWith('/api/inquiries'));
  await page.click('#inquiry [type=submit]');
  const submitted=await submission;
  assert(submitted.ok(),'submission failed '+submitted.status());
  await page.waitForSelector('#inquiry-result');
  assert.equal(await page.locator('[data-face]').first().getAttribute('data-mood'),'bucuros');
  assert(!page.url().includes('example.org'));
  assert.equal(await page.inputValue('#inquiry-name'),'');
  // The doorway preserves the illustration in portrait and opens full screen in landscape.
  await page.emulateMedia({reducedMotion:'no-preference'});
  // Exercise native lazy rendering before the screenshot helper forces eager
  // image decoding. A visible slot must contain its photo, even when scrolling back.
  await page.setViewportSize({width:390,height:844});
  await open('/ro/');
  const shutters=page.locator('.hero .stins');
  assert.equal(await shutters.count(),2);
  await page.waitForSelector('.hero .scene:not([data-arriving])', {state:'attached',timeout:6000});
  assert(await shutters.evaluateAll(els=>els.every(el=>el.getClientRects().length &&
    getComputedStyle(el).animationName!=='none')),'Mobile opening lights are missing');
  // Jump directly to the last portal and back before any eager screenshot
  // loading. Both the robot and its light spill beyond the reserved box.
  const portals=page.locator('.directions .poarta');
  assert.equal(await portals.count(),categories.length);
  for (const index of [categories.length-1,0]) {
    await portals.nth(index).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await page.waitForFunction(index=>{
      const el=document.querySelectorAll('.directions .poarta')[index];
      const img=el.querySelector('img');
      const style=getComputedStyle(el);
      return img.complete && img.naturalWidth>0 && style.visibility==='visible' &&
        style.contentVisibility!=='hidden' && el.getBoundingClientRect().height>0 &&
        (el.classList.contains('flat') || style.overflow==='visible');
    },index);
  }
  assert.equal(await page.locator('.directions[data-offscreen]').count(),0);
  const cards=page.locator('.use-cases .view img');
  const countCards=await cards.count();
  assert.equal(countCards,applications.length);
  for (const index of [...Array(countCards).keys(),0]) {
    const card=cards.nth(index);
    await card.evaluate(img=>img.scrollIntoView({block:'center',behavior:'instant'}));
    await page.waitForFunction(index=>{
      const img=document.querySelectorAll('.use-cases .view img')[index];
      const b=img.getBoundingClientRect();
      return img.complete && img.naturalWidth>0 && b.height>0 &&
        document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===img;
    },index);
    await card.evaluate(img=>img.decode());
  }
  await page.waitForFunction(()=>document.querySelector('.site-head').classList.contains('solid'));
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await page.waitForFunction(()=>!document.querySelector('.site-head').classList.contains('solid'));
  result.mobileHome={cards:countCards,portals:categories.length,shutters:2,scroll:true};
  await page.setViewportSize({width:834,height:930});
  await open('/ro/aplicatii/'+applications[0].slug+'/');
  if (await page.evaluate(()=>CSS.supports('animation-timeline: view()'))) {
    assert.equal(await page.locator('.trecere .prag').evaluate(el=>el.offsetHeight),620);
    assert.equal(await page.locator('.prag .text').evaluate(el=>getComputedStyle(el).opacity),'1');
    await page.evaluate(()=>window.scrollTo({top:300,behavior:'instant'}));
    await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.prag .text')).opacity)<0.05);
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await page.setViewportSize({width:1024,height:768});
    await open('/ro/aplicatii/'+applications[0].slug+'/');
    assert.equal(await page.locator('.trecere .prag').evaluate(el=>el.offsetHeight),768);
    assert.equal(await page.locator('.prag .text').evaluate(el=>getComputedStyle(el).opacity),'1');
    await page.evaluate(()=>{
      document.querySelector('.crumbs li:nth-last-child(2) a').focus();
      window.scrollTo({top:640,behavior:'instant'});
    });
    await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.prag .text')).opacity)<0.05);
    await page.keyboard.press('Tab');
    assert(await page.locator('.prag a[href="#inquiry"]').evaluate(el=>el===document.activeElement && getComputedStyle(el.closest('.text')).opacity==='1'));
  }
  await writeFile(folder+'/browser.json',JSON.stringify(result,null,2));
  assert.deepEqual(issues,[]);
  assert.equal(result.accessibility.length,0,'Review reports/browser.json');
  console.log('Navigation, filters, gallery, prefill, consent and local submission OK.');
});
