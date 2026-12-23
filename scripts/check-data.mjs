import { readFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';

const path = new URL('../src/data/catalog.json', import.meta.url);
const data = JSON.parse(await readFile(path, 'utf8'));
const string = (value, key) => assert(typeof value === 'string' && value.trim(), 'Missing or invalid text: ' + key);
function group(key, fields) {
  const values = data[key];
  assert(Array.isArray(values), key + ' must be an array');
  const ids = new Set();
  for (const item of values) {
    string(item.slug, key + '.slug');
    assert(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(item.slug), 'Invalid slug: ' + item.slug);
    assert(!ids.has(item.slug), 'Duplicate ' + key + ' slug: ' + item.slug);
    ids.add(item.slug);
    for (const field of ['name', ...fields]) string(item[field], item.slug + '.' + field);
  }
  return ids;
}
function list(item, key) {
  const location = item.slug + '.' + key;
  assert(Array.isArray(item[key]), location + ' must be an array');
  for (const value of item[key]) {
    string(value, location);
    assert(!value.includes('|'), 'Unexpected separator in ' + location);
  }
}
const categories = group('categories', ['description']);
const subcategories = new Map();
for (const item of data.categories) {
  const children = new Set();
  for (const child of item.subcategories ?? []) {
    string(child.name, item.slug + '.subcategories.name');
    assert(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(child.slug ?? '') && !children.has(child.slug), 'Invalid subcategory for ' + item.slug);
    children.add(child.slug);
  }
  subcategories.set(item.slug, children);
}
const applications = group('applications', ['summary', 'problem']);
group('services', ['summary']);
group('products', ['summary', 'category', 'type']);
for (const item of data.applications) list(item, 'benefits');
for (const item of data.services) assert.equal(typeof item.enabled, 'boolean', item.slug + '.enabled');
for (const item of data.products) {
  assert(item.slug !== 'categorie', 'Reserved product slug: categorie');
  assert(categories.has(item.category), 'Unknown category for ' + item.slug);
  if (item.subcategory) assert(subcategories.get(item.category).has(item.subcategory), 'Invalid subcategory for ' + item.slug);
  for (const [key, field] of Object.entries(item.optional ?? {})) {
    const gate = ['brand','sku','internalCode','gtin'].includes(key) ? 'visible' : 'confirmed';
    assert.equal(typeof field[gate], 'boolean', item.slug + '.' + key + '.' + gate);
    if (field[gate]) string(field.value, item.slug + '.' + key + '.value');
  }
  for (const key of ['published','featured']) assert.equal(typeof item[key], 'boolean', item.slug + '.' + key);
  for (const key of ['features','applications','benefits','variants','accessories','configurations']) list(item, key);
  for (const slug of item.applications) assert(applications.has(slug), 'Unknown application: ' + slug);
  assert(Array.isArray(item.specs), 'Missing specs array: ' + item.slug);
  for (const row of item.specs) {
    string(row.label, item.slug + '.specs.label');
    string(row.value, item.slug + '.specs.value');
  }
}
console.log('Catalog structure and references OK.');
