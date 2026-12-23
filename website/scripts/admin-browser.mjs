import { strict as assert } from 'node:assert';
import { mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { testApp, origin } from './test-app.mjs';

await mkdir('reports/admin',{recursive:true});
await testApp(async ({launch,release})=>{
  assert(release.local,'Run against a local build');
  const browser = await launch();
  const context = await browser.newContext({viewport:{width:1440,height:940},reducedMotion:'reduce'});
  const page = await context.newPage();
  const problems = [];
  page.setDefaultTimeout(7500);
  page.on('pageerror',err=>problems.push(err.message));
  page.on('console',msg=>{ if(msg.type()==='error') problems.push(msg.text()); });
  const click = action => page.click('[data-action="'+action+'"]');
  const fill = (name,value) => page.fill('input[name="'+name+'"]',value);
  const submit = () => page.click('form .primary');
  const capture = async (label,scan=true) => {
    await page.evaluate(()=>document.fonts.ready);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),label+' overflows');
    assert(await page.evaluate(()=>[...document.querySelectorAll('.person button,.group button')].every(b=>
      b.scrollWidth<=b.clientWidth && b.clientHeight<2*parseFloat(getComputedStyle(b).lineHeight)+20)),label+' wraps edit buttons');
    await page.screenshot({path:'reports/admin/'+label+'.png',fullPage:true});
    if (scan) {
      const result = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      for (const v of result.violations) problems.push([label,v.id,v.nodes[0].target,v.nodes[0].failureSummary]);
    }
  };
  const secret = randomUUID();
  await page.goto(origin+'/admin/');
  await page.waitForSelector('form[data-form="setup"]');
  await capture('setup');
  await fill('name','Kovács Anna');
  await fill('email','admin@example.test');
  await fill('password',secret);
  await submit();
  await page.waitForSelector('.stats');
  await capture('overview');
  await click('site');
  await page.fill('textarea','O demonstrație locală & test.');
  await submit();
  await page.waitForSelector('dialog',{state:'hidden'});
  const website = await context.newPage();
  await website.goto(origin+'/ro/');
  assert.equal(await website.textContent('.hero .lead'),'O demonstrație locală & test.');
  await page.click('[href="#history"]');
  await click('filter/site');
  await page.waitForSelector('[aria-pressed=true][data-action="filter/site"]');
  await page.locator('.event').last().click();
  await page.click('dialog [data-action^="confirm/"]');
  await capture('restore');
  await submit();
  await page.waitForSelector('dialog',{state:'hidden'});
  await website.reload();
  assert.equal(await website.textContent('.hero .lead'),release.local.intro.text);
  await page.click('[href="#analytics"]');
  await page.waitForSelector('.no-data');
  await capture('analytics-empty');
  // Synthetic counts only, sent to the isolated test server. No external tracker.
  await website.evaluate(async ()=>{
    for (const path of ['/ro/','/ro/','/ro/roboti/']) {
      const response=await fetch('/api/analytics',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({path,consent:true})});
      if (!response.ok) throw Error('Could not record test view');
    }
  });
  await click('refresh');
  await page.waitForSelector('.chart');
  assert.equal(await page.locator('.bar').count(),7);
  assert.equal(await page.textContent('.stats strong'),'3');
  assert.equal(await page.locator('.popular li a').first().getAttribute('href'),'/ro/');
  await capture('analytics');
  await click('bar/0');
  assert.equal(await page.textContent('.readout b'),'0');
  await page.keyboard.press('End');
  assert.equal(await page.textContent('.readout b'),'3');
  await click('metric/inquiries');
  assert(await page.isVisible('.no-data'));
  await click('metric/views');
  await click('period/30');
  await page.waitForSelector('.bar:nth-child(30)');
  await page.click('.daily summary');
  assert.equal(await page.locator('.daily tbody tr').count(),30);
  const csv = decodeURIComponent((await page.locator('.daily a').getAttribute('href')).split(',')[1]);
  assert.equal(csv.split('\r\n').length,31);
  assert(csv.endsWith(';3;0'));
  for (const width of [390,320]) {
    await page.setViewportSize({width,height:844});
    if (width===320) await capture('analytics-daily',true);
    await page.click('.daily summary');
    await capture('analytics-'+width,width===320);
    if(width===390) await page.click('.daily summary');
  }
  await page.setViewportSize({width:1440,height:940});
  await click('ga');
  await fill('measurementId','<script>');
  assert(await page.evaluate(()=>!document.querySelector('[name="measurementId"]').checkValidity()));
  await fill('measurementId','g-example123');
  await capture('analytics-settings');
  await submit();
  await page.waitForSelector('.tracking p b');
  assert.equal(await page.textContent('.tracking p b'),'G-EXAMPLE123');
  assert(!await page.isVisible('.tracking .flag.ok'));
  await page.click('[href="#history"]');
  await click('filter/settings');
  await page.waitForSelector('[aria-pressed=true][data-action="filter/settings"]');
  await page.fill('.revisions input','Kovács');
  assert.equal(await page.locator('.event:visible').count(),1);
  await page.fill('.revisions input','');
  await page.locator('.event').last().click();
  await page.click('dialog [data-action^="confirm/"]');
  assert.equal(await page.textContent('dialog .diff ins'),'Kikapcsolva');
  await submit();
  await page.waitForSelector('dialog',{state:'hidden'});
  await page.click('[href="#analytics"]');
  await page.waitForSelector('.tracking');
  assert.equal(await page.textContent('.tracking .flag'),'Kikapcsolva');
  await page.click('[href="#roles"]');
  await click('role');
  await fill('name','Tartalomfelelős');
  await page.check('[value="site"]');
  await page.check('[value="settings"]');
  assert(await page.locator('[value="analytics"]').isChecked());
  await page.click('[value="analytics"]');
  assert(!await page.locator('[value="settings"]').isChecked());
  await submit();
  await page.waitForSelector('dialog',{state:'hidden'});
  await capture('roles');
  await page.click('[href="#users"]');
  await click('user');
  await fill('name','Teszt Elek');
  await fill('email','editor@example.test');
  await fill('password',secret);
  await page.selectOption('select',{label:'Tartalomfelelős'});
  await submit();
  await page.waitForSelector('.person:nth-of-type(3)');
  await capture('users');
  for(const width of [390,320]) {
    await page.setViewportSize({width,height:844});
    await capture('users-'+width,false);
    await click('menu');
    await page.click('[href="#overview"]');
    await page.waitForSelector('.stats');
    await capture('overview-'+width,false);
    if(width===390) {
      await click('menu');
      await page.click('[href="#users"]');
      await page.waitForSelector('.person');
    }
  }
  await click('menu');
  await click('logout');
  await page.waitForSelector('[data-form="login"]');
  await capture('login-mobile');
  await page.setViewportSize({width:1366,height:800});
  await capture('login');
  await fill('email','editor@example.test');
  await fill('password',secret);
  await submit();
  await page.waitForSelector('.stats');
  assert.equal(await page.locator('nav a').count(),1);
  assert(await page.isVisible('[data-action="site"]'));
  assert.deepEqual(problems,[]);
  console.log('Admin login, site edit, restore, roles, users, statistics, CSV, GA4 settings, mobile, access and accessibility checks passed.');
});
