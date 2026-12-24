import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {accountAliases} from '../server/error-pages.mjs';
import {checkEditorialPages, checkSite, loadSite} from '../scripts/check-site.mjs';
import {publishedPages} from '../src/data/pages.ts';

const page = {
  slug: 'exemplu-editorial', title: 'Ziua porților deschise', lead: 'Descoperă modelele în showroom.',
  sections: [{heading: 'Vizita', text: 'Prima etapă este prezentarea.\nUrmează o probă.'}],
  published: true
};
const draft = {...page, slug: 'schita-editoriala', title: 'Titlu în lucru', published: false};
const navigation = {links: [], legal: [{slug: 'cookie'}, {slug: 'confidentialitate'}, {slug: 'date-legale'}]};
const seo = {pages: {}, redirects: {}};
const validate = pages => checkEditorialPages(pages, navigation, seo);

test('only published pages supply Romanian routes, footer links and metadata', async () => {
  const config = await loadSite();
  config.content.pages = [page, draft];
  config.navigation.links.push({href: '/ro/exemplu-editorial/', label: 'Vizite'});
  config.seo.pages['/ro/exemplu-editorial/'] = {description: 'Vezi programul vizitei.'};
  checkSite(config, {SITE_MODE: 'preview'});
  assert.deepEqual(publishedPages(config.content.pages), [{...page, href: '/ro/exemplu-editorial/'}]);
  assert.deepEqual(publishedPages([]), []);
});

test('reserve existing routes, legal documents, redirects and platform-specific names', () => {
  for (const slug of [...Object.keys(accountAliases),
    'index', '404', 'api', 'admin', 'healthz', 'ghid', 'compara', 'roboti', 'aplicatii',
    'servicii', 'despre-noi', 'contact', 'cookie', 'confidentialitate', 'date-legale', 'nul', 'com1',
    'lpt9', 'con', 'prn', 'aux', 'a--b', '../ro', 'x/y', 'x%2fy', 'Nou', 'șablon', '', 'a'.repeat(81)]) {
    assert.throws(() => validate([{...draft, slug}]), /slug|reserved/);
  }
  assert.throws(() => validate([page, {...draft, slug: page.slug}]), /reserved/);
  assert.throws(() => checkEditorialPages([page], navigation, {pages: {},
    redirects: {'/ro/exemplu-editorial/': '/ro/'}}), /reserved/);
});

test('unpublished paths cannot appear in menus, SEO overrides or redirect targets', () => {
  const href = '/ro/schita-editoriala/';
  assert.throws(() => checkEditorialPages([draft], {...navigation, links: [{href}]}, seo), /draft/);
  assert.throws(() => checkEditorialPages([draft], navigation, {...seo, pages: {[href]: {}}}), /draft/);
  assert.throws(() => checkEditorialPages([draft], navigation, {...seo, redirects: {'/ro/vechi/': href}}), /draft/);
});

test('both drafts and published records require bounded plain text and exactly the supported fields', () => {
  for (const pages of [undefined, {}, [null], Array(101).fill(page), [{slug: 'a'}]]) {
    assert.throws(() => validate(pages));
  }
  for (const change of [{extra: true}, {published: 'true'}, {title: ' '}, {title: 'x'.repeat(121)},
    {lead: 'x'.repeat(501)}, {title: 'Titlu\npe linii'}, {lead: 'Text\u202eascuns'},
    {lead: '</script><img src=x>'}, {sections: []}, {sections: Array(31).fill(page.sections[0])}]) {
    assert.throws(() => validate([{...draft, ...change}]));
  }
  for (const change of [{text: '<b>HTML</b>'}, {text: false}, {text: 'x'.repeat(5001)},
    {heading: 'x'.repeat(161)}, {heading: '\u0000'}, {href: '/ro/'}]) {
    assert.throws(() => validate([{...page, sections: [{...page.sections[0], ...change}]}]));
  }
});
