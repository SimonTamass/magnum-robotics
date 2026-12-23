import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { checkCatalog, checkFiles, webpDimensions } from '../scripts/check-data.mjs';
import { publishedProducts, products, extraFields, publicIdentifiers, requestPath, searchText,
  applications, categories, categoryOf, services } from '../src/data/site.ts';
import { categoryImage, productImage, imageUrl, sceneOf } from '../src/data/media.ts';
import catalog from '../src/data/catalog.json' with { type: 'json' };
import media from '../src/data/media.json' with { type: 'json' };

// Isolated fixture. Real catalog edits, including a completely empty catalog, do not invalidate these tests.
function fixture() {
  const photo = { w: 800, h: 600, widths: [320, 800], concept: false, alt: 'Fotografie pentru test.' };
  const registry = Object.fromEntries(['hero', 'hero-mobil', 'first', 'second', 'third', 'fourth'].map(id => [id, { ...photo }]));
  const product = {
    slug: 'model', name: 'Model', category: 'grup', type: 'Senzor', image: 'first',
    summary: 'Rezumat', published: true, featured: false
  };
  const data = {
    demo: false, products: [product], services: [],
    categories: [{
      slug: 'grup', name: 'Grup', description: 'Descriere', image: 'first',
      subcategories: [{ slug: 'mic', name: 'Subgrup' }]
    }],
    applications: [{
      slug: 'domeniu', name: 'Domeniu', summary: 'Rezumat', problem: 'Problemă', benefits: ['Beneficiu'],
      scene: { card: 'second', wide: 'third' }
    }]
  };
  return { data, registry, product, group: data.categories[0], app: data.applications[0] };
}

test('published catalog, services, photos and both directions of application links agree', async () => {
  const attachments = checkCatalog(catalog, media);
  await checkFiles(media, attachments);
  assert.deepEqual(products.map(p => p.slug), catalog.products.filter(p => p.published).map(p => p.slug));
  assert.deepEqual(services, catalog.services.filter(s => s.enabled));
  for (const category of categories) assert.equal(categoryImage(category.slug).image, category.image);
  for (const product of products) {
    assert.equal(categoryOf(product).slug, product.category);
    assert.equal(imageUrl(productImage(product).image, 320), '/img/' + product.image + '-320.webp');
    assert(searchText(product).includes(product.name));
    for (const spec of product.specs) assert(searchText(product).includes(spec.label + ' ' + spec.value));
    if (product.manufacturerUrl) assert(!searchText(product).includes(product.manufacturerUrl));
    for (const slug of product.applications) {
      assert(searchText(product).includes(applications.find(item => item.slug === slug).name));
    }
  }
  for (const app of applications) {
    assert.equal(sceneOf(app.slug).wide, app.scene.wide);
    const expected = catalog.products.filter(p => p.published && p.applications?.includes(app.slug));
    assert.deepEqual(products.filter(p => p.applications.includes(app.slug)).map(p => p.slug), expected.map(p => p.slug));
  }
});

test('sparse products omit optional sections and the three CTAs carry the same public slug', () => {
  const { data, registry } = fixture();
  checkCatalog(data, registry, 'production');
  const [product] = publishedProducts(data.products, data.categories);
  assert.deepEqual(extraFields(product), []);
  for (const key of ['gallery', 'benefits', 'specs', 'features', 'variants', 'applications', 'accessories', 'configurations']) {
    assert.deepEqual(product[key], []);
  }
  assert.equal(product.pdf, undefined);
  assert.equal(product.video, undefined);
  assert.equal(product.manufacturerUrl, undefined);
  for (const type of ['oferta', 'demonstratie', 'proiect']) {
    assert.equal(requestPath(type, product), '/ro/contact/?tip=' + type + '&produs=model');
  }
  assert.equal(requestPath('oferta'), '/ro/contact/?tip=oferta');
});

test('model pages expose the public manufacturer source only when the brand is visible', () => {
  const { data, registry, product, group } = fixture();
  product.optional = {brand: {visible: true, value: 'Example'}};
  product.manufacturerUrl = 'https://example.org/products/model';
  product.specs = [{label: 'Sarcină maximă', value: '300 kg'}];
  const model = () => publishedProducts(data.products, data.categories)[0];
  checkCatalog(data, registry);
  assert.equal(model().manufacturerUrl, product.manufacturerUrl);
  assert.deepEqual(model().specs, product.specs);
  group.visibility = {brand: false};
  assert.equal(model().manufacturerUrl, undefined);
  assert(!JSON.stringify(model()).includes('example.org'));
  group.visibility.brand = true;
  product.optional.brand.visible = false;
  assert.equal(model().manufacturerUrl, undefined);
  for (const value of ['javascript:alert(1)', 'http://example.org/specs', 'https://user@example.org/path',
    'https://example.org/specs?tracking=1', '/local', 'https://example.org/']) {
    product.manufacturerUrl = value;
    assert.throws(() => checkCatalog(data, registry));
  }
});

