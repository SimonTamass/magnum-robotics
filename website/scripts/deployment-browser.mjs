import {strict as assert} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import {testApp, origin} from './test-app.mjs';

// Mock only the history and rollback responses on an isolated local server.
// No real credential, deployment or write to the hosting account is involved.
await testApp(async ({launch,release})=>{
  assert.equal(release.mode,'local');
  const browser=await launch();
  const context=await browser.newContext({viewport:{width:1440,height:940},reducedMotion:'reduce'});
  const page=await context.newPage();
  const issues=[];
  page.on('pageerror',err=>issues.push(err.message));
  page.setDefaultTimeout(7500);
  const stamp=Date.UTC(2026,1,16,12,30,10);
  const previous='bc2fd1e0'.repeat(5), sha='a0481e21'.repeat(5);
  const after={
    action:'deploy',status:'success',sha,previous,repo:'example/preview',run:'12345',attempt:'1',
    github:{login:'test-deployer',id:'133'},authors:[{login:'example-author',id:'94'}],
    summary:'Actualizarea interfeței de administrare și a mesajelor API',
    files:['website/admin/app.js','website/admin/style.css','website/server/admin/accounts.mjs'],
    total:3,backupAt:stamp-8000,source:'github'
  };
  const entry={id:42,actor:'@test-deployer',actorId:null,kind:'deployment',stamp,after,active:true,restoreTarget:previous,backupAvailable:true};
  const rollback={...entry,id:41,actor:'Ana Șerban',actorId:7,stamp:stamp-3600000,active:false,restoreTarget:null,
    after:{...after,action:'rollback',source:'admin',github:null,authors:[],summary:'Revenire la versiunea precedentă'}};
  const failed={...entry,id:40,active:false,backupAvailable:false,restoreTarget:null,stamp:stamp-7200000,
    after:{...after,repo:'example/preview#unsafe',status:'failed',sha:'x',summary:'<svg onload=alert(1)>',files:['<img src=x>', 'a'.repeat(200)],truncated:true}};
  const mcp={...entry,id:39,actor:'Anca Marin',actorId:8,stamp:stamp-9600000,active:false,restoreTarget:null,
    after:{...after,source:'mcp',triggeredBy:'second-deployer',summary:'Actualizare catalog'}};
  const account={name:'Ana Șerban',roleName:'Administrator',role:1,permissions:['history','restore','settings','users','roles']};
  const data={me:account,environment:'hosted',version:42,history:[entry,rollback,failed,mcp]};
  const password=randomUUID();
  const requests=[];
  const filters=[];
  await page.route('**/admin/api/state?*',async route=>{
    filters.push(new URL(route.request().url()).searchParams.get('kind'));
    await route.fulfill({json:data});
  });
  await page.route('**/admin/api/rollback',async route=>{
    requests.push(route.request().postDataJSON());
    if(requests.length===1)return route.fulfill({status:422,json:{error:'Parola actuală este incorectă.'}});
    await route.fulfill({json:{ok:true,revision:previous}});
  });
  const click=name=>page.click('[data-action="'+name+'"]');
  const capture=async (name,audit=false)=>{
    await page.evaluate(()=>document.fonts.ready);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      [...document.querySelectorAll('dialog[open], .release-details')].every(el=>el.scrollWidth<=el.clientWidth)),name+' overflows');
    await page.screenshot({path:'reports/admin/'+name+'.png'});
    if (audit) {
      const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      for (const v of result.violations) issues.push([name,v.id,v.nodes[0].target,v.nodes[0].failureSummary]);
    }
  };
  await mkdir('reports/admin',{recursive:true});
  await page.goto(origin+'/admin/#history');
  await click('filter/deployment');
  await page.waitForSelector('[data-action="filter/deployment"][aria-pressed=true]');
  assert.equal(filters.at(-1),'deployment');
  for(const [query,count] of [['second-deployer',1],['example-author',3],[sha,3],['accounts.mjs',3],['Anca Marin',1],['imposibil',0]]){
    await page.fill('.revisions input',query);
    assert.equal(await page.locator('.event:visible').count(),count);
  }
  await page.fill('.revisions input','');
  await click('diff/40');
  assert.equal(await page.locator('dialog img, dialog a, dialog [data-action^="confirm/"]').count(),0);
  assert.match(await page.innerText('dialog'),/Eșuată/);
  assert.match(await page.innerText('dialog'),/Nu mai este disponibilă/);
  await page.click('dialog summary');
  assert.match(await page.innerText('dialog'),/<img src=x>/);
  await click('close');
  await click('diff/39');
  assert.match(await page.innerText('dialog'),/Anca Marin · ID 8/);
  assert.match(await page.innerText('dialog'),/@second-deployer/);
  await click('close');
  await click('diff/41');
  assert.match(await page.innerText('dialog'),/Ana Șerban · ID 7/);
  assert.equal(await page.locator('dialog [data-action^="confirm/"]').count(),0);
  await click('close');
  data.history=[entry,rollback,mcp];
  await page.reload();
  await click('filter/deployment');
  await page.waitForSelector('[data-action="filter/deployment"][aria-pressed=true]');
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:width===1440?940:844});
    await capture('deployments-'+width,width===1440);
    await click('diff/42');
    assert.match(await page.innerText('dialog'),/Disponibilă/);
    assert.match(await page.innerText('dialog'),/@example-author · ID 94/);
    assert.equal(await page.locator('dialog a').first().getAttribute('href'),'https://github.com/'+after.repo+'/compare/'+previous+'..'+sha);
    if(width===1440)await page.click('dialog summary');
    await capture('deployment-'+width,width===1440);
    await click('confirm/42');
    await capture('rollback-'+width,width===390);
    await page.click('form [data-action="close"]');
  }
  assert.equal(requests.length,0);
  data.me={...account,role:2};
  await page.reload();
  await click('diff/42');
  assert.equal(await page.locator('dialog [data-action^="confirm/"]').count(),0);
  data.me=account;
  await page.reload();
  await click('diff/42');
  await click('confirm/42');
  const field=page.locator('dialog input[name=current]');
  await field.fill('incorrect');
  await page.click('dialog form .primary');
  await page.waitForSelector('dialog form .error:not(:empty)');
  assert.equal(await field.inputValue(),'');
  await field.fill(password);
  await Promise.all([page.waitForEvent('load'),page.click('dialog form .primary')]);
  assert.equal(page.url(),origin+'/admin/#history');
  assert.equal(requests.length,2);
  assert.deepEqual(requests[1],{id:42,current:password,version:data.version});
  assert.deepEqual(issues,[]);
  console.log('Deployment filter, identity, release details, comparison links, mobile layout, accessibility and simulated rollback passed.');
});
