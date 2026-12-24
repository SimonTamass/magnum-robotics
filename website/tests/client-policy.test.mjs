import assert from 'node:assert/strict';
import test from 'node:test';
import {reviewClientFiles, reviewClientDiff, reviewClientProposal} from '../ops/client-policy.mjs';

const legal = ['confidentialitate', 'cookie', 'date-legale'];
const page = {slug: 'vizita', title: 'Vizita', lead: 'Întâlnire de lucru.', published: true,
  sections: [{heading: 'Program', text: 'Primul pas.\nAl doilea pas.'}]};
const product = {slug: 'model', name: 'Model', category: 'livrare', type: 'Transport', image: 'cap-robot',
  published: true, featured: false, summary: 'Rezumat.', optional: {brand: {visible: true, value: 'Demo'}}};
const base = {
  catalog: {
    demo: true, categories: [{slug: 'livrare', name: 'Livrare', description: 'Descriere.', image: 'cap-robot'}],
    products: [product], services: [{slug: 'service', name: 'Service', summary: 'Text.', enabled: true}],
    applications: [{slug: 'hotel', name: 'Hotel', summary: 'Text.', problem: 'Text.',
      benefits: ['Transport.'], scene: {card: 'hero', wide: 'hero'}}]
  },
  content: {
    demo: true, pages: [page], home: {title: 'Roboți', lead: 'Alege robotul potrivit.', directions: 'Sarcini',
      domains: 'Domenii', featured: 'Produse'}, applications: 'Domenii', services: 'Servicii',
    serviceQuestions: {service: ['Ce activitate se repetă?', 'Unde lucrezi?']},
    about: {lead: 'Text.', body: 'Text.', photo: 'hero', photoAlt: 'Un robot.'},
    contact: {lead: 'Contact.', email: '', phone: '', address: '', hours: '',
      hints: {oferta:'Ofertă',demonstratie:'Demonstrație',proiect:'Proiect',contact:'Contact'}},
    legal: Object.fromEntries(legal.map(key => [key, {approved: false}]))
  },
  navigation: {
    links: ['', 'roboti/', 'aplicatii/', 'servicii/', 'despre-noi/', 'contact/']
      .map(href => ({href: '/ro/' + href, label: 'Meniu'})),
    legal: legal.map(slug => ({slug, name: 'Document', scope: 'Detalii'})),
    steps: [{name: 'Primul pas', text: 'Discutăm.'}]
  },
  seo: {pages: {'/ro/': {title: 'Roboți'}}, redirects: {'/ro/roboti/vechi/': '/ro/'}},
  media: Object.fromEntries(['hero', 'hero-mobil', 'cap-robot', 'lume-toate'].map(id =>
    [id, {w: 320, h: 320, widths: [320], alt: 'Imagine', concept: true}]))
};
const serialize = data => Object.fromEntries(Object.entries(data)
  .map(([name, value]) => ['src/data/' + name + '.json', JSON.stringify(value, null, 2) + '\n']));
const source = serialize(base);
function review(edit) {
  const proposal = structuredClone(base);
  edit(proposal);
  return reviewClientFiles(source, serialize(proposal));
}

test('propose drafts and complete editorial pages with links, SEO and more than eight copy edits', () => {
  const changes = review(({content, catalog, navigation, seo}) => {
    content.home.title = 'Roboți pentru\nspații de lucru';
    content.pages.push({...page, slug: 'eveniment'}, {...page, slug: 'schita', published: false});
    catalog.products.push({slug: 'in-lucru', name: 'Model nou', published: false});
    content.serviceQuestions.service = Array.from({length: 12}, (_, i) => 'Întrebarea ' + (i + 1) + '?');
    content.about.photo = 'hero-mobil';
    navigation.links[2].label = 'Proiecte';
    navigation.links.splice(1, 0, {href: '/ro/eveniment/', label: 'Eveniment'});
    navigation.steps.push({name: 'Testăm', text: 'Probă de funcționare.'});
    seo.pages['/ro/eveniment/'] = {title: 'Ziua porților deschise', description: 'Vino la eveniment.'};
  });
  assert(changes.includes('content/pages/eveniment/title'));
  assert(changes.includes('catalog/products/in-lucru/published'));
  assert(changes.includes('content/serviceQuestions/service/11'));
  assert(changes.includes('navigation/links/order'));
});

