import { isGatedLabel } from '../src/data/gated.ts';
import { strict as assert } from 'node:assert';
import { lstat, open, readFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const identifiers = ['brand', 'sku', 'internalCode', 'gtin'];
const confirmations = ['compatibility', 'languages', 'installation', 'availability'];
const boolean = (value, path) => assert(typeof value === 'boolean', path + ' must be boolean');

function object(value, path, keys) {
  assert(value && typeof value === 'object' && !Array.isArray(value), path + ' must be an object');
  if (keys) for (const key of Object.keys(value)) {
    assert(keys.includes(key), 'Unexpected key ' + path + '.' + key);
  }
}
function text(value, path, max = 5000) {
  assert(typeof value === 'string' && value.trim() && value === value.trim() && value.length <= max &&
    !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(value), 'Missing or invalid text in ' + path);
}
function slug(value, path) {
  text(value, path, 90);
  assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) &&
    !/^(?:con|prn|aux|nul|com\d|lpt\d)$/.test(value), 'Invalid slug in ' + path);
}
function list(values, path, key = value => value) {
  assert(Array.isArray(values), path + ' must be an array');
  assert.equal(new Set(values.map(key)).size, values.length, 'Duplicate entry in ' + path);
  return values;
}
function entries(values, path, keys) {
  return list(values, path, row => row?.slug).map((row, i) => {
    object(row, path + '[' + i + ']', ['name', 'slug', ...keys]);
    slug(row.slug, path + '[' + i + '].slug');
    text(row.name, row.slug + '.name', 180);
    return row;
  });
}
function visibility(group) {
  if (group.visibility === undefined) return;
  object(group.visibility, group.slug + '.visibility', identifiers);
  for (const [key, value] of Object.entries(group.visibility)) boolean(value, group.slug + '.visibility.' + key);
}
function manufacturerPage(value, path) {
  text(value, path, 500);
  const url = new URL(value);
  assert(url.protocol === 'https:' && url.href === value && !url.username && !url.password &&
    !url.search && !url.hash && url.pathname !== '/', 'Invalid manufacturer URL in ' + path);
}
function optionalFields(item) {
  if (item.optional === undefined) return;
  object(item.optional, item.slug + '.optional', [...identifiers, ...confirmations]);
  for (const [key, field] of Object.entries(item.optional)) {
    const path = item.slug + '.optional.' + key;
    const gate = identifiers.includes(key) ? 'visible' : 'confirmed';
    object(field, path, ['value', gate]);
    boolean(field[gate], path + '.' + gate);
    if (field[gate] || field.value !== '') text(field.value, path + '.value');
    if (key === 'gtin' && field.visible) {
      assert(/^(?:\d{8}|\d{12,14})$/.test(field.value), 'Invalid GTIN format in ' + path);
    }
  }
}

function checkRegistry(media) {
  object(media, 'media');
  for (const [id, info] of Object.entries(media)) {
    slug(id, 'media key');
    object(info, id, ['w', 'h', 'widths', 'concept', 'cutout', 'alt', 'manufacturerImage']);
    if (info.manufacturerImage !== undefined) boolean(info.manufacturerImage, id + '.manufacturerImage');
    text(info.alt, id + '.alt', 500);
    boolean(info.concept, id + '.concept');
    if (info.cutout !== undefined) boolean(info.cutout, id + '.cutout');
    assert([info.w, info.h].every(n => Number.isInteger(n) && n > 0 && n <= 16383), 'Invalid dimensions for ' + id);
    if (info.cutout) assert.equal(info.w, info.h, 'Expected a square cutout for ' + id);
    const widths = list(info.widths, id + '.widths');
    assert(widths.every((w, i) => Number.isInteger(w) && w > (widths[i - 1] ?? 0)) &&
      widths.at(-1) === info.w, 'Expected increasing widths ending at w for ' + id);
  }
}