test('rich products support multiple gallery slides, long values, reviewed PDF and captioned video', () => {
  const { product, data, registry } = fixture();
  product.gallery = ['second', 'third', 'fourth'].map(image => ({ image, label: image }));
  product.specs = [{ label: 'Detaliu', value: 'x'.repeat(1600) }];
  product.video = {
    src: '/media/model.mp4', poster: 'second',
    captions: '/media/model-ro.vtt', transcript: 'Descriere și transcriere.'
  };
  product.pdf = { src: '/media/fisa.pdf', reviewed: true };
  product.applications = ['domeniu'];
  const files = checkCatalog(data, registry, 'production');
  assert.deepEqual(files, new Set(['/media/fisa.pdf', '/media/model.mp4', '/media/model-ro.vtt']));
  const [result] = publishedProducts(data.products, data.categories);
  assert.deepEqual(result.gallery, product.gallery);
  assert.deepEqual(result.specs, product.specs);
  assert.equal(result.pdf, '/media/fisa.pdf');
  assert.deepEqual(result.video, product.video);
  product.published = false;
  assert.equal(checkCatalog(data, registry).size, 0);
});

test('order and featured status are independent of publication, including zero public products', () => {
  const { data, product, registry } = fixture();
  data.products.unshift({ ...product, slug: 'prim', featured: true });
  data.products.push({ ...product, slug: 'ascuns', published: false, featured: true, applications: ['domeniu'] });
  const result = () => publishedProducts(data.products, data.categories);
  assert.deepEqual(result().map(p => p.slug), ['prim', 'model']);
  assert.deepEqual(result().filter(p => p.featured).map(p => p.slug), ['prim']);
  assert.equal(result().filter(p => p.applications.includes('domeniu')).length, 0);
  data.products.reverse();
  assert.deepEqual(result().map(p => p.slug), ['model', 'prim']);
  data.products.forEach(p => { p.published = false; });
  checkCatalog(data, registry);
  assert.deepEqual(result(), []);
  data.products = [];
  checkCatalog(data, registry);
  assert.deepEqual(result(), []);
});

test('visibility restrictions are inherited and hidden fields are absent even from serialized public objects', () => {
  const { product, data, group, registry } = fixture();
  group.visibility = { gtin: false };
  group.subcategories[0].visibility = { sku: false, gtin: true, internalCode: true };
  product.subcategory = 'mic';
  product.optional = {
    gtin: { value: '12345678', visible: true },
    sku: { value: 'PRIVATE-SKU', visible: true },
    internalCode: { value: 'PRIVATE-CODE', visible: false },
    brand: { value: 'Public', visible: true },
    compatibility: { value: 'PRIVATE-COMPATIBILITY', confirmed: false },
    installation: { value: 'PRIVATE-LOCATION', confirmed: false },
    availability: { value: 'PRIVATE-AVAILABILITY', confirmed: false },
    languages: { value: 'Română', confirmed: true }
  };
  checkCatalog(data, registry);
  const [item] = publishedProducts(data.products, data.categories);
  assert.deepEqual(publicIdentifiers(item), { brand: 'Public' });
  assert.deepEqual(extraFields(item), [{ label: 'Marcă', value: 'Public' }, { label: 'Limbi', value: 'Română' }]);
  assert.doesNotMatch(JSON.stringify(item), /PRIVATE|12345678|availability|installation|internalCode|compatibility|gtin|sku/);
  delete group.visibility;
  delete product.subcategory;
  const [moved] = publishedProducts(data.products, data.categories);
  assert.deepEqual(publicIdentifiers(moved), { brand: 'Public', sku: 'PRIVATE-SKU', gtin: '12345678' });
});

