import { readFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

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
