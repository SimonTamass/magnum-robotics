import {strict as assert} from 'node:assert';
import {mkdir,readFile} from 'node:fs/promises';
import {errorStatuses,accountAliases} from '../server/error-pages.mjs';

// Use the built bytes as the reference. A hosting provider's default error
// page can have the correct status, language and title but the wrong body.
export async function checkErrorPages(browser, origin, folder, admin) {
  const request = path => fetch(origin+path, {redirect:'manual',signal:AbortSignal.timeout(12000)});
  const unknown = '/pagina-lipsa-magnum/test/';
  for (const code of errorStatuses) {
    const file = '/'+code+'.html';
    const expected = await readFile('dist'+file);
    const paths = code===404 ? [file,unknown,'/ro/pagina-lipsa-magnum/','/admin/pagina-lipsa-magnum/'] : [file];
    for (const path of paths) {
      const response = await request(path);
      assert.equal(response.status,code,path);
      assert.match(response.headers.get('content-type')||'',/^text\/html/,path);
      assert.match(response.headers.get('x-robots-tag')||'',/noindex/,path);
      assert(Buffer.from(await response.arrayBuffer()).equals(expected),'Wrong error document at '+path);
    }
  }
  if (admin) {
    for (const [slug,location] of Object.entries(accountAliases)) {
      const response = await request('/'+slug+'?test=1');
      assert.equal(response.status,302,slug);
      assert.equal(new URL(response.headers.get('location'),origin).href,origin+location);
    }
  }
  await mkdir(folder,{recursive:true});
  const page = await browser.newPage({javaScriptEnabled:false});
  try {
    for (const [path,code] of [[unknown,404],['/503.html',503]]) {
      const response = await page.goto(origin+path);
      assert.equal(response.status(),code);
      assert.equal(await page.locator('html').getAttribute('lang'),'ro');
      assert.equal(await page.locator('main h1').count(),1);
      assert.equal(await page.locator('main a[href="/ro/"]').count(),1);
      assert.equal(await page.locator('main a[href="/ro/roboti/"]').count(),1);
      for (const width of [320,390,768,1440]) {
        await page.setViewportSize({width,height:width<500 ? 844 : 940});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' '+width);
        if (width===390 || width===1440) {
          await page.screenshot({path:folder+'/error-'+code+'-'+width+'.png',fullPage:true});
        }
      }
    }
  } finally { await page.close(); }
  console.log('Verified',errorStatuses.length,'HTTP error documents, unknown routes and responsive recovery links.');
}
