import test from 'node:test';
import assert from 'node:assert/strict';
import {checkCatalog} from '../scripts/check-data.mjs';
import {publishedProducts, requestPath} from '../src/data/site.ts';

const draft = {slug: 'model-nou', name: 'Model nou', published: false};
const ready = {...draft, published: true, featured: false, category: 'livrare',
  type: 'Robot de livrare', summary: 'Fișă de prezentare în curs de completare.', image: 'cap-robot'};
const photo = {w: 640, h: 480, widths: [320, 640], concept: false, alt: 'Imagine de test'};
const media = {hero: photo, 'hero-mobil': photo, camera: photo, 'cap-robot': {...photo, concept: true}};
const groups = [{slug: 'livrare', name: 'Livrare', description: 'Descriere de test', image: 'camera'}];
const catalog = products => ({demo: false, categories: groups, products, applications: [], services: []});

test('a minimal unpublished draft needs no invented category, description or photo and never renders', () => {
  const pending = {...draft, slug: 'model-neconfirmat', featured: true,
    optional: {sku: {value: 'Code awaiting review', visible: false}}};
  for (const mode of ['local', 'preview', 'production']) {
    assert.equal(checkCatalog(catalog([draft, pending]), media, mode).size, 0);
  }
  assert.deepEqual(publishedProducts([draft, pending], groups), []);
  const incomplete = {...draft, published: true};
  assert.throws(() => publishedProducts([incomplete], groups), /incompletă/);
  for (const key of ['category', 'type', 'summary', 'image', 'featured']) {
    const product = {...ready};
    delete product[key];
    assert.throws(() => checkCatalog(catalog([product]), media, 'preview'), key);
  }
});

test('draft fields still reject invalid references, unsupported claims and hidden identifiers', () => {
  for (const changes of [
    {name: ''}, {slug: 'categorie'}, {published: null}, {type: 'bad|type'}, {featured: 'false'},
    {summary: null}, {category: 'missing'}, {subcategory: 'orphan'}, {applications: ['unknown']},
    {image: 'unregistered'}, {gallery: [{image: 'missing', label: 'Detaliu'}]},
    {availability: 'Unconfirmed'}, {specs: [{label: 'SKU', value: 'Hidden'}]},
    {optional: {sku: {value: 'Private code', visible: false}}, specs: [{label: 'ID', value: 'Private code'}]}
  ]) {
    assert.throws(() => checkCatalog(catalog([{...draft, ...changes}]), media, 'preview'));
  }
});

test('preview cards and inquiries work without optional specifications or a manufacturer photo', () => {
  const data = catalog([draft, {...ready, slug: 'model-de-test'}]);
  checkCatalog(data, media, 'preview');
  const [product] = publishedProducts(data.products, data.categories);
  assert.equal(product.image, 'cap-robot');
  assert.deepEqual(product.specs, []);
  assert.deepEqual(product.gallery, []);
  assert.deepEqual(product.identifiers, {});
  assert.deepEqual(product.confirmed, {});
  assert.equal(requestPath('oferta', product), '/ro/contact/?tip=oferta&produs=model-de-test');
  assert.throws(() => checkCatalog(data, media, 'production'), /concept image/);
  data.products[1].image = 'camera';
  checkCatalog(data, media, 'production');
});