// No implicit image fallbacks. A changed slug must never display a different model's photograph.
export function checkCatalog(data, media, mode = 'local') {
  assert(['local', 'preview', 'production'].includes(mode), 'Invalid SITE_MODE');
  object(data, 'catalog', ['demo', 'categories', 'products', 'applications', 'services']);
  boolean(data.demo, 'catalog.demo');
  const live = mode === 'production';
  if (live) assert(!data.demo, 'Replace the demo catalog before production');
  checkRegistry(media);
  const files = new Set();
  function photo(id, path, published = true) {
    slug(id, path);
    assert(Object.hasOwn(media, id), 'Unknown image in ' + path);
    if (live && published) assert(!media[id].concept, 'Replace concept image in ' + path);
  }
  function file(src, extension, path, published) {
    text(src, path, 110);
    assert(/^\/media\/[a-z0-9]+(?:-[a-z0-9]+)*\.[a-z0-9]+$/.test(src) &&
      src.endsWith('.' + extension), 'Invalid local ' + extension + ' path in ' + path);
    slug(src.slice(7, src.lastIndexOf('.')), path);
    if (published) files.add(src);
  }
  photo('hero', 'hero');
  photo('hero-mobil', 'hero-mobil');
  const categories = new Map();
  for (const item of entries(data.categories, 'categories', ['description', 'image', 'icon', 'visibility', 'subcategories'])) {
    visibility(item);
    text(item.description, item.slug + '.description');
    photo(item.image, item.slug + '.image');
    if (item.icon !== undefined) {
      assert(['toate', 'livrare', 'curatenie', 'asistenta', 'inspectie', 'componente'].includes(item.icon),
        'Unknown icon in ' + item.slug);
    }
    const children = entries(item.subcategories === undefined ? [] : item.subcategories, item.slug + '.subcategories', ['visibility']);
    children.forEach(visibility);
    categories.set(item.slug, new Set(children.map(row => row.slug)));
  }
  const applications = new Set();
  for (const item of entries(data.applications, 'applications', ['summary', 'problem', 'benefits', 'scene'])) {
    applications.add(item.slug);
    text(item.summary, item.slug + '.summary');
    text(item.problem, item.slug + '.problem');
    const benefits = list(item.benefits, item.slug + '.benefits');
    assert(benefits.length, 'Expected benefits for ' + item.slug);
    benefits.forEach(value => text(value, item.slug + '.benefits'));
    const path = item.slug + '.scene';
    object(item.scene, path, ['card', 'wide', 'labels']);
    for (const key of ['card', 'wide']) photo(item.scene[key], path + '.' + key);
    const { labels = [] } = item.scene;
    for (const label of list(labels, path + '.labels')) {
      object(label, path + '.labels', ['text', 'x', 'y', 'side']);
      text(label.text, path + '.labels.text', 80);
      assert([label.x, label.y].every(n => Number.isFinite(n) && n >= 0 && n <= 100), 'Invalid scene coordinates in ' + path);
      assert([undefined, 'left', 'right'].includes(label.side), 'Invalid label side in ' + path);
    }
  }
  for (const service of entries(data.services, 'services', ['summary', 'enabled'])) {
    text(service.summary, service.slug + '.summary');
    boolean(service.enabled, service.slug + '.enabled');
  }

  const lists = ['features', 'applications', 'benefits', 'variants', 'accessories', 'configurations'];
  const keys = ['category', 'subcategory', 'type', 'summary', 'description', 'optional', 'image', 'gallery',
    'video', 'pdf', 'specs', 'manufacturerUrl', 'published', 'featured', ...lists];
  for (const item of entries(data.products, 'products', keys)) {
    const path = item.slug;
    assert(path !== 'categorie', 'Reserved product slug: categorie');
    boolean(item.published, path + '.published');
    // Keep an incomplete brochure in an explicitly unpublished draft. Any
    // field already supplied must still meet the normal validation rules.
    if (item.published || item.featured !== undefined) boolean(item.featured, path + '.featured');
    if (item.published || item.category !== undefined || item.subcategory !== undefined) {
      assert(categories.has(item.category), 'Unknown category for ' + path);
    }
    if (item.subcategory !== undefined) {
      assert(categories.get(item.category).has(item.subcategory), 'Invalid subcategory for ' + path);
    }
    if (item.published || item.summary !== undefined) text(item.summary, path + '.summary');
    if (item.published || item.type !== undefined) {
      text(item.type, path + '.type', 160);
      assert(!item.type.includes('|'), 'Invalid separator in ' + path + '.type');
    }
    if (item.description !== undefined) text(item.description, path + '.description', 20000);
    if (item.manufacturerUrl !== undefined) manufacturerPage(item.manufacturerUrl, path + '.manufacturerUrl');
    optionalFields(item);
    for (const key of lists) {
      if (item[key] === undefined) continue;
      for (const value of list(item[key], path + '.' + key)) {
        text(value, path + '.' + key);
        if (key === 'features') assert(!value.includes('|'), 'Invalid separator in ' + path + '.features');
        if (key === 'applications') assert(applications.has(value), 'Unknown application in ' + path);
      }
    }
    const { specs = [], gallery = [] } = item;
    // Do not copy a hidden identifier into a free-form field under an unrelated label.
    const group = data.categories.find(row => row.slug === item.category);
    const child = group?.subcategories?.find(row => row.slug === item.subcategory);
    const hidden = new Set(identifiers.flatMap(key => {
      const field = item.optional?.[key];
      if (!field?.value || (group && field.visible && group.visibility?.[key] !== false && child?.visibility?.[key] !== false)) return [];
      return [field.value.normalize('NFKC').toLowerCase()];
    }));
    for (const spec of list(specs, path + '.specs', row => row?.label)) {
      object(spec, path + '.specs', ['label', 'value']);
      text(spec.label, path + '.specs.label');
      text(spec.value, path + '.specs.value');
      assert(!hidden.has(spec.value.normalize('NFKC').toLowerCase()), 'Hidden identifier in specifications of ' + path);
      // These values have publication flags and must not bypass them via a free-form row.
      assert(!isGatedLabel(spec.label), 'Use optional fields for gated specifications in ' + path);
    }
    if (item.published || item.image !== undefined) {
      photo(item.image, path + '.image', item.published);
      assert(media[item.image].widths.includes(320), 'Expected a 320px thumbnail for ' + path);
    }
    const labels = new Set(['Ansamblu']);
    for (const slide of list(gallery, path + '.gallery', row => row?.image)) {
      object(slide, path + '.gallery', ['image', 'label']);
      photo(slide.image, path + '.gallery.image', item.published);
      text(slide.label, path + '.gallery.label', 100);
      assert(slide.image !== item.image && !labels.has(slide.label), 'Duplicate gallery entry in ' + path);
      labels.add(slide.label);
    }
    if (item.pdf !== undefined) {
      object(item.pdf, path + '.pdf', ['src', 'reviewed']);
      assert(item.pdf.reviewed === true, 'PDF content review required for ' + path);
      file(item.pdf.src, 'pdf', path + '.pdf.src', item.published);
    }
    if (item.video !== undefined) {
      object(item.video, path + '.video', ['src', 'captions', 'poster', 'transcript']);
      file(item.video.src, 'mp4', path + '.video.src', item.published);
      file(item.video.captions, 'vtt', path + '.video.captions', item.published);
      text(item.video.transcript, path + '.video.transcript', 100000);
      if (item.video.poster !== undefined) photo(item.video.poster, path + '.video.poster', item.published);
    }
    if (live && item.published) {
      assert(!/Marcă demonstrativă|DEMO-01|Configurare la locație · exemplu|Randare de concept/i.test(JSON.stringify(item)),
        'Remove sample data from ' + path);
    }
  }
  return files;
}

