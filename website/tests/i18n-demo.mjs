import { strict as assert } from 'node:assert';
import { origin, testApp } from '../scripts/test-app.mjs';

// Run only after building the explicit local translation examples.
const fixtures = {
  hu: {
    robots:'/hu/robotok/', category:'/hu/robotok/szallitas/', product:'/hu/robotok/talcas-robot/',
    application:'/hu/alkalmazasok/szallodak/', contact:'/hu/kapcsolat/', productName:'LuckiBot',
    quote:'Ajánlatkérés', send:'Űrlap kipróbálása', question:/^Mennyi/, result:'A próba véget ért',
    filterQuery:'lucki', privacy:'/hu/adatvedelem/',
  },
  en:{
    robots:'/en/robots/', category:'/en/robots/delivery/', product:'/en/robots/tray-robot/',
    application:'/en/applications/hotels/', contact:'/en/contact/', productName:'LuckiBot',
    quote:'Get a quote', send:'Test the form', question:/^What is/, result:'Test complete',
    filterQuery:'lucki', privacy:'/en/privacy/',
  },
};

await testApp(async ({launch, release}) => {
  assert.equal(release.mode, 'local');
  assert(Object.hasOwn(release.hashes, '/hu/index.html'), 'Build with I18N_EXAMPLES=1 first');
  const sample = release.local.products.find(product => product.slug === 'luckibot');
  const browser = await launch();
  for (const [locale, f] of Object.entries(fixtures)) {
    const page = await browser.newPage({viewport:{width:locale==='hu'?390:1440,height:840}, reducedMotion:'reduce'});
    const problems=[];
    page.on('pageerror', error => problems.push(error.message));

    async function open(path) {
      assert.equal((await page.goto(origin+path)).status(), 200);
      assert.equal(await page.locator('html').getAttribute('lang'), locale);
      assert.equal(await page.locator('h1').count(), 1);
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), origin+path.split('?')[0]);
      assert.equal(await page.locator('link[hreflang="x-default"]').count(), 1);
    }

    await open('/'+locale+'/');
    assert(await page.locator('.languages a[hreflang="ro"]').isVisible());
    assert.equal(await page.locator('header .logo').getAttribute('href'), '/'+locale+'/');
    assert.equal(await page.locator('header .quote').textContent(), f.quote);
    assert.equal(await page.locator('header nav a[href="'+f.robots+'"]').count(), 1);

    await open(f.robots);
    if (sample) {
      await page.fill('#f-q', f.filterQuery);
      assert(await page.locator('#results .card:visible').count() > 0);
      await open(f.category);
      if (locale==='hu') await page.click('#filter-toggle');
      await page.selectOption('#f-subcategorie', 'tavi');
      assert.equal(await page.locator('#results .card:visible').count(), 1);
      assert.match(await page.locator('#results .card:visible .identity').textContent(), new RegExp(f.productName));
      await open(f.product);
      const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
      assert.equal(schema.name, f.productName);
      await page.locator('main a[href*="tip=oferta"]').first().click();
    } else {
      assert.equal(await page.locator('a[href="'+f.product+'"]').count(), 0);
      assert.equal((await page.goto(origin+f.product)).status(), 404);
      await open(f.category);
      assert.equal(await page.locator('a[href="'+f.product+'"]').count(), 0);
      await page.locator('header .quote').click();
      assert.equal(await page.locator('#inquiry-product option[value="luckibot"]').count(), 0);
    }
    assert.equal(new URL(page.url()).pathname, f.contact);
    const romanian = new URL(await page.locator('.languages a[hreflang="ro"]').getAttribute('href'), origin);
    assert.equal(romanian.searchParams.get('produs'), sample?.slug ?? null);
    assert.equal(await page.inputValue('#inquiry-product'), sample?.slug ?? '');
    await page.waitForSelector('#inquiry button[type=submit]:enabled');
    assert.equal(await page.locator('#inquiry [type=submit] .text').textContent(), f.send);
    assert.equal(await page.locator('#inquiry a[href="'+f.privacy+'"]').count(), 1);
    const question = await page.locator('#inquiry-question').textContent();
    assert.match(question, f.question);
    const [a,b]=question.match(/\d+/g).map(Number);
    await page.fill('#inquiry-name','Local Test');
    await page.fill('#inquiry-email', locale+'@example.com');
    await page.fill('#inquiry-message','Language preview');
    await page.fill('#inquiry-answer',String(a+b));
    const submitted = page.waitForResponse(response => response.url().endsWith('/api/inquiries'));
    await page.click('#inquiry [type=submit]');
    assert.equal((await submitted).status(), 201);
    await page.waitForSelector('#inquiry-result');
    assert.equal(await page.locator('#inquiry-result h3').textContent(),f.result);

    await open(f.application);
    assert.equal(await page.inputValue('#inquiry-application'), 'hoteluri');
    assert.equal(await page.inputValue('#inquiry input[name=tip]:checked'), 'proiect');
    const unavailable = await page.goto(origin+'/'+locale+'/nonexistent/');
    assert.equal(unavailable.status(),404);
    assert.equal(await page.locator('link[rel=canonical]').count(),0);
    assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
    assert.deepEqual(problems,[]);
    await page.close();
  }
});
console.log('HU and EN templates, filters, product SEO, form submissions and 404 responses verified.');
