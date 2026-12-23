import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { normalizeSearch, matchesSearch, searchTerms } from '../src/data/search.ts';
import { catalogIndex, products } from '../src/data/site.ts';

test('Romanian search recognizes phrases, accents and complete quantities', () => {
  const index = normalizeSearch('Robot autonom pentru curățenie. 1 000 m²/h, 20,43 kg, 300 mm, 60 cm');
  for (const term of ['robot de curatenie','robot pentru curățenie','roboți de curățenie','1 000 m²/h','20.43kg','60cm']) {
    assert(matchesSearch(index,searchTerms(term)),term);
  }
  for (const term of ['300 kg','43 kg','0 cm','robot de livrare']) {
    assert(!matchesSearch(index,searchTerms(term)),term);
  }
});

test('Editorial aliases find the corresponding public entries', () => {
  for (const [slug,alias] of [['luckibot','ospatar'],['cleanibot-m1','mop'],['greetingbot-ad','reclama'],['carrybot-ad150','150 kg']]) {
    const item = products.find(p => p.slug === slug);
    assert(item, slug);
    assert(matchesSearch(normalizeSearch(catalogIndex(item,'ro')),searchTerms(alias)));
  }
});