// Validate WebP container and dimensions without decoding image pixels at build time.
export function webpDimensions(bytes, name) {
  const valid = value => assert(value, 'Invalid WebP file ' + name);
  valid(bytes.length >= 30 && bytes.toString('latin1', 0, 4) === 'RIFF' &&
    bytes.toString('latin1', 8, 12) === 'WEBP' && bytes.readUInt32LE(4) + 8 === bytes.length);
  let canvas;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const type = bytes.toString('latin1', offset, offset + 4);
    const length = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    valid(start + length <= bytes.length);
    let dimensions;
    if (type === 'VP8X') {
      valid(length === 10 && !(bytes[start] & 2)); // Static images only
      canvas = [bytes.readUIntLE(start + 4, 3) + 1, bytes.readUIntLE(start + 7, 3) + 1];
    } else if (type === 'VP8 ') {
      valid(length > 10 && bytes.readUIntBE(start + 3, 3) === 0x9d012a);
      dimensions = [bytes.readUInt16LE(start + 6) & 0x3fff, bytes.readUInt16LE(start + 8) & 0x3fff];
    } else if (type === 'VP8L') {
      valid(length > 5 && bytes[start] === 0x2f);
      const packed = bytes.readUInt32LE(start + 1);
      dimensions = [(packed & 0x3fff) + 1, ((packed >>> 14) & 0x3fff) + 1];
    }
    if (dimensions) {
      if (canvas) valid(dimensions[0] === canvas[0] && dimensions[1] === canvas[1]);
      return dimensions;
    }
    offset = start + length + (length % 2);
  }
  assert.fail('No WebP image in ' + name);
}

