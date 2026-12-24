// Read only the trusted validators and Git objects. Never check out a proposal.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual as same} from 'node:util';
import {checkCatalog} from '../scripts/check-data.mjs';
import {checkSite} from '../scripts/check-site.mjs';
import {revision} from './policy.mjs';

const names = ['catalog', 'content', 'navigation', 'seo', 'media'];
const files = names.map(name => 'src/data/' + name + '.json');
const limit = 256 * 1024;
class ClientError extends Error {}
function check(ok, reason) {
  if (!ok) throw new ClientError(reason);
}
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const bySlug = list => new Map(list.map(row => [row.slug, row]));

// Any future schema fields outside the explicitly editable areas stay locked.
function lockExcept(before, after, editable) {
  const locked = data => Object.entries(data).filter(([key]) => !editable.includes(key));
  check(isObject(after) && same(locked(before), locked(after)),
    'Protected field. Separate technical review required.');
}

function inspectTree(value, depth = 0) {
  check(depth <= 12, 'JSON exceeds the template depth.');
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      check(!['__proto__', 'constructor', 'prototype'].includes(key), 'Invalid JSON key.');
      inspectTree(item, depth + 1);
    }
  }
}

function readData(snapshot) {
  check(isObject(snapshot) && Object.keys(snapshot).length === files.length &&
    files.every(path => Object.hasOwn(snapshot, path)), 'Expected the five site data files.');
  return Object.fromEntries(files.map((file, i) => {
    const source = snapshot[file];
    check(typeof source === 'string' && Buffer.byteLength(source) <= limit, 'Invalid or oversized JSON file.');
    let data;
    try { data = JSON.parse(source); } catch { throw new ClientError('Invalid JSON in ' + file); }
    inspectTree(data);
    check(isObject(data) && source.replaceAll('\r\n', '\n') === JSON.stringify(data, null, 2) + '\n',
      'Keep two-space JSON with unique keys and a trailing newline in ' + file);
    return [names[i], data];
  }));
}

function checkCatalogAccess(before, after) {
  check(after.demo === before.demo, 'Demo status is protected.');
  const oldProducts = bySlug(before.products);
  const oldGroups = bySlug(before.categories);
  const newGroups = bySlug(after.categories);
  const restricted = (groups, item, key) => {
    const category = groups.get(item.category);
    const child = category?.subcategories?.find(row => row.slug === item.subcategory);
    return category?.visibility?.[key] === false || child?.visibility?.[key] === false;
  };
  function visibility(oldGroup, newGroup) {
    for (const [key, flag] of Object.entries(newGroup.visibility ?? {})) {
      check(!flag || oldGroup?.visibility?.[key] === true, 'Visibility restrictions may only be tightened.');
    }
  }
  for (const group of after.categories) {
    const prior = oldGroups.get(group.slug);
    visibility(prior, group);
    const children = bySlug(prior?.subcategories ?? []);
    for (const child of group.subcategories ?? []) visibility(children.get(child.slug), child);
  }
  for (const row of after.products) {
    const prior = oldProducts.get(row.slug);
    for (const key of ['manufacturerUrl', 'pdf', 'video']) {
      check(same(prior?.[key], row[key]), 'External links and attachments require technical review.');
    }
    for (const [key, field] of Object.entries(row.optional ?? {})) {
      if (field.visible || field.confirmed) {
        check(same(prior?.optional?.[key], field) &&
          (!restricted(oldGroups, prior, key) || restricted(newGroups, row, key)),
        'A proposal cannot confirm or expose a gated field.');
      }
    }
  }
}

function checkDestinations({content, navigation, catalog, seo}) {
  const routes = new Set(['/ro/', '/ro/ghid/', '/ro/compara/', '/ro/roboti/', '/ro/aplicatii/',
    '/ro/servicii/', '/ro/despre-noi/', '/ro/contact/']);
  function add(prefix, rows, visible = () => true) {
    for (const row of rows) {
      const href = '/ro/' + prefix + row.slug + '/';
      check(!routes.has(href) && !Object.hasOwn(seo.redirects, href), 'Reserved or redirected destination.');
      if (visible(row)) routes.add(href);
    }
  }
  add('', navigation.legal);
  add('', content.pages, row => row.published);
  add('roboti/', catalog.products, row => row.published);
  add('roboti/categorie/', catalog.categories);
  add('aplicatii/', catalog.applications);
  add('servicii/', catalog.services, row => row.enabled);
  for (const link of navigation.links) {
    lockExcept({}, link, ['href', 'label']);
    check(routes.has(link.href), 'Menu links must target published local pages.');
  }
  for (const step of navigation.steps) lockExcept({}, step, ['name', 'text']);
  for (const [href, fields] of Object.entries(seo.pages)) {
    lockExcept({}, fields, ['title', 'description']);
    check(routes.has(href) && Object.keys(fields).length, 'SEO metadata must target published local pages.');
  }
  const services = bySlug(catalog.services);
  check(isObject(content.serviceQuestions) && Object.keys(content.serviceQuestions).every(id => services.has(id)),
    'Questions must belong to a registered service.');
}

