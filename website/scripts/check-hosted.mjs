// Read-only by default. --test-form submits one fictional request and may
// email the configured team address when test notifications are enabled.
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {chrome} from './test-app.mjs';
import {errorStatus} from '../server/error-pages.mjs';
import {checkErrorPages} from './check-error-pages.mjs';

const release=JSON.parse(await readFile('dist/.release.json','utf8'));
const origin=process.env.SITE_URL;
assert(release.mode==='preview' && release.local && origin===release.origin && origin.startsWith('https://'));
const [model]=release.local.products;
const health=await (await fetch(origin+'/healthz')).json();
assert(health.ok && health.revision===(await readFile('REVISION','utf8')).trim());
const routes=Object.keys(release.hashes).filter(k=>!errorStatus(k)).map(k=>k.replace(/index\.html$/,''));
for (const path of routes) {
  const response=await fetch(origin+path,{method:'HEAD'});
  assert.equal(response.status,200,path);
  assert.match(response.headers.get('x-robots-tag') || '',/noindex/);
}
console.log('Preview',health.revision,'reachable on HTTPS, pages:',routes.length);
const browser=await chromium.launch({executablePath:chrome,headless:true});
try {
  await mkdir('reports/hosted',{recursive:true});
  await checkErrorPages(browser,origin,'reports/hosted',true);
  const page=await browser.newPage({viewport:{width:1440,height:940}});
  const problems=[];
  page.setDefaultTimeout(12000);
  page.on('pageerror',err=>problems.push(err.message));
  page.on('console',msg=>{if(msg.type()==='error') problems.push(msg.text());});
  page.on('request',req=>{
    const url=new URL(req.url());
    if(url.protocol==='https:' && url.origin!==origin) problems.push('Unexpected request '+url.hostname);
    if(req.url()===origin+'/api/analytics' && req.method()==='POST') problems.push('Measurement without consent');
  });
  const capture=async name=>{
    await page.evaluate(()=>document.fonts.ready);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.screenshot({path:'reports/hosted/'+name+'.png',fullPage:true});
  };
  await page.goto(origin+'/admin/');
  const checkLogin=async ()=>{
    const form=page.locator('form[data-form="login"]');
    await form.waitFor();
    assert.equal(await form.locator('input').count(),2);
    assert(await form.locator('input[name="email"][type="text"][autocomplete="username"]').isVisible());
    assert(await form.locator('input[name="password"][type="password"][autocomplete="current-password"]').isVisible());
    assert(await form.locator('button[type="submit"]').isVisible());
    assert.equal(await page.locator('form[data-form="setup"], [name="setupToken"], a[href$="#configurare"]').count(),0);
  };
  await checkLogin();
  await capture('admin');
  await page.setViewportSize({width:390,height:844});
  await checkLogin();
  await capture('admin-mobile');
  await page.goto(origin+'/ro/');
  await page.waitForSelector('[data-cookie]');
  await page.screenshot({path:'reports/hosted/preferences.png'});
  await page.locator('[data-cookie] [data-cookie-close]').nth(1).click();
  if (model) {
    assert.match(model.slug,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    await page.waitForSelector('.scene:not([data-arriving])');
    await page.click('#search-button');
    await page.fill('#header-search input',model.name.slice(0,160));
    await page.waitForSelector('#suggestions [data-index][href="/ro/roboti/'+model.slug+'/"]');
    await page.keyboard.press('Escape');
  } else {
    assert.equal(await page.locator('#search-button, .scene [data-model]').count(),0);
  }
  await page.screenshot({path:'reports/hosted/home-mobile.png',animations:'disabled'});
  const challenge=page.waitForResponse(r=>r.url()===origin+'/api/challenge');
  await page.goto(origin+'/ro/contact/?tip=oferta'+(model ? '&produs='+model.slug : ''));
  const challengeData=await (await challenge).json();
  assert.equal(challengeData.mode,'preview');
  const notification=challengeData.notification===true;
  await page.waitForSelector('#inquiry [type=submit]:enabled');
  if (notification) assert.doesNotMatch(await page.innerText('main'), /mesajul nu ajunge la echipa MAGNUM/i);
  assert.match(await page.innerText('#inquiry-mode'),notification ? /trimite un e-mail echipei MAGNUM/ : /nu trimite e-mailuri/);
  assert.equal(await page.innerText('#inquiry [type=submit] .text'),notification ? 'Trimite mesajul de test' : 'Testează formularul');
  assert.equal(await page.inputValue('#inquiry-product'),model?.slug ?? '');
  assert.equal(await page.locator('#inquiry-product option').count(),release.local.products.length+1);
  if (process.argv.includes('--test-form')) {
    await page.fill('#inquiry-name','Test MAGNUM');
    await page.fill('#inquiry-email','test@example.org');
    await page.fill('#inquiry-message','Verificare formular de test');
    const [a,b]=(await page.innerText('#inquiry-question')).match(/\d+/g).map(Number);
    await page.fill('#inquiry-answer',String(a+b));
    const sent=page.waitForResponse(r=>r.url()===origin+'/api/inquiries');
    await page.click('#inquiry [type=submit]');
    const response=await sent;
    assert.equal(response.status(),200);
    assert.deepEqual(await response.json(),{ok:true,mode:'preview',...(notification ? {notification:true} : {})});
    await page.waitForSelector('#inquiry-result');
    assert.match(await page.innerText('#inquiry-result p'),notification ? /Serviciul de e-mail a preluat/ : /nu s-a trimis niciun e-mail/);
    await capture('form-test');
  }
  assert.deepEqual(problems,[]);
  console.log('Admin, responsive layout, consent refusal, search, offer and preview challenge passed.');
} finally {
  await browser.close();
}
