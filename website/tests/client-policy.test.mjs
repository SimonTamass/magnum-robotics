import assert from 'node:assert/strict';
import test from 'node:test';
import {reviewClientDiff, reviewClientProposal} from '../ops/client-policy.mjs';

// Independent of editable copy, including when a real field is already at its limit.
const content = {
  demo: true,
  home: {title: 'Roboți', lead: 'Alege robotul potrivit pentru un test.', directions: 'Sarcini', domains: 'Domenii', featured: 'Produse'},
  serviceQuestions: {consultanta: ['Ce activitate se repetă?', 'Unde lucrezi?']},
  about: {photoAlt: 'Un robot.'}, contact: {email: ''}, legal: {cookie: {approved: false}}
};
const catalog = {
  categories: ['livrare', 'curatenie', 'asistenta'].map(slug => ({slug, description: 'Descriere.'})),
  products: ['a', 'b'].map(slug => ({slug, summary: 'Rezumat.', published: true, specs: [{value: '1 kg'}]})),
  services: [{enabled: true}]
};
const format = value => JSON.stringify(value, null, 2) + '\n';
const ids = ['a', 'b', 'c', 'd'].map(char => char.repeat(40));
const record = (file, i = 0) => `:100644 100644 ${ids[i]} ${ids[i + 1]} M\0${file}\0`;
const page = record('website/src/data/content.json');
const products = record('website/src/data/catalog.json', 2);

function review(edit, serialize = format) {
  const c = structuredClone(content);
  const p = structuredClone(catalog);
  edit(c, p);
  const blobs = [format(content), serialize(c), format(catalog), format(p)];
  const raw = (blobs[0] !== blobs[1] ? page : '') + (blobs[2] !== blobs[3] ? products : '');
  return reviewClientDiff(raw, id => blobs[ids.indexOf(id)]);
}

test('a bounded Romanian text-only proposal can span both files', () => {
  const result = review((c, p) => {
    c.home.title = 'Roboți pentru\nspații de lucru';
    c.serviceQuestions.consultanta[0] = 'Ce sarcină durează cel mai mult?';
    c.about.photoAlt = 'Un robot de asistență într-un spațiu comercial.';
    p.products[0].summary += ' Alege traseul potrivit pentru un test.';
  });
  assert.deepEqual(result, ['content/home/title', 'content/serviceQuestions/consultanta/0',
    'content/about/photoAlt', 'catalog/products/0/summary']);
});

test('a client cannot delete, create, reorder or repurpose existing records', () => {
  for (const edit of [
    c => { delete c.home.lead; }, c => { c.home.extra = 'hello'; },
    c => { c.home.lead = []; }, c => { c.serviceQuestions.consultanta.reverse(); },
    (_, p) => p.products.pop(), (_, p) => p.products.reverse(), (_, p) => p.products.push({}),
    (_, p) => { p.products[0].slug = 'renamed'; },
    (_, p) => { p.products[0].published = false; },
    (_, p) => { p.products[0].specs[0].value = 'arbitrary'; },
    (_, p) => { p.services[0].enabled = false; },
    c => { c.home.lead += ' Text.'; c.demo = false; },
    c => { c.contact.email = 'example@example.org'; },
    c => { c.legal.cookie.approved = true; }
  ]) assert.throws(() => review(edit), /Protected|outside client|original positions/);
});

test('only clear, reviewable plain text is accepted', () => {
  for (const suffix of ['<b>html</b>', 'javascript:alert(1)', 'example.com', '/other', 'www.example.org',
    'a@example.org', '&lt;link&gt;', '\u202e', '\u200b', '\0', '\nText', 'x'.repeat(501)]) {
    assert.throws(() => review(c => { c.home.lead += suffix; }), /plain-text/);
  }
  for (const text of ['', ' ', '     ', 'ab', 'Scurt.']) {
    assert.throws(() => review(c => { c.home.lead = text; }), /plain-text/);
  }
  const update = c => { c.home.lead += ' Test.'; };
  assert.throws(() => review(update, c => format(c).replace('{', '{\n  "demo": false,')), /unique keys/);
  assert.throws(() => review(update, JSON.stringify), /two-space/);
  assert.throws(() => review(update, () => '{'), SyntaxError);
});

test('the eight-field limit is shared across the entire proposal', () => {
  const update = (c, p) => {
    for (const name of Object.keys(c.home)) c.home[name] += ' Test.';
    for (const cat of p.categories.slice(0, 3)) cat.description += ' Test.';
  };
  assert.equal(review(update).length, 8);
  assert.throws(() => review((c, p) => { update(c, p); p.products[0].summary += ' Test.'; }), /eight/);
});

test('rejects unsafe Git paths, modes, operations and revisions before looking up content', () => {
  let reads = 0;
  for (const raw of [
    '', page.slice(0, -1), page + products + page, page.replace(' M', ' D'),
    page.replace(' M', ' A'), page.replace(' M', ' R'), page.replace('100644', '120000'),
    page.replace('100644 100644', '100644 100755'), page.replace('100644', '160000'),
    ...['.github/workflows/deploy.yml', 'ssh.env', 'website/src/data/../data/content.json',
      'website/src/data/Content.json', 'website/server/site.mjs', 'website/src/data/seo.json'].map(path => record(path))
  ]) assert.throws(() => reviewClientDiff(raw, () => { reads++; }));
  assert.equal(reads, 0);
  assert.throws(() => reviewClientProposal(ids[0], '--help'), /SHA/);
});