test('add categories, subcategories, services, applications and products referencing registered media', () => {
  const result = review(({catalog, content, navigation, seo}) => {
    catalog.categories.unshift({slug: 'nou', name: 'Nou', description: 'Soluții.', image: 'hero',
      subcategories: [{slug: 'tavi', name: 'Tăvi'}], visibility: {gtin: false}});
    catalog.services.push({slug: 'consultanta', name: 'Consultanță', summary: 'Consiliere.', enabled: true});
    content.serviceQuestions.consultanta = ['Ce dorești să îmbunătățești?'];
    catalog.applications.push({...catalog.applications[0], slug: 'clinici', name: 'Clinici'});
    catalog.products.push({...product, slug: 'robot-nou', name: 'Robot nou', category: 'nou', subcategory: 'tavi',
      applications: ['clinici'], optional: {sku: {visible: false, value: 'MODEL-01'}},
      gallery: [{image: 'hero', label: 'În hol'}], specs: [{label: 'Viteză', value: '1,2 m/s'}]});
    catalog.products[0].optional.brand.visible = false;
    navigation.links.push({href: '/ro/roboti/robot-nou/', label: 'Robot nou'});
    seo.pages['/ro/servicii/consultanta/'] = {title: 'Consultanță'};
  });
  assert(result.includes('catalog/products/robot-nou/gallery/0/image'));
  assert(result.includes('catalog/products/model/optional/brand/visible'));
  assert(result.includes('catalog/categories/nou/subcategories/tavi/name'));
});

test('form guidance can change without altering recipients, submission modes or delivery', () => {
  assert.deepEqual(review(({content}) => { content.contact.hints.oferta = 'Ce model te interesează?'; }),
    ['content/contact/hints/oferta']);
  assert.throws(() => review(({content}) => { content.contact.hints.recipient = 'Altă destinație'; }));
  assert.throws(() => review(({content}) => { delete content.contact.hints.proiect; }));
});

test('ordinary Romanian copy and technical units remain valid, explicit prices do not', () => {
  for (const text of ['Încărcare / descărcare', 'Tensiune 12 V / 24 V', '5 m/s', 'Curățare.Începere',
    '10,1 inchi, 1 280 × 720 px', '50 m²/h', '80% în 1,5 ore']) {
    assert.doesNotThrow(() => review(({catalog}) => { catalog.products[0].summary = text; }));
  }
  for (const text of ['Costă 12 500 lei.', '1.000 RON', '200 €', 'EUR 120', 'Preț: 100', '$40']) {
    assert.throws(() => review(({content}) => { content.home.lead = text; }), /Prices/);
  }
  assert.throws(() => review(({catalog}) => {
    catalog.products[0].specs = [{label: 'Preț', value: '1200'}];
  }), /Prices/);
});

test('existing records and active URLs cannot be deleted, withdrawn, renamed or redirected', () => {
  for (const edit of [
    ({catalog}) => catalog.products.pop(), ({catalog}) => { catalog.products[0].slug = 'nou'; },
    ({content}) => content.pages.pop(), ({content}) => { content.pages[0].slug = 'nou'; },
    ({catalog}) => { catalog.products[0].published = false; },
    ({content}) => { content.pages[0].published = false; },
    ({catalog}) => { catalog.services[0].enabled = false; },
    ({content}) => { delete content.home.lead; }, ({catalog}) => catalog.applications.pop(),
    ({seo}) => { seo.redirects['/ro/alt/'] = '/ro/'; },
    ({catalog}) => catalog.products.push({...product, slug: 'vechi'}),
    ({navigation}) => navigation.links.pop()
  ]) assert.throws(() => review(edit));
});