async function publicDirectory(dir) {
  const status = await lstat(dir);
  assert(status.isDirectory() && !status.isSymbolicLink(), 'Expected a local media directory: ' + dir);
  const items = await readdir(dir, { withFileTypes: true });
  for (const item of items) assert(item.isFile(), 'Expected regular file in ' + dir + item.name);
  return new Set(items.map(item => item.name)); // Enforce case on Windows before deploying on Linux.
}

// Basic container checks only. The reviewer must still verify the content and rights.
async function checkAttachment(url) {
  const file = await open(url, 'r');
  try {
    const { size } = await file.stat();
    const header = Buffer.alloc(16);
    await file.read(header, 0, 16, 0);
    if (url.pathname.endsWith('.pdf')) {
      const tail = Buffer.alloc(Math.min(size, 1024));
      await file.read(tail, 0, tail.length, size - tail.length);
      assert(size > 16 && header.toString('latin1', 0, 5) === '%PDF-' && tail.includes('%%EOF'), 'Invalid PDF ' + url);
    } else if (url.pathname.endsWith('.vtt')) {
      assert(size <= 4_000_000, 'Oversized captions ' + url);
      const text = (await readFile(url, 'utf8')).replace(/^\uFEFF/, '');
      assert(/^WEBVTT(?:[ \t]|\r?\n)/.test(text) && /\d{2}:\d{2}\.\d{3}\s+-->\s+(?:\d+:)?\d{2}:\d{2}\.\d{3}[^\n]*\n\S/.test(text),
        'Invalid or empty WebVTT ' + url);
    } else {
      assert(size > 24 && header.toString('latin1', 4, 8) === 'ftyp' &&
        header.readUInt32BE(0) >= 16 && header.readUInt32BE(0) < size, 'Invalid MP4 ' + url);
    }
  } finally {
    await file.close();
  }
}

export async function checkFiles(media, attachments, root = new URL('../public/', import.meta.url)) {
  const dir = new URL('img/', root);
  const images = await publicDirectory(dir);
  for (const [id, info] of Object.entries(media)) {
    for (const width of info.widths) {
      const name = id + '-' + width + '.webp';
      assert(images.delete(name), 'Missing image ' + name);
      const [w, h] = webpDimensions(await readFile(new URL(name, dir)), name);
      assert(w === width && (width === info.w ? h === info.h : Math.abs(h - width * info.h / info.w) <= 1),
        'Wrong dimensions for ' + name);
    }
  }
  assert(images.size === 0, 'Unregistered file in public/img: ' + images.values().next().value);
  const folder = new URL('media/', root);
  let files;
  try {
    files = await publicDirectory(folder);
  } catch (error) {
    if (error.code === 'ENOENT' && attachments.size === 0) return;
    throw error;
  }
  for (const name of files) assert(attachments.has('/media/' + name), 'Unpublished file in public/media: ' + name);
  for (const path of attachments) {
    const name = path.slice('/media/'.length);
    assert(files.has(name), 'Missing attachment ' + path);
    await checkAttachment(new URL(name, folder));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const load = async name => JSON.parse(await readFile(new URL('../src/data/' + name + '.json', import.meta.url), 'utf8'));
  const [data, media] = await Promise.all([load('catalog'), load('media')]);
  const files = checkCatalog(data, media, process.env.SITE_MODE || 'local');
  await checkFiles(media, files);
  console.log('Catalog, publication flags, relationships and local media checked.');
}
