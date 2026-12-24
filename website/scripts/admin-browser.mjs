import { strict as assert } from 'node:assert';
import { mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { testApp, origin } from './test-app.mjs';

await mkdir('reports/admin',{recursive:true});
await testApp(async ({launch,release})=>{
  assert(release.mode==='local' && release.local,'Run against a local build');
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
  const capture = async (label,scan=true,pageToCapture=page) => {
    const page = pageToCapture;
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
  const checkAccess = async (mode,target=page) => {
    const page = target;
    const form = page.locator('form[data-form="'+mode+'"]');
    await form.waitFor();
    assert.equal(await page.getAttribute('html','lang'),'ro');
    assert.equal(await form.locator('.primary').textContent(),{register:'Trimite cererea',login:'Autentifică-te'}[mode]);
    assert.equal(await form.locator('[name=email]').getAttribute('type'),mode==='login'?'text':'email');
    assert.equal(await page.locator('form[data-form="setup"], [name="setupToken"], a[href$="#configurare"]').count(),0);
    const fields = mode==='login' ? [['email','username'],['password','current-password']] :
      [['name','name'],['email','username'],['password','new-password']];
    assert.deepEqual(await form.locator('input').evaluateAll(inputs=>inputs.map(i=>[i.name,i.autocomplete,i.required])),
      fields.map(([name,autocomplete])=>[name,autocomplete,true]));
    assert.equal(await page.locator('img[src*="orionstar"], [data-action="prev"], [data-action="next"]').count(),0);
    for (const toggle of await form.locator('.reveal').all()) {
      const input = page.locator('#'+await toggle.getAttribute('aria-controls'));
      assert.equal(await input.getAttribute('type'),'password');
      assert.match(await toggle.getAttribute('aria-label'),/^Afișează /);
      await toggle.click();
      assert.match(await toggle.getAttribute('aria-label'),/^Ascunde /);
      assert.equal(await input.getAttribute('type'),'text');
      await toggle.click();
      assert.equal(await input.getAttribute('type'),'password');
    }
    const help = page.locator('[data-action="access-help"]');
    await help.press('Enter');
    assert(await page.isVisible('dialog[open]'));
    assert.equal(await page.getAttribute('dialog [data-action="close"]','aria-label'),'Închide');
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog',{state:'hidden'});
    assert(await help.evaluate(el=>el===document.activeElement));
    await page.mouse.click(1,1);
  };
  // Open each URL from a fresh document so a prior login form cannot mask a hash change.
  const entryHashes = ['#configurare','#inregistrare','#autentificare',''];
  const checkEmptyLogin = async label=>{
    for (const hash of entryHashes) {
      await page.goto('about:blank');
      await page.goto(origin+'/admin/'+hash);
      await checkAccess('login');
      assert.equal(await page.locator('a[href$="#inregistrare"]').count(),0);
      assert.doesNotMatch(await page.textContent('main'),/primul cont|cod de configurare/i);
    }
    await capture(label);
    await page.setViewportSize({width:390,height:844});
    await checkAccess('login');
    await capture(label+'-mobile');
    await page.setViewportSize({width:1440,height:940});
  };
  await page.route('**/admin/api/state?*',route=>route.fulfill({
    json:{setup:true,setupRequiresToken:true,environment:'hosted'}
  }),{times:entryHashes.length});
  const emblem = page.waitForResponse(response=>response.url().split('#')[0]===origin+'/favicon.svg');
  await checkEmptyLogin('login-hosted');
  assert((await emblem).ok());
  assert(await page.locator('.brand img').evaluate(image=>image.complete && image.naturalWidth>0));
  await page.setViewportSize({width:1366,height:768});
  await capture('login-laptop',false);
  await page.setViewportSize({width:1440,height:940});
  await checkEmptyLogin('login-empty');
  // Seed the isolated local database and retain its session cookie for admin tests.
  assert.equal(await page.evaluate(async ({origin,password})=>{
    if (location.origin!==origin || location.hostname!=='127.0.0.1') throw Error('Expected local test server');
    const response=await fetch('/admin/api/setup',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name:'Ana Șerban',email:'admin@example.test',password})});
    return response.status;
  },{origin,password:secret}),200);
  await page.reload();
  await page.waitForSelector('.stats');
  assert.equal(await page.getAttribute('html','lang'),'ro');
  assert.deepEqual((await page.locator('nav a').allTextContents()).map(s=>s.trim()),
    ['Prezentare generală','Statistici','Utilizatori','Roluri','Istoricul versiunilor']);
  assert.equal(await page.textContent('.profile small'),'Administrator');
  await click('profile');
  assert.equal(await page.textContent('#modal-heading'),'Contul meu');
  await click('show');
  assert.equal(await page.getAttribute('dialog .reveal','aria-label'),'Ascunde parola');
  await click('close');
  await capture('overview');
  // Only fictional recipients on this isolated server. No outbound delivery.
  const firstRecipient = 'inbox@example.test';
  const nextRecipient = 'notifications.for.all.four.contact.forms@example.test';
  const setRecipient = async (before,after)=>{
    await click('notifications');
    assert.equal(await page.inputValue('[name=recipient]'),before);
    if (!before) {
      await fill('recipient','incomplete-address');
      assert(await page.locator('[name=recipient]').evaluate(input=>!input.checkValidity()));
      assert.equal(await page.locator('[name=recipient]').evaluate(input=>input.validationMessage),
        'Introdu o adresă de e-mail validă.');
      assert(await page.isVisible('form[data-form=notifications] .hint'));
    }
    await fill('recipient',after);
    if (after===firstRecipient) await capture('notifications-settings');
    await submit();
    await page.waitForSelector('dialog',{state:'hidden'});
    assert.equal(await page.textContent('.notifications .flag'),after?'Trimitere suspendată':'Dezactivat');
    if (after) assert.equal(await page.textContent('.notifications bdi'),after);
    else assert.equal(await page.locator('.notifications bdi').count(),0);
  };
  assert.equal(await page.textContent('.notifications .flag'),'Dezactivat');
  await setRecipient('',firstRecipient);
  await setRecipient(firstRecipient,nextRecipient);
  await page.reload();
  assert.equal(await page.textContent('.notifications bdi'),nextRecipient);
  await page.setViewportSize({width:320,height:844});
  await capture('notifications-mobile');
  await setRecipient(nextRecipient,'');
  await page.setViewportSize({width:1440,height:940});
  await page.click('[href="#history"]');
  await click('filter/notifications');
  await page.waitForSelector('[aria-pressed=true][data-action="filter/notifications"]');
  await page.locator('.event').nth(1).click();
  await page.click('dialog [data-action^="confirm/"]');
  assert.equal(await page.textContent('dialog .diff ins'),nextRecipient);
  await submit();
  await page.waitForSelector('dialog',{state:'hidden'});
  await page.click('[href="#overview"]');
  assert.equal(await page.textContent('.notifications bdi'),nextRecipient);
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
  assert.equal(csv.split('\r\n')[0],'\ufeffData (UTC);Vizualizări;Solicitări');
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
  await page.fill('.revisions input','șerban');
  assert.equal(await page.locator('.event:visible').count(),1);
  await page.fill('.revisions input','');
  await page.locator('.event').last().click();
  await page.click('dialog [data-action^="confirm/"]');
  assert.equal(await page.textContent('dialog .diff ins'),'Dezactivat');
  await submit();
  await page.waitForSelector('dialog',{state:'hidden'});
  await page.click('[href="#analytics"]');
  await page.waitForSelector('.tracking');
  assert.equal(await page.textContent('.tracking .flag'),'Dezactivat');
  await page.click('[href="#roles"]');
  await click('role');
  assert.equal(await page.textContent('dialog legend'),'Permisiuni');
  await fill('name','Responsabil de conținut');
  await page.check('[value="site"]');
  await page.check('[value="settings"]');
  assert(await page.locator('[value="analytics"]').isChecked());
  await page.click('[value="analytics"]');
  assert(!await page.locator('[value="settings"]').isChecked());
  await submit();
  await page.waitForSelector('dialog',{state:'hidden'});
  await capture('roles');
  for (const section of ['roles','history']) {
    await page.click('[href="#'+section+'"]');
    await page.waitForSelector('nav [aria-current][href="#'+section+'"]');
    await page.setViewportSize({width:320,height:844});
    if (section==='history') {
      assert(await page.locator('.revisions').evaluate(field=>
        field.getBoundingClientRect().right<=field.closest('.panel').getBoundingClientRect().right));
    }
    await capture(section+'-320',false);
    await page.setViewportSize({width:1440,height:940});
  }
  await page.click('[href="#users"]');
  await click('user');
  await fill('name','Radu Ionescu');
  await fill('email','editor@example.test');
  await fill('password',secret);
  await page.selectOption('select',{label:'Responsabil de conținut'});
  await submit();
  await page.waitForSelector('.person:nth-of-type(3)');
  await capture('users');
  // Keep the applicant completely separate from the administrator's session.
  const other = await browser.newContext({viewport:{width:1366,height:800},reducedMotion:'reduce'});
  const applicant = await other.newPage();
  applicant.setDefaultTimeout(7500);
  applicant.on('pageerror',err=>problems.push(err.message));
  await applicant.goto(origin+'/admin/#configurare');
  await checkAccess('login',applicant);
  await applicant.click('a[href="#inregistrare"]');
  await checkAccess('register',applicant);
  await capture('register',true,applicant);
  await applicant.setViewportSize({width:390,height:844});
  await capture('register-mobile',true,applicant);
  await applicant.click('a[href="#autentificare"]');
  await applicant.waitForSelector('form[data-form=login]');
  const signupSecret = randomUUID();
  for (const decision of ['reject','approve']) {
    await applicant.click('a[href="#inregistrare"]');
    await applicant.waitForSelector('form[data-form=register]');
    if (decision==='reject') {
      await applicant.click('form .primary');
      assert.equal(await applicant.locator('.entry [aria-invalid=true]').count(),3);
      assert.equal(await applicant.textContent('#access-name-error'),'Introdu numele complet.');
      assert(await applicant.locator('[name=name]').evaluate(el=>el===document.activeElement));
    }
    await applicant.fill('[name=name]','Alex Test');
    await applicant.fill('[name=email]','applicant@example.test');
    if (decision==='reject') {
      await applicant.fill('[name=password]',' '.repeat(12));
      await applicant.click('form .primary');
      assert(await applicant.isVisible('#access-password-error'));
      assert.match(await applicant.textContent('#access-password-error'),/cel puțin 12 caractere/);
    }
    await applicant.fill('[name=password]',signupSecret);
    assert(await applicant.isVisible('#length-hint.met'));
    await applicant.click('form .primary');
    await applicant.waitForSelector('.receipt-number');
    const reference = await applicant.textContent('.receipt-number strong');
    assert.match(reference,/^\d{10}$/);
    if (decision==='approve') await capture('register-sent',true,applicant);
    await applicant.click('a[href="#autentificare"]');
    await applicant.waitForSelector('form[data-form=login]');
    await page.reload();
    await page.waitForSelector('.registrations .registration');
    if (decision==='approve') await capture('register-pending');
    await page.click('[data-action^="review/"]');
    assert((await page.textContent('dialog .applicant')).includes(reference));
    assert.equal(await page.locator('dialog option[value="1"]').count(),0);
    assert.equal(await page.inputValue('dialog select'),'');
    if (decision==='reject') {
      await page.click('dialog [data-action^="reject/"]');
      await page.waitForSelector('dialog [data-form="reject"]');
    } else {
      await page.selectOption('dialog select',{label:'Observator'});
      await capture('register-approval');
    }
    await submit();
    await page.waitForSelector('dialog',{state:'hidden'});
    assert.equal(await page.locator('.registrations').count(),0);
    assert.equal(await page.locator('.person').count(),decision==='approve'?3:2);
  }
  await applicant.fill('[name=email]','applicant@example.test');
  await applicant.fill('[name=password]',signupSecret);
  await applicant.click('form .primary');
  await applicant.waitForSelector('.stats');
  assert.equal(await applicant.locator('nav a').count(),1);
  assert.equal(await applicant.textContent('.profile small'),'Observator');
  assert.equal(await applicant.locator('[data-action=site]').count(),0);
  assert.equal(await applicant.locator('.notifications, [data-action=notifications]').count(),0);
  assert(!(await applicant.textContent('body')).includes(nextRecipient));
  await other.close();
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
  await checkAccess('login');
  await capture('login-320');
  await page.setViewportSize({width:390,height:844});
  await capture('login-mobile');
  await page.setViewportSize({width:1366,height:800});
  await capture('login');
  await page.setViewportSize({width:2511,height:1252});
  await capture('login-wide',false);
  await page.setViewportSize({width:1366,height:800});
  await click('access-tip');
  assert.match(await page.textContent('dialog'),/Cere unui alt administrator/);
  await click('close');
  // The rejected sign-in receives a 422 from the isolated server.
  const rejected = await context.newPage();
  await rejected.goto(origin+'/admin/');
  await rejected.fill('[name=email]','unknown@example.test');
  await rejected.fill('[name=password]',randomUUID());
  await rejected.click('form .primary');
  await rejected.waitForSelector('form .error:not(:empty)');
  assert.equal(await rejected.textContent('form .error'),'Datele de autentificare sunt incorecte.');
  await rejected.close();
  await fill('email','editor@example.test');
  await fill('password',secret);
  await submit();
  await page.waitForSelector('.stats');
  assert.equal(await page.locator('nav a').count(),1);
  assert(await page.isVisible('[data-action="site"]'));
  assert.equal(await page.locator('.notifications, [data-action=notifications]').count(),0);
  assert(!(await page.textContent('body')).includes(nextRecipient));
  assert.deepEqual(problems,[]);
  console.log('Admin login, notifications, site edit, restore, roles, users, statistics, CSV, GA4 settings, mobile, access and accessibility checks passed.');
});