test('rejects unknown references, hidden routes, forged approvals and technical changes', () => {
  for (const edit of [
    ({media}) => { media.hero.concept = false; },
    ({content}) => { content.about.photo = 'unregistered'; },
    ({catalog}) => { catalog.products[0].image = '../outside'; },
    ({catalog}) => { catalog.products[0].category = 'missing'; },
    ({catalog}) => { catalog.products[0].applications = ['unknown']; },
    ({catalog}) => { catalog.products[0].optional.gtin = {visible: true, value: '12345678'}; },
    ({catalog}) => { catalog.products[0].optional.installation = {confirmed: true, value: 'Simplu'}; },
    ({catalog}) => { catalog.products[0].manufacturerUrl = 'https://example.org/model'; },
    ({catalog}) => { catalog.products[0].pdf = {src: '/media/test.pdf', reviewed: true}; },
    ({catalog}) => { catalog.products[0].specs = [{label: 'SKU', value: 'ABCD'}]; },
    ({catalog}) => { catalog.demo = false; }, ({content}) => { content.demo = false; },
    ({content}) => { content.home.template = 'other'; },
    ({content}) => { content.contact.email = 'example@example.org'; },
    ({content}) => { content.legal.cookie.approved = true; },
    ({content}) => content.pages.push({...page, slug: 'admin'}),
    ({content}) => { content.serviceQuestions.fake = ['Test?']; },
    ({navigation}) => navigation.links.push({href: 'https://example.org', label: 'Extern'}),
    ({navigation}) => navigation.links.push({href: '/ro/absent/', label: 'Nimic'}),
    ({navigation}) => { navigation.links[0].onclick = 'run()'; },
    ({seo}) => { seo.pages['/ro/'].canonical = 'https://example.org'; },
    ({seo, content}) => {
      content.pages.push({...page, slug: 'draft', published: false});
      seo.pages['/ro/draft/'] = {title: 'În lucru'};
    }
  ]) assert.throws(() => review(edit));
});

test('safe JSON and typed text only, including nested fields and complete snapshots', () => {
  for (const suffix of ['<b>html</b>', 'javascript:alert(1)', 'example.com', '/other', 'www.example.org',
    'a@example.org', '&lt;link&gt;', '\u202e', '\u200b', '\0', 'api_key=abc', '-----BEGIN PRIVATE KEY-----']) {
    assert.throws(() => review(({content}) => { content.pages[0].sections[0].text += ' ' + suffix; }));
  }
  for (const malformed of [undefined, '{', 'x'.repeat(262145), source['src/data/content.json'].replace('{', '{\n  "demo": false,')]) {
    assert.throws(() => reviewClientFiles(source, {...source, 'src/data/content.json': malformed}));
  }
  assert.throws(() => reviewClientFiles(source, {...source, 'src/data/../code.mjs': 'test'}));
  assert.throws(() => reviewClientFiles({}, source));
});

const ids = ['a'.repeat(40), 'b'.repeat(40)];
const record = file => ':100644 100644 ' + ids.join(' ') + ' M\0' + file + '\0';
const file = 'src/data/content.json';
const raw = record('website/' + file);

test('Git object review uses the same policy with unchanged dependencies from the trusted base', () => {
  const candidate = structuredClone(base);
  candidate.content.home.lead = 'Prezentare.';
  const after = serialize(candidate);
  const lookup = id => (id === ids[0] ? source : after)[file];
  const result = reviewClientDiff(raw, lookup, path => source[path]);
  assert.deepEqual(result, ['content/home/lead']);
  assert.deepEqual(result, reviewClientFiles(source, after));
  assert.throws(() => reviewClientDiff(raw, lookup, () => undefined));
});

test('rejects unsafe Git paths, modes, operations and revisions before reading untrusted content', () => {
  let reads = 0;
  for (const diff of [
    '', raw.slice(0, -1), raw.replace(' M', ' D'), raw.replace(' M', ' A'), raw.replace(' M', ' R'),
    raw.replace('100644', '120000'), raw.replace('100644 100644', '100644 100755'), raw.replace('100644', '160000'),
    ...['.github/workflows/deploy.yml', 'ssh.env', 'website/src/data/../data/content.json',
      'website/src/data/Content.json', 'website/server/site.mjs', 'website/src/data/media.json'].map(record)
  ]) assert.throws(() => reviewClientDiff(diff, () => { reads++; }));
  assert.equal(reads, 0);
  assert.throws(() => reviewClientProposal(ids[0], '--help'), /SHA/);
});
