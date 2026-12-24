import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { configuredTranslations, localizedSpecLabel, translationIndex } from '../src/i18n/index.ts';
import catalog from '../src/data/catalog.json' with {type:'json'};
import examples from '../src/i18n/examples.json' with {type:'json'};
import pages from '../src/i18n/pages.json' with {type:'json'};

const origin = new URL('https://magnum.example');
const example = {locale:'hu', source:'/ro/', slug:'', published:true, title:'Kezdőlap', description:'Helyi próba'};

test('an empty translation list adds no routes and examples are local only', () => {
  assert.deepEqual(translationIndex([]).routes, []);
  for (const mode of ['production', 'preview']) {
    assert.throws(() => configuredTranslations({SITE_MODE:mode, I18N_EXAMPLES:'1'}), /local mode/);
  }
});

test('local product examples follow publication while real translations reject missing sources', () => {
  const env = {SITE_MODE:'local', I18N_EXAMPLES:'1'};
  if (pages.length) return assert.throws(() => configuredTranslations(env), /empty translation list/);
  const local = configuredTranslations(env);
  for (const page of examples.filter(item => /^\/ro\/roboti\/[a-z0-9-]+\/$/.test(item.source))) {
    const product = catalog.products.find(item => '/ro/roboti/'+item.slug+'/' === page.source);
    const href = '/'+page.locale+'/'+page.slug+'/';
    assert.equal(local.pageAt(href)?.source, product?.published && page.published ? page.source : undefined);
    if (!product) assert.throws(() => translationIndex([page]), /Unknown Romanian source/);
  }
});

test('localized links preserve the public URL parameters and fall back to Romanian', () => {
  const translated = translationIndex([example, {
    ...example, source:'/ro/contact/', slug:'kapcsolat', title:'Kapcsolat'
  }, {
    ...example, source:'/ro/roboti/', slug:'robots', locale:'en', published:false
  }]);
  assert.equal(translated.pageAt('/hu/').source, '/ro/');
  assert.equal(translated.link('/ro/contact/?tip=oferta&produs=demo#inquiry', 'hu', '').href,
    '/hu/kapcsolat/?tip=oferta&produs=demo#inquiry');
  assert.deepEqual(translated.link('/ro/roboti/?q=robot', 'hu', ''), {
    href:'/ro/roboti/?q=robot', label:'Robotok', fallback:true
  });
  assert.equal(translated.pageAt('/en/robots/'), undefined);
  assert.deepEqual(translated.alternates('/hu/', origin), [
    {hreflang:'ro', href:'https://magnum.example/ro/'},
    {hreflang:'hu', href:'https://magnum.example/hu/'},
    {hreflang:'x-default', href:'https://magnum.example/ro/'}
  ]);
});

test('duplicate languages, duplicate paths and reserved path segments are rejected', () => {
  assert.throws(() => translationIndex([example, {...example, slug:'other-home'}]), /Duplicate language/);
  assert.throws(() => translationIndex([
    {...example, slug:'shared'}, {...example, slug:'shared', source:'/ro/contact/'}
  ]), /Duplicate translation URL/);
  assert.throws(() => translationIndex([{...example, slug:'nested/404'}]), /Invalid translation slug/);
  assert.throws(() => translationIndex([{...example, source:'/ro/unknown/'}]), /Unknown Romanian source/);
  assert.equal(translationIndex([{...example, slug:'model-x404'}]).pageAt('/hu/model-x404/').locale,'hu');
});

test('translated specification labels use the shared visibility rules', () => {
  assert.equal(localizedSpecLabel('Mediu de lucru', () => 'Munkakörnyezet'), 'Munkakörnyezet');
  assert.throws(() => localizedSpecLabel('Mediu de lucru', () => 'Belső kód'), /dedicated visibility field/);
  assert.throws(() => localizedSpecLabel('Mediu de lucru', () => 'EAN'), /dedicated visibility field/);
});