test('production rejects demo data, concept galleries and overlays, preview permits explicit concepts', () => {
  const { data, product, registry } = fixture();
  data.demo = true;
  assert.throws(() => checkCatalog(data, registry, 'production'), /demo catalog/);
  data.demo = false;
  product.gallery = [{ image: 'fourth', label: 'Detaliu' }];
  for (const asset of Object.values(registry)) {
    asset.concept = true;
    checkCatalog(data, registry, 'preview');
    assert.throws(() => checkCatalog(data, registry, 'production'), /concept image/);
    asset.concept = false;
  }
  product.optional = { sku: { visible: true, value: 'DEMO-01' } };
  assert.throws(() => checkCatalog(data, registry, 'production'), /sample data/);
});

test('malformed catalog, invalid references, unsafe attachments and field bypasses fail validation', () => {
  const invalid = [
    ({ data }) => data.products.push(data.products[0]),
    ({ product }) => { product.slug = 'categorie'; },
    ({ product }) => { product.slug = '../draft'; },
    ({ product }) => { product.applications = ['missing']; },
    ({ product }) => { product.features = ['a|b']; },
    ({ product }) => { product.subcategory = 'missing'; },
    ({ product }) => { product.category = 'missing'; },
    ({ product }) => { product.published = 'false'; },
    ({ product }) => { product.price = '100'; },
    ({ product }) => { product.specs = null; },
    ({ product }) => { product.specs = [{ label: 'EAN / GTIN', value: 'Hidden' }]; },
    ({ product }) => { product.optional = { availability: { visible: true, value: 'Hidden' } }; },
    ({ product }) => { product.optional = { languages: { confirmed: true, value: '' } }; },
    ({ product }) => { product.optional = { private: { confirmed: true, value: 'Hidden' } }; },
    ({ product }) => { product.pdf = { src: '/media/test.pdf', reviewed: false }; },
    ({ product }) => { product.pdf = { src: '/media/../test.pdf', reviewed: true }; },
    ({ product }) => { product.pdf = { src: 'https://example.test/a.pdf', reviewed: true }; },
    ({ product }) => { product.video = { src: '/media/test.mp4', transcript: 'Test' }; },
    ({ product }) => { product.gallery = [{ image: 'first', label: 'Duplicat' }]; },
    ({ group }) => { group.visibility = { sku: 'false' }; },
    ({ app }) => { app.scene.labels = [{ text: 'X', x: '20;display:none', y: 1 }]; },
    ({ app }) => { app.scene.wide = 'missing'; },
    ({ registry }) => { registry.first.alt = ''; },
    ({ registry }) => { registry.first.widths = [800]; },
    ({ registry }) => { registry.first.widths = [320, 320, 800]; },
    ({ registry }) => { registry.first.w = -1; }
  ];
  for (const mutate of invalid) {
    const input = fixture();
    mutate(input);
    assert.throws(() => checkCatalog(input.data, input.registry), { name: 'AssertionError' }, mutate.toString());
  }
});

test('media registry rejects missing assets, invalid headers, and incorrect dimensions', async () => {
  assert.throws(() => imageUrl('../private'));
  assert.throws(() => sceneOf(''));
  assert.throws(() => categoryImage(''));
  assert.throws(() => webpDimensions(Buffer.alloc(100), 'bad.webp'), /Invalid WebP/);
  const assets = structuredClone(media);
  assets.hero.h += 50;
  await assert.rejects(checkFiles(assets, new Set()), /Wrong dimensions/);
  await assert.rejects(checkFiles({ 'missing-asset-test': { widths: [1] } }, new Set()), /Missing image/);
});

test('technical rows cannot reintroduce gated identifiers, translated labels or unconfirmed detail fields', () => {
  const { data, registry, product, group } = fixture();
  for (const label of ['Cod SKU', 'Cod S.K.U.', 'SＫＵ', 'CodSku', 'GTIN-14', 'Cod EAN13',
    'Cod intern (ERP)', 'GTIN / EAN', 'Márka', 'Belső kód', 'Elérhetőség', 'Internal code',
    'Availability', 'Supported languages', 'Limbi acceptate', 'Compatibilitate cu lifturi']) {
    product.specs = [{ label, value: 'sample' }];
    assert.throws(() => checkCatalog(data, registry, 'preview'), /optional fields/, label);
  }
  product.specs = [{ label: 'Suprafață utilă', value: '400 mm' }];
  checkCatalog(data, registry);
  group.visibility = { sku: false };
  product.optional = { sku: { visible: true, value: 'SKU-PRIVATE' } };
  product.specs = [{ label: 'Referință', value: 'sku-private' }];
  assert.throws(() => checkCatalog(data, registry), /Hidden identifier/);
  group.visibility.sku = true;
  checkCatalog(data, registry);
});
