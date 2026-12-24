import { readFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export function checkEditorialPages(pages, navigation, seo) {
  assert(Array.isArray(pages) && pages.length <= 100, 'Expected an array of at most 100 editorial pages');
  // The trusted content validator runs in a sparse checkout without server code.
  const taken = new Set(['login','register','autentificare','inregistrare','signin','signup','sign-in','sign-up',
    'index', '404', 'api', 'admin', 'healthz', 'ghid', 'compara', 'roboti',
    'aplicatii', 'servicii', 'despre-noi', 'contact', ...navigation.legal.map(page => page.slug)]);
  const links = new Set(navigation.links.map(link => link.href));
  const destinations = new Set(Object.values(seo.redirects));
  function record(value, fields) {
    assert(value && typeof value === 'object' && !Array.isArray(value) &&
      Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field)),
      'Unexpected or missing editorial page fields');
  }
  function plain(value, limit, multiline = false) {
    assert(typeof value === 'string' && value.length > 0 && value.length <= limit && value.trim() === value &&
      !/[<>\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(multiline ? value.replaceAll('\n', '') : value),
      'Expected plain editorial page text');
  }
  for (const page of pages) {
    record(page, ['slug', 'title', 'lead', 'sections', 'published']);
    const {slug} = page;
    assert(typeof slug === 'string' && slug.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) &&
      !/^(?:con|prn|aux|nul|com\d|lpt\d)$/.test(slug), 'Invalid editorial page slug');
    const href = '/ro/' + slug + '/';
    assert(!taken.has(slug) && !Object.hasOwn(seo.redirects, href), 'Duplicate or reserved editorial page URL');
    taken.add(slug);
    assert(typeof page.published === 'boolean', 'Expected editorial page publication flag');
    if (!page.published) {
      assert(!links.has(href) && !Object.hasOwn(seo.pages, href) && !destinations.has(href),
        'Remove menu, SEO and redirect references to draft editorial pages');
    }
    plain(page.title, 120);
    plain(page.lead, 500);
    assert(Array.isArray(page.sections) && page.sections.length >= 1 && page.sections.length <= 30,
      'Expected 1 to 30 editorial sections');
    for (const section of page.sections) {
      record(section, ['heading', 'text']);
      plain(section.heading, 160);
      plain(section.text, 5000, true);
    }
  }
}

