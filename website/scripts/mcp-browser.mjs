import {strict as assert} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import {testApp,origin} from './test-app.mjs';

// All admin requests, the client callback and the clipboard are local test doubles.
await testApp(async ({launch,release})=>{
  assert.equal(release.mode,'local');
  const browser=await launch();
  const context=await browser.newContext({viewport:{width:1440,height:940},reducedMotion:'reduce'});
  const page=await context.newPage();
  page.setDefaultTimeout(7500);
  const issues=[],calls=[];
  page.on('pageerror',err=>issues.push(err.message));
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText(text){window.copied=text;}}}));
  const stamp=Date.UTC(2026,1,16,12,30,10), expires=stamp+3600000;
  const account={id:7,name:'Ana Șerban',roleName:'Editor',role:2,permissions:['history','site']};
  const request=randomBytes(32).toString('base64url');
  const redirect=origin+'/callback';
  const consent={redirect,write:true};
  const proposal={id:12,version:25,before:'Descoperă modelele noastre.',after:'Alege un robot pentru hotel, clinică sau depozit.',stamp,expires};
  const mcp={
    url:origin+'/mcp',
    connections:[{...consent,id:1,stamp,expires}],
    proposals:[proposal,{...proposal,id:13,version:24,after:'<img src=x> '+ 'a'.repeat(240)}]
  };
  const revision={id:25,kind:'site',channel:'mcp',actor:account.name,actorId:account.id,stamp,
    before:{intro:proposal.before},after:{intro:proposal.after}};
  const data={me:account,environment:'hosted',version:25,mcp,history:[revision],site:{id:25,pages:12,products:2,total:0,stamp,models:[]}};
  let loggedIn=false,expired=false,stale=true,changedTarget=false;
  await page.route(origin+'/callback**',route=>route.fulfill({contentType:'text/plain',body:'Test callback'}));
  await page.route(origin+'/admin/api/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname.split('/').pop();
    if(path==='state')return route.fulfill({json:loggedIn?data:{me:null,environment:'hosted'}});
    assert.equal(req.method(),'POST');
    if(path==='login')loggedIn=true;
    else {
      const body=req.postDataJSON();
      calls.push({path,body});
      if(path==='mcp-consent')return expired?route.fulfill({status:410,json:{error:'Expirat'}}):route.fulfill({json:consent});
      if(path==='mcp-authorize')return route.fulfill({json:{location:changedTarget?origin+'/wrong':redirect+(body.approve?'?code=demo':'?error=access_denied')}});
      if(path==='mcp-review'){
        if(stale)return route.fulfill({status:409,json:{error:'Versiune veche'}});
        mcp.proposals=mcp.proposals.filter(p=>p.id!==body.id);
      } else if(path==='mcp-revoke')mcp.connections=[];
      else issues.push('Unexpected request');
    }
    return route.fulfill({json:{ok:true}});
  });
  const click=name=>page.click('[data-action="'+name+'"]');
  const wait=name=>page.waitForSelector('[data-action="'+name+'"]');
  await mkdir('reports/admin',{recursive:true});
  const capture=async (name,audit=false)=>{
    await page.evaluate(()=>document.fonts.ready);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      [...document.querySelectorAll('dialog[open],.mcp-consent,.mcp .panel')].every(el=>el.scrollWidth<=el.clientWidth)),name+' overflows');
    await page.screenshot({path:'reports/admin/mcp-'+name+'.png',fullPage:true});
    if(audit){
      const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      for(const v of result.violations)issues.push([name,v.id,v.nodes[0].target,v.nodes[0].failureSummary]);
    }
  };
  const authorize=origin+'/admin/?mcp='+request+'&redirect='+encodeURIComponent(origin+'/wrong');
  await page.goto(authorize);
  await page.fill('#access-email','demo');
  await page.fill('#access-password',randomBytes(16).toString('hex'));
  assert.equal(calls.length,0);
  await page.click('[data-form=login] .primary');
  await wait('mcp-allow');
  assert.deepEqual(calls,[{path:'mcp-consent',body:{request}}]);
  assert.equal(new URL(page.url()).search,'');
  assert.equal(await page.textContent('.mcp-consent code'),redirect);
  assert.match(await page.innerText('.mcp-account'),/Ana Șerban · ID 7/);
  assert.match(await page.innerText('.mcp-consent'),/aprobarea ta separată/);
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:width===1440?940:844});
    await capture('consent-'+width,width===1440);
  }
  assert.equal(calls.length,1);
  await click('mcp-deny');
  await page.waitForURL(redirect+'?error=access_denied');
  assert.deepEqual(calls.at(-1),{path:'mcp-authorize',body:{request,approve:false}});
  consent.write=false;
  await page.goto(authorize);
  await wait('mcp-allow');
  assert.doesNotMatch(await page.innerText('.mcp-consent'),/propuneri/);
  await click('mcp-allow');
  await page.waitForURL(redirect+'?code=demo');
  assert.deepEqual(calls.at(-1),{path:'mcp-authorize',body:{request,approve:true}});
  consent.browse=true;
  for(const [write,content] of [[false,false],[true,false],[false,true],[true,true]]){
    Object.assign(consent,{write,content});
    await page.goto(authorize);
    await wait('mcp-allow');
    const scopes=await page.innerText('.mcp-consent ul');
    assert.match(scopes,/citi toate paginile publice și catalogul/);
    assert.equal(scopes.includes('introducerea de pe pagina principală'),write);
    assert.equal(scopes.includes('textele editabile de pe toate paginile publice și din catalog'),content);
    assert.equal(scopes.includes('aprobarea ta separată'),write || content);
    assert.equal(calls.at(-1).path,'mcp-consent');
  }
  await capture('content-consent-320',true);
  const failed=()=>page.waitForSelector('.mcp-consent [role=alert]');
  for(const url of [origin+'/admin/?mcp=bad',authorize+'&mcp='+request]){
    const before=calls.length;
    await page.goto(url);
    await failed();
    assert.equal(calls.length,before);
  }
  expired=true;
  await page.goto(authorize);
  await failed();
  expired=false;
  changedTarget=true;
  await page.goto(authorize);
  await click('mcp-allow');
  await failed();
  assert.equal(new URL(page.url()).pathname,'/admin/');
  await page.goto(origin+'/admin/#history');
  await wait('diff/25');
  assert.match(await page.innerText('.event'),/Ana Șerban · MCP · ID 7/);
  await click('diff/25');
  assert.match(await page.innerText('dialog'),/MCP · ID 7/);
  assert.equal(await page.textContent('dialog ins'),proposal.after);
  await click('close');
  await click('menu');
  await page.click('nav a[href="#mcp"]');
  await click('mcp-copy');
  assert.equal(await page.evaluate(()=>window.copied),mcp.url);
  await page.reload();
  await wait('mcp-proposal/0');
  const before=calls.length;
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:width===1440?940:844});
    await capture('panel-'+width,width===1440);
    await click('mcp-proposal/0');
    assert.equal(await page.textContent('dialog del'),proposal.before);
    assert.equal(await page.textContent('dialog ins'),proposal.after);
    await capture('proposal-'+width,width===390);
    await click('close');
  }
  assert.equal(calls.length,before);
  await click('mcp-proposal/1');
  assert.equal(await page.locator('dialog img,.mcp img').count(),0);
  assert.match(await page.textContent('dialog ins'),/^<img src=x>/);
  assert.match(await page.textContent('dialog .hint'),/Pagina s-a schimbat/);
  assert.equal(await page.locator('dialog [data-action=mcp-confirm]').count(),0);
  await click('mcp-reject');
  await page.waitForSelector('dialog .error:not(:empty)');
  await click('close');
  stale=false;
  await click('refresh');
  await click('mcp-proposal/1');
  await click('mcp-reject');
  await page.waitForSelector('dialog[open]',{state:'detached'});
  assert.deepEqual(calls.at(-1),{path:'mcp-review',body:{id:13,approve:false,version:25}});
  await click('mcp-proposal/0');
  await click('mcp-confirm');
  await page.waitForSelector('dialog[open]',{state:'detached'});
  assert.deepEqual(calls.at(-1),{path:'mcp-review',body:{id:12,approve:true,version:25}});
  assert.equal(await page.locator('.mcp .event').count(),0);
  await click('mcp-connection/0');
  await click('mcp-confirm');
  await page.waitForSelector('dialog[open]',{state:'detached'});
  assert.deepEqual(calls.at(-1),{path:'mcp-revoke',body:{id:1}});
  assert.equal(await page.locator('.mcp-connection').count(),0);

  const edits=[
    {id:'catalog.lucki.description',group:'Catalog · LuckiBot',label:'Descriere scurtă',path:'/ro/roboti/luckibot/',
      before:'Un robot pentru restaurante.',after:'Robot de livrare pentru restaurante și hoteluri.',
      paths:['/ro/roboti/luckibot/','/ro/compara/','/ro/roboti/']},
    {id:'home.title',group:'Pagina principală',label:'Titlu',path:'/ro/',before:'Roboți pentru afacerea ta',
      after:'Automatizează transportul intern',paths:['/ro/']}
  ];
  mcp.proposals=[
    {id:14,version:28,stamp,expires,edits,verification:true},
    {id:15,version:26,stamp,expires,edits:[{...edits[0],label:'<img src=x>',after:'<a href="/">Test</a>',path:'/ro/'+ 'a'.repeat(250)}]}
  ];
  mcp.connections=[{...consent,id:2,stamp,expires},{...consent,id:3,write:false,content:false,stamp,expires}];
  account.permissions.push('restore','content');
  const current='opaque-current',target='opaque-target';
  Object.assign(data.site,{id:28,contentVersion:current,intro:proposal.after});
  data.version=30;
  data.history=[{...revision,id:27,latest:28,before:{intro:proposal.after,contentVersion:'opaque-before'},
    after:{intro:proposal.after,contentVersion:target},edits,changes:['/ro/','/ro/hoteluri/']},revision];
  const search=async(query,count)=>{
    await page.fill('.revisions input',query);
    assert.equal(await page.locator('.event:visible').count(),count,query);
  };
  await page.reload();
  await wait('mcp-proposal/0');
  assert.match(await page.locator('.mcp-connection').first().innerText(),/textele editabile/);
  assert.doesNotMatch(await page.locator('.mcp-connection').last().innerText(),/propuneri/);
  await search('home.title',1);
  await search('Descriere scurta',1);
  await search('/ro/compara/',2);
  await search('transportul intern',1);
  await search('inexistent',0);
  await search('',2);
  await click('mcp-proposal/1');
  assert.equal(await page.locator('dialog img, dialog a, dialog [data-action=mcp-confirm]').count(),0);
  assert.match(await page.textContent('dialog .hint'),/Pagina s-a schimbat/);
  await capture('stale-content-320');
  await click('close');
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:width===1440?940:844});
    await click('mcp-proposal/0');
    assert.match(await page.innerText('dialog'),/2 câmpuri · 4 pagini/);
    assert.deepEqual(await page.locator('dialog del').allTextContents(),edits.map(item=>item.before));
    assert.deepEqual(await page.locator('dialog ins').allTextContents(),edits.map(item=>item.after));
    await page.click('dialog summary');
    assert.deepEqual(await page.locator('dialog .content-edit code:visible').allTextContents(),edits.flatMap(item=>item.paths));
    await capture('content-proposal-'+width,width===1440);
    await click('close');
  }
  await click('mcp-proposal/0');
  assert(await page.locator('dialog [data-action=mcp-confirm]').isDisabled());
  await page.locator('#verify-content').check();
  await click('mcp-confirm');
  await page.waitForSelector('dialog[open]',{state:'detached'});
  assert.deepEqual(calls.at(-1),{path:'mcp-review',body:{id:14,approve:true,version:30,verified:true}});
  await page.goto(origin+'/admin/#history');
  await wait('diff/27');
  for(const [query,count] of [['ana serban',2],['MCP · ID 7',2],['luckibot',1],['home.title',1],['descriere scurta',1],
    ['afacerea ta',1],['transportul intern',1],['/ro/compara/',1],['/ro/hoteluri/',1],[target,0],['',2]])await search(query,count);
  assert.match(await page.locator('[data-action="diff/27"]').innerText(),/Conținut actualizat/);
  await click('diff/27');
  assert.doesNotMatch(await page.textContent('dialog'),/opaque-/);
  assert.deepEqual(await page.locator('dialog ins').allTextContents(),edits.map(item=>item.after));
  await capture('content-history-320',true);
  await click('confirm/27');
  assert.match(await page.innerText('dialog'),/Versiunea actuală · #28/);
  assert.match(await page.innerText('dialog'),/Versiunea de restaurat · #27/);
  assert.doesNotMatch(await page.textContent('dialog'),/opaque-/);
  await click('close');
  data.site.contentVersion=target;
  await page.reload();
  await click('diff/27');
  assert.equal(await page.locator('dialog [data-action="confirm/27"]').count(),0);
  await click('close');
  data.site.contentVersion=current;
  account.permissions.pop();
  await page.reload();
  await click('diff/27');
  assert.equal(await page.locator('dialog [data-action="confirm/27"]').count(),0);
  await click('close');
  account.permissions.splice(account.permissions.indexOf('restore'),1,'content');
  await page.reload();
  await click('diff/27');
  assert.equal(await page.locator('dialog [data-action="confirm/27"]').count(),0);
  await click('close');
  data.permissions={site:'Editare introducere',content:'Editare pagini și catalog prin MCP'};
  data.roles=[{id:4,name:'Redactor',permissions:['site','content']}];
  account.permissions.push('roles');
  await page.goto(origin+'/admin/#roles');
  await click('role');
  const siteRight=page.locator('dialog [value="site"]'),contentRight=page.locator('dialog [value="content"]');
  assert(await contentRight.isDisabled());
  await click('close');
  await click('role/4');
  assert(await contentRight.isChecked());
  assert(await page.locator('dialog .primary').isDisabled());
  await contentRight.uncheck();
  assert(await page.locator('dialog .primary').isEnabled());
  await click('close');
  account.role=1;
  await page.reload();
  await click('role');
  await contentRight.check();
  assert(await siteRight.isChecked());
  await siteRight.uncheck();
  assert(!await contentRight.isChecked());
  await click('close');
  delete data.mcp;
  await page.goto(origin+'/admin/#mcp');
  await page.waitForSelector('.stats');
  assert.equal(await page.locator('nav [href="#mcp"]').count(),0);
  assert.deepEqual(issues,[]);
  console.log('MCP login, permission scopes, callback, proposal review, page and catalog changes, search, restore, mobile layout and accessibility passed.');
});
