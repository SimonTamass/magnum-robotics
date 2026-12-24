import {createHash} from 'node:crypto';
import {productRemovalCandidate, reviewClientFiles} from './client-policy.mjs';
import {requireThat as check} from './policy.mjs';

export const dataFiles = ['catalog', 'content', 'media', 'navigation', 'seo'].map(id => 'src/data/' + id + '.json');
export const json = value => JSON.stringify(value, null, 2) + '\n';
const pick = (row, fields) => Object.fromEntries(fields.filter(key => Object.hasOwn(row, key)).map(key => [key, row[key]]));
const productFields = ['slug','name','category','subcategory','type','summary','description','applications',
  'features','benefits','specs','variants','accessories','configurations','image','gallery','published','featured'];
const visibleServices = catalog => catalog.services.filter(row => row.enabled);
const read = files => dataFiles.map(file => JSON.parse(files[file]));
const revision = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');

// Project just the editable public content. Never ship a source checkout, a raw
// catalog, gated identifiers, private drafts, contact details or approvals.
export function editorContext(files) {
  const data = read(files);
  const [catalog, content, media, navigation, seo] = data;
  const services = visibleServices(catalog);
  const group = row => pick(row, ['slug','name']);
  return {
    revizie: revision(data),
    pagini: content.pages.filter(row => row.published),
    produse: catalog.products.filter(row => row.published).map(row => pick(row, productFields)),
    categorii: catalog.categories.map(row => ({
      ...pick(row, ['slug','name','description','icon','image']),
      subcategories: (row.subcategories ?? []).map(group)
    })),
    aplicatii: catalog.applications.map(row => pick(row, ['slug','name','summary','problem','benefits','scene'])),
    servicii: services.map(row => pick(row, ['slug','name','summary','enabled'])),
    imagini: Object.entries(media).map(([id, {alt, concept, widths}]) => ({id, alt, concept, produs: widths.includes(320)})),
    continut: {
      home: pick(content.home, ['title','lead','directions','domains','featured']),
      ...pick(content, ['applications','services']),
      about: pick(content.about, ['lead','body','photo','photoAlt']),
      contact: pick(content.contact, ['lead','hours','hints']),
      serviceQuestions: pick(content.serviceQuestions, services.map(row => row.slug))
    },
    meniu: pick(navigation, ['links','steps']),
    seo: seo.pages
  };
}

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function keys(row, allowed) {
  check(object(row) && Object.keys(row).length && Object.keys(row).every(key => allowed.includes(key)),
    'Structură sau câmp nepermis în propunere.');
}
function inspect(value, depth = 0) {
  check(depth <= 12, 'Prea multe niveluri de date.');
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      check(!['__proto__','constructor','prototype'].includes(key), 'Cheie nepermisă.');
      inspect(child, depth + 1);
    }
  }
}

// JSON.parse keeps the last occurrence. Reject ambiguous instructions even
// when two different escape sequences decode to the same field name.
function uniqueKeys(input) {
  const stack = [];
  for (const token of input.matchAll(/"(?:[^"\\]|\\.)*"|[{}]/g)) {
    if (token[0] === '{') stack.push(new Set());
    else if (token[0] === '}') stack.pop();
    else if (/^\s*:/.test(input.slice(token.index + token[0].length))) {
      const key = JSON.parse(token[0]);
      check(!stack.at(-1).has(key), 'Câmp duplicat în propunere.');
      stack.at(-1).add(key);
    }
  }
}

export function deleteProduct(files, slug, name) {
  const {after, removal} = productRemovalCandidate(files, slug, name);
  return {after, removal, changes:reviewClientFiles(files, after)};
}