export function checkSite({ content, navigation, seo, media }, env) {
  const mode = env.SITE_MODE || 'local';
  assert(['local','preview','production'].includes(mode), 'Invalid SITE_MODE');
  const live = mode === 'production';
  const site = new URL(env.SITE_URL || 'http://127.0.0.1:4321');
  assert(['http:', 'https:'].includes(site.protocol) && site.href === site.origin+'/', 'Expected a bare site origin');
  if (live) assert(site.protocol === 'https:' && !/^(?:localhost|127\.|\[|.*\.(?:invalid|localhost|test|example)$)/.test(site.hostname), 'Production requires a real HTTPS SITE_URL');
  if (env.PUBLIC_CF_ANALYTICS_TOKEN) assert(/^[a-f0-9]{32}$/i.test(env.PUBLIC_CF_ANALYTICS_TOKEN), 'Cloudflare Web Analytics token invalid');
  function text(value, name, limit=500) {
    assert(typeof value === 'string' && value.trim().length && value.length <= limit, 'Invalid '+name);
  }
  const route = s => /^\/ro\/(?:[a-z0-9-]+\/)*$/.test(s);
  checkEditorialPages(content.pages, navigation, seo);
  for (const field of ['title','lead','directions','domains','featured']) text(content.home[field], 'home.'+field);
  for (const key of ['services','applications']) text(content[key],key);
  for (const key of ['lead','body']) text(content.about[key],'about.'+key,3000);
  assert(Object.hasOwn(media,content.about.photo),'Missing about image');
  // These assets are used by the layout even when no product links to them.
  for (const id of ['cap-robot','lume-toate']) assert(Object.hasOwn(media,id),'Missing layout image '+id);
  if (live) {
    for (const [id, info] of Object.entries(media)) {
      if (id === 'cap-robot' || id.startsWith('lume-') || (id === 'robot-livrare' && info.cutout)) {
        assert.equal(info.concept, false, 'Replace concept layout image '+id);
      }
    }
  }
  for (const q of Object.values(content.serviceQuestions)) {
    assert(Array.isArray(q) && q.length>0);
    q.forEach(question=>text(question,'service question'));
  }
  const c = content.contact;
  text(c.lead,'contact lead');
  const modes = ['contact','demonstratie','oferta','proiect'];
  assert.deepEqual(Object.keys(c.hints).sort(), modes, 'Expected one help text for each form mode');
  for (const key of modes) text(c.hints[key], 'contact.hints.' + key, 250);
  if(live || c.email) assert(/^[^\s@<>?&]+@[^\s@<>?&]+\.[a-z]{2,}$/i.test(c.email),'Invalid contact email');
  if(live || c.phone) assert(/^\+?[0-9 ().-]{7,30}$/.test(c.phone),'Invalid phone');
  if(live) {
    assert.equal(content.demo,false,'Replace demo copy before any production build');
    text(c.address,'address');
    text(content.about.photoAlt,'about photo alt text');
    assert.equal(media[content.about.photo].concept, false, 'Replace concept about image');
  }
  assert.equal(typeof content.demo,'boolean');
  const urls = navigation.links.map(link=>link.href);
  for (const url of ['/ro/','/ro/roboti/','/ro/aplicatii/','/ro/servicii/','/ro/despre-noi/','/ro/contact/']) assert(urls.includes(url),'Missing '+url);
  assert(urls[0]==='/ro/' && new Set(urls).size===urls.length,'Acasă must be first, duplicate links not allowed');
  for (const item of navigation.links) { assert(route(item.href)); text(item.label,'menu',60); }
  for (const step of navigation.steps) {text(step.name,'step title'); text(step.text,'step text');}
  assert.deepEqual(navigation.legal.map(d=>d.slug).sort(), ['confidentialitate','cookie','date-legale']);
  for (const entry of navigation.legal) {
    text(entry.name,'legal title'); text(entry.scope,'legal scope');
    const doc = content.legal[entry.slug];
    assert.equal(typeof doc.approved,'boolean');
    if(live) assert.equal(doc.approved,true,'Missing approval for '+entry.slug);
    if(doc.approved) {
      text(doc.intro,entry.slug);
      assert(/^\d{4}-\d{2}-\d{2}$/.test(doc.updated) && new Date(doc.updated).toISOString().startsWith(doc.updated));
      assert(Array.isArray(doc.sections) && doc.sections.length>0, 'Missing legal text for '+entry.slug);
      doc.sections.forEach(section=>{text(section.heading,'heading');text(section.text,'body',20000);});
    }
  }
  for (const [url,fields] of Object.entries(seo.pages)) {
    assert(route(url), 'Invalid SEO path '+url);
    if('title' in fields) text(fields.title,'SEO title',140);
    if('description' in fields) text(fields.description,'SEO description',500);
  }
  for (const [from,to] of Object.entries(seo.redirects)) {
    assert(/^\/(?:[a-z0-9-]+\/)+$/.test(from) && !/^\/(?:api|healthz|_astro|img)\//.test(from) && route(to) && !(to in seo.redirects),'Invalid redirect '+from);
  }
}
export async function loadSite() {
  const entries = await Promise.all(['content','navigation','seo','media'].map(async name=>
    [name, JSON.parse(await readFile(new URL('../src/data/'+name+'.json',import.meta.url),'utf8'))]));
  return Object.fromEntries(entries);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  checkSite(await loadSite(),process.env);
  console.log('Site content, navigation and SEO configuration checked.');
}