function plainText(value, path) {
  const lines = path === 'content/home/title' ? 3 :
    /^content\/pages\/[^/]+\/sections\/\d+\/text$/.test(path) ? 100 : 1;
  // Currency amounts and explicit price labels are outside this inquiry-only site.
  // Keep numerical specifications, percentages and units such as m/s available.
  check(!/(?:\d\s*(?:[€$£]|(?:lei|ron|euro?|usd|huf)\b)|(?:[€$£]|\b(?:lei|ron|euro?|usd|huf))\s*\d|\b(?:pre[tțţ](?:ul)?|price)\s*[:=]?\s*\d)/iu.test(value) &&
    !(path.endsWith('/label') && /^(?:pre[tțţ](?:ul)?|price)$/iu.test(value)),
    'Prices require a separate commercial decision.');
  check(value.trim() === value && value.split('\n').length <= lines &&
    value.normalize('NFC') === value && !/[<>\\{}\x60@\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value.replaceAll('\n', '')) &&
    !/(?:https?|javascript|vbscript|data|mailto|ftp):|\/\/|(?:^|[\s(])\/\S|\.\.\/|&(?:#|[a-z]+;)|\b(?:eval|alert|fetch)\s*\(/iu.test(value) &&
    !/[\p{L}\d]\.[a-z]{2,}\b/u.test(value) &&
    !/-----BEGIN |(?:github_pat_|gh[pousr]_|sk-(?:proj-|ant-)?)[\w-]{8,}|ssh-(?:rsa|ed25519)|(?:token|secret|password|api[_-]?key)\s*[:=]/i.test(value),
  'Use plain text without markup, links, scripts, credentials or invisible controls.');
}

// A deletion is an exact, isolated transformation of the trusted snapshot.
// Both the editor and the independent Git check derive the result from that
// snapshot. Neither accepts arbitrary list removals or user-supplied redirects.
function removePublishedProduct(data, slug, name) {
  const {catalog, navigation, seo} = data;
  const row = catalog.products.find(product => product.slug === slug);
  check(row?.published === true && typeof name === 'string' && row.name === name,
    'Verifică numele exact și identificatorul produsului din catalogul public.');
  check(!row.pdf && !row.video,
    'Un operator trebuie să verifice fișierele PDF sau video înaintea retragerii acestui model.');
  const redirect = '/ro/roboti/';
  const url = redirect + slug + '/';
  const aliases = Object.keys(seo.redirects).filter(path => seo.redirects[path] === url);
  const removal = {slug, name, url, redirect, aliases,
    menu:navigation.links.some(link => link.href === url), seo:Object.hasOwn(seo.pages, url)};
  catalog.products.splice(catalog.products.indexOf(row), 1);
  navigation.links = navigation.links.filter(link => link.href !== url);
  delete seo.pages[url];
  for (const path of aliases) seo.redirects[path] = redirect;
  seo.redirects[url] = redirect;
  return removal;
}

export function productRemovalCandidate(before, slug, name) {
  const data = readData(before);
  const removal = removePublishedProduct(data, slug, name);
  const after = {...before};
  for (const key of ['catalog', 'navigation', 'seo']) {
    const file = 'src/data/' + key + '.json';
    const text = JSON.stringify(data[key], null, 2) + '\n';
    if (text !== before[file].replaceAll('\r\n', '\n')) after[file] = text;
  }
  return {after, removal};
}

// Stable IDs survive list reordering. New drafts, new public preview entries and
// edits to existing records all require a separate human decision before merge.
function changesBetween(before, after, path, changes) {
  if (same(before, after)) return;
  if (Array.isArray(after)) {
    const old = before ?? [];
    check(Array.isArray(old) && after.length >= old.length, 'Removing list entries requires technical review.');
    const key = path === 'navigation/links' ? 'href' :
      /^(?:catalog\/(?:products|categories|applications|services)|catalog\/categories\/[^/]+\/subcategories|content\/pages)$/.test(path)
        ? 'slug' : null;
    if (key) {
      const previous = new Map(old.map(row => [row[key], row]));
      const ids = new Set(after.map(row => row[key]));
      check(ids.size === after.length && old.every(row => ids.has(row[key])),
        'Existing records cannot be removed or renamed.');
      if (after.some((row, i) => old[i]?.[key] !== row[key])) changes.push(path + '/order');
      for (const row of after) changesBetween(previous.get(row[key]), row, path + '/' + row[key], changes);
    } else {
      after.forEach((value, i) => changesBetween(old[i], value, path + '/' + i, changes));
    }
  } else if (isObject(after)) {
    for (const key of Object.keys(before ?? {})) {
      if (!Object.hasOwn(after, key)) {
        check(key === 'subcategory' && /^catalog\/products\/[^/]+$/.test(path),
          'Removing existing data requires technical review.');
        changes.push(path + '/' + key);
      }
    }
    for (const [key, value] of Object.entries(after)) changesBetween(before?.[key], value, path + '/' + key, changes);
  } else {
    if (typeof after === 'string' && !path.startsWith('navigation/links/')) plainText(after, path);
    check(!((path.endsWith('/published') || path.endsWith('/enabled')) && before === true && !after),
      'Withdrawing an existing page, model or service requires technical review.');
    changes.push(path);
  }
}

export function reviewClientFiles(before, after) {
  const base = readData(before);
  const next = readData(after);
  check(before['src/data/media.json'] === after['src/data/media.json'], 'The registered media inventory is read-only.');
  try {
    checkCatalog(next.catalog, next.media, 'preview');
    checkSite(next, {SITE_MODE: 'preview'});
    const remaining = bySlug(next.catalog.products);
    const removed = base.catalog.products.filter(row => !remaining.has(row.slug));
    if (removed.length) {
      check(removed.length === 1, 'Se poate retrage un singur produs într-o propunere separată.');
      const {slug, name} = removed[0];
      removePublishedProduct(base, slug, name);
      check(JSON.stringify(next) === JSON.stringify(base),
        'Ștergerea trebuie să includă exclusiv produsul indicat și corectarea legăturilor sale.');
      checkDestinations(next);
      return ['catalog/products/' + slug + '/delete'];
    }
    lockExcept(base.content, next.content, ['home', 'applications', 'services', 'serviceQuestions', 'about', 'contact', 'pages']);
    lockExcept(base.content.home, next.content.home, ['title', 'lead', 'directions', 'domains', 'featured']);
    lockExcept(base.content.about, next.content.about, ['lead', 'body', 'photo', 'photoAlt']);
    lockExcept(base.content.contact, next.content.contact, ['lead', 'hours', 'hints']);
    lockExcept(base.navigation, next.navigation, ['links', 'steps']);
    lockExcept(base.seo, next.seo, ['pages']);
    check(typeof next.content.contact.hours === 'string' && next.content.contact.hours.length <= 160 &&
      typeof next.content.about.photoAlt === 'string' && next.content.about.photoAlt.trim() && next.content.about.photoAlt.length <= 500,
    'Invalid opening hours or image caption.');
    checkCatalogAccess(base.catalog, next.catalog);
    checkDestinations(next);
    for (const link of next.navigation.links) plainText(link.label, 'label');
    const changes = [];
    for (const name of names) changesBetween(base[name], next[name], name, changes);
    check(changes.length, 'Expected a content change.');
    return changes;
  } catch (error) {
    if (error instanceof ClientError) throw error;
    // Validator diagnostics can contain applicant-controlled text. Do not echo them in CI.
    throw new ClientError('Invalid template, image, record or reference. Run npm run validate on trusted code.');
  }
}

export function reviewClientDiff(raw, readBlob, readBase = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')) {
  const records = raw.split('\0');
  check(records.pop() === '' && records.length > 0 && records.length % 2 === 0 && records.length / 2 < files.length,
    'Only the four editable site JSON files may change.');
  const before = {}, after = {};
  for (let i = 0; i < records.length; i += 2) {
    const header = /^:100644 100644 ([a-f0-9]{40}) ([a-f0-9]{40}) M$/.exec(records[i]);
    const file = records[i + 1].slice('website/'.length);
    check(header && records[i + 1] === 'website/' + file && files.includes(file) &&
      file !== 'src/data/media.json' && !Object.hasOwn(before, file),
    'Protected path or file operation. Separate technical review required.');
    before[file] = readBlob(header[1]);
    after[file] = readBlob(header[2]);
  }
  for (const file of files) {
    if (!Object.hasOwn(before, file)) before[file] = after[file] = readBase(file);
  }
  return reviewClientFiles(before, after);
}

export function reviewClientProposal(base, head, cwd) {
  revision(base);
  revision(head);
  const git = (...args) => new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(
    execFileSync('git', ['--no-replace-objects', ...args], {cwd, maxBuffer: limit, stdio: ['ignore', 'pipe', 'pipe']})
  );
  git('merge-base', '--is-ancestor', base, head);
  const raw = git('diff-tree', '--no-commit-id', '-r', '-z', '--raw', '--no-renames',
    '--no-ext-diff', '--no-textconv', '--abbrev=40', base, head, '--');
  const read = id => {
    check(Number(git('cat-file', '-s', id)) <= limit, 'File exceeds the client size limit.');
    return git('cat-file', 'blob', id);
  };
  return reviewClientDiff(raw, read, file => read(base + ':website/' + file));
}

if (import.meta.main) {
  try {
    const fields = reviewClientProposal(process.argv[2], process.argv[3]);
    console.log('Content proposal within scope. Human review is still required.', fields);
  } catch (error) {
    console.error('Client check failed. Review the change from an up-to-date trusted base.');
    if (error instanceof ClientError) console.error(error.message);
    process.exitCode = 1;
  }
}