export function prepareProposal(files, input) {
  check(typeof input === 'string' && Buffer.byteLength(input) <= 256 * 1024, 'Fișier prea mare.');
  let request;
  try { request = JSON.parse(input.replace(/^\uFEFF/, '')); }
  catch { throw Error('Fișierul propunere.json nu este JSON valid.'); }
  inspect(request);
  uniqueKeys(input);
  keys(request, ['revizie','sursa','rezumat','modificari']);
  const data = read(files);
  check(request.revizie === revision(data), 'Versiune depășită. Cere contextul actual și reconciliază modificările.');
  for (const [field, size] of [['sursa',500],['rezumat',3000]]) {
    const value = request[field];
    check(typeof value === 'string' && value.trim() && value.length <= size &&
      !/[<>\p{Cc}\p{Cf}]/u.test(value.replaceAll('\n', '')), 'Completează sursa și rezumatul în text simplu.');
  }
  check(Array.isArray(request.modificari) && request.modificari.length, 'Nu există modificări.');
  if (request.modificari.some(row => row?.actiune === 'sterge')) {
    check(request.modificari.length === 1, 'Pregătește ștergerea separat, pentru un singur produs.');
    const action = request.modificari[0];
    keys(action, ['tip','actiune','slug','nume']);
    check(action.tip === 'produs', 'Ștergerea se aplică numai unui produs.');
    return {...deleteProduct(files, action.slug, action.nume), drafts:[], request};
  }
  const [catalog, content, , navigation, seo] = data;
  const tables = {pagina: content.pages, produs: catalog.products, categorie: catalog.categories,
    aplicatie: catalog.applications, serviciu: catalog.services};
  const seen = new Set();
  const drafts = [];
  for (const action of request.modificari) {
    check(object(action) && typeof action.tip === 'string' && object(action.campuri) &&
      Object.keys(action.campuri).length, 'Fiecare modificare are nevoie de tip și câmpuri.');
    const {tip, actiune, slug, cale} = action;
    // Merge defaults and protected metadata into the candidate only. Keep the
    // submitted request intact for review, traceability and later corrections.
    const campuri = structuredClone(action.campuri);
    const target = JSON.stringify([tip, slug, cale]);
    check(!seen.has(target), 'Combină toate corecturile unei înregistrări într-o singură modificare.');
    seen.add(target);
    if (Object.hasOwn(tables, tip)) {
      keys(action, ['tip','actiune','slug','campuri']);
      check(typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 90 &&
        !Object.hasOwn(campuri, 'slug'), 'Identificator invalid sau redenumire.');
      const rows = tables[tip];
      let row = rows.find(item => item.slug === slug);
      if (actiune === 'creeaza') {
        check(!row, 'Identificator deja folosit. Verifică dacă dorești să modifici pagina sau modelul existent.');
        row = {slug};
        if (tip === 'pagina' || tip === 'produs') row.published = false;
        if (tip === 'produs') row.featured = false;
        if (tip === 'serviciu') row.enabled = false;
        rows.push(row);
      } else {
        check(actiune === 'modifica' && row && row.published !== false && row.enabled !== false,
          'Înregistrarea lipsește din contextul public. Pentru o ciornă actualizează propunerea inițială.');
      }
      if (tip === 'produs') keys(campuri, productFields);
      // A category update must not erase hidden visibility rules on its children.
      if (tip === 'categorie' && Array.isArray(campuri.subcategories)) {
        campuri.subcategories = campuri.subcategories.map(child => {
          keys(child, ['name','slug']);
          return {...row.subcategories?.find(old => old.slug === child.slug), ...child};
        });
      }
      Object.assign(row, campuri);
      if (row.published === false || row.enabled === false) drafts.push({tip, slug});
    } else {
      check(actiune === 'modifica', 'Acțiune necunoscută.');
      if (tip === 'seo') {
        keys(action, ['tip','actiune','cale','campuri']);
        check(typeof cale === 'string' && /^\/ro\/(?:[a-z0-9-]+\/)*$/.test(cale), 'Cale SEO invalidă.');
        seo.pages[cale] = {...seo.pages[cale], ...campuri};
      } else {
        keys(action, ['tip','actiune','campuri']);
        if (tip === 'meniu') {
          keys(campuri, ['links','steps']);
          Object.assign(navigation, campuri);
        } else {
          check(tip === 'continut', 'Tip necunoscut.');
          keys(campuri, ['home','applications','services','about','contact','serviceQuestions']);
          for (const [key, value] of Object.entries(campuri)) {
            if (object(content[key])) {
              check(object(value), 'Secțiune invalidă.');
              if (key === 'contact' && Object.hasOwn(value, 'hints')) {
                keys(value.hints, ['contact','oferta','proiect','demonstratie']);
                value.hints = {...content.contact.hints, ...value.hints};
              }
              Object.assign(content[key], value);
            } else content[key] = value;
          }
        }
      }
    }
  }
  const after = Object.fromEntries(dataFiles.map((file, i) => {
    const next = json(data[i]);
    return [file, next === files[file].replaceAll('\r\n','\n') ? files[file] : next];
  }));
  const changes = reviewClientFiles(files, after);
  return {after, changes, drafts, request};
}
