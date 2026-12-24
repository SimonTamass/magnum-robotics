import { parse } from 'parse5';
import { strict as assert } from 'node:assert';
import { readFile, readdir, rename, rmdir, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { checkSite, loadSite } from './check-site.mjs';
import { translations } from '../src/i18n/index.ts';
import { products, productPath, categories, applications, services } from '../src/data/site.ts';
import { guides } from '../src/data/advice.ts';
import { errorStatus, errorStatuses } from '../server/error-pages.mjs';

const root = fileURLToPath(new URL('../dist/',import.meta.url));
const config = await loadSite();
checkSite(config,process.env);
const mode = process.env.SITE_MODE || 'local';
const origin = new URL(process.env.SITE_URL || 'http://127.0.0.1:4321').origin;
const live = mode === 'production';
const editable = mode === 'local' || (mode === 'preview' && process.env.ADMIN_HOSTED === '1');
if (editable && mode === 'preview') assert(origin.startsWith('https://'), 'Hosted administration requires HTTPS');
const files = new Set();
const documents = new Map();
const urls = [];
const hashes = {};
const links = [];
const redirects = config.seo.redirects;
// Astro uses directories for ordinary routes. Keep all HTTP error documents
// beside 404.html so that a gateway can serve them even when Node is offline.
const output = new Set(await readdir(root));
for (const status of errorStatuses) {
  const code = String(status);
  if (output.has(code)) {
    assert(!output.has(code+'.html'), 'Duplicate error document '+code);
    await rename(join(root,code,'index.html'), join(root,code+'.html'));
    await rmdir(join(root,code));
  } else assert(output.has(code+'.html'), 'Missing error document '+code);
}
for (const entry of await readdir(root,{recursive:true,withFileTypes:true})) {
  assert(!entry.isSymbolicLink(),'Unexpected symlink in output');
  if (entry.isFile()) files.add('/'+relative(root,join(entry.parentPath,entry.name)).split(sep).join('/'));
}

function walk(root,fn) {
  if(root.tagName) fn(root.tagName,Object.fromEntries(root.attrs.map(({name,value})=>[name,value])),root);
  for (const child of root.childNodes ?? []) walk(child,fn);
}
function getText(node) {return node.childNodes?.map(x=>x.value ?? getText(x)).join('') || '';}
const productPages = new Set();
let localIntro;
const sources = new Map(products.filter(p => p.manufacturerUrl).map(p => [productPath(p.slug), p.manufacturerUrl]));
for (const file of [...files].sort()) {
  if(!file.endsWith('.html')) continue;
  const path = file.replace(/index\.html$/,'');
  const status = errorStatus(file);
  const source = sources.get(translations.pageAt(path)?.source ?? path);
  let sourceLinks = 0;
  const homepage = editable && path === '/ro/';
  const doc = parse(await readFile(join(root,file),'utf8'), {sourceCodeLocationInfo: homepage});
  const ids = new Set();
  const inline = new Set();
  const alternates = [];
  let title='', description='', canonical='', robots='', lang='', headings=0;
  walk(doc,(tag,a,node)=>{
    if (status) {
      if (tag==='script') assert(!a.src && a.type==='application/ld+json','Error pages must work without JavaScript');
      if (tag==='link') assert(a.rel!=='stylesheet','Error page styles must be inline');
    }
    if(a.id) {assert(!ids.has(a.id), 'Duplicate ID '+path+' '+a.id);ids.add(a.id);}
    if(tag==='h1') headings++;
    // Preserve the text slot, never the surrounding markup, for local admin edits.
    if(homepage && tag==='p' && a.class==='lead' && !localIntro && node.childNodes.length===1 &&
       node.childNodes[0].nodeName==='#text' && getText(node)===config.content.home.lead) {
      const {startOffset, endOffset} = node.childNodes[0].sourceCodeLocation;
      localIntro = {startOffset, endOffset, text:getText(node)};
    }
    if(tag==='html') lang=a.lang;
    if(tag==='title' && node.namespaceURI.includes('xhtml')) title=getText(node);
    if(tag==='meta' && a.name==='description') description=a.content;
    if(tag==='meta' && a.name==='robots') robots=a.content;
    if(tag==='link' && a.rel==='canonical') canonical=a.href;
    if(tag==='link' && a.rel==='alternate' && a.hreflang) alternates.push({hreflang:a.hreflang,href:a.href});
    if(tag==='img') assert(a.alt!==undefined && a.width && a.height && (a.src || a.id==='picked-image'),'Image metadata missing '+path);
    for(const attr of ['href','src','poster']) if(a[attr]) {
      // Only a deliberate link on this model's own page may leave the site. Assets stay local.
      if(tag==='a' && attr==='href' && a.href===source && a.rel==='noopener noreferrer') sourceLinks++;
      else links.push([path,a[attr]]);
    }
    if(a.srcset) for(const candidate of a.srcset.split(',')) links.push([path,candidate.trim().split(/\s/)[0]]);
    if(tag==='meta' && a.property==='og:image') links.push([path,a.content]);
    if(tag==='script' && !a.src) {
      const code=getText(node);
      inline.add("'sha256-"+createHash('sha256').update(code).digest('base64')+"'");
      if(a.type==='application/ld+json') {
        const data = JSON.parse(code);
        if(data['@type']==='Product') {
          assert(!productPages.has(path),'Duplicate product markup '+path);
          productPages.add(path);
          assert(data.url===origin+path && data.name && data.image && !data.offers, 'Invalid product data at '+path);
        }
      }
    }
  });
  assert.equal(sourceLinks, source ? 1 : 0, 'Manufacturer link mismatch '+path);
  assert(headings===1 && title.trim() && description.trim(), 'Missing metadata/H1 '+path);
  assert.equal(lang, translations.pageAt(path)?.locale ?? 'ro', 'Incorrect document language '+path);
  assert.deepEqual(alternates, translations.alternates(path==='/'?'/ro/':path, new URL(origin)), 'Incorrect language links '+path);
  const indexable = /^\/(?:ro|hu|en)\//.test(path);
  if(indexable) {
    assert(canonical===origin+path,'Incorrect canonical '+path+': '+canonical);
    urls.push(path);
  }
  if(status) assert(!canonical, 'The error page must not have a canonical URL');
  assert(robots.includes('noindex') === !(live && indexable),'Unexpected indexing policy '+path);
  hashes[file]=Array.from(inline);
  documents.set(path,ids);
}
for (const page of Object.keys(config.seo.pages)) assert(documents.has(page),'Stale SEO path '+page);
for (const [from,to] of Object.entries(redirects)) assert(!documents.has(from) && documents.has(to),'Bad redirect '+from);
for (const [path,href] of links) {
  const ref = new URL(href,origin+path);
  if(['tel:','mailto:'].includes(ref.protocol)) continue;
  assert(ref.origin===origin && !ref.username && !ref.password, 'External asset or invalid link '+href+' from '+path);
  assert(documents.has(ref.pathname) || files.has(ref.pathname),'Broken link '+href+' from '+path);
  if(ref.hash && documents.has(ref.pathname)) assert(documents.get(ref.pathname).has(decodeURIComponent(ref.hash.slice(1))), 'Broken anchor '+href+' from '+path);
}
const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json',import.meta.url),'utf8'));
const expectedProducts = catalog.products.filter(item=>item.published).flatMap(item=>{
  const source='/ro/roboti/'+item.slug+'/';
  return [...new Set([source, ...translations.variants(source).map(page=>page.href)])];
});
assert.deepEqual([...productPages].sort(),expectedProducts.sort(),'Product schema routes');
for (const product of catalog.products) assert.equal(documents.has('/ro/roboti/'+product.slug+'/'), product.published,'Unexpected publication state: '+product.slug);
const sitemap='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
  urls.map(path=>'  <url><loc>'+origin+path+'</loc></url>').join('\n')+'\n</urlset>\n';
await writeFile(join(root,'sitemap.xml'),sitemap);
await writeFile(join(root,'robots.txt'),live ? 'User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: '+origin+'/sitemap.xml\n' : 'User-agent: *\nDisallow: /\n');
const local = editable ? {
  intro: localIntro,
  // Only public copy goes into the private editorial index. Never copy raw
  // product records, optional identifiers, unpublished items or media URLs.
  editor: {
    products: products.map(({slug,name,type,category,subcategory,applications,summary,description,features,benefits,specs,
      variants,accessories,configurations,gallery})=>({
      slug,name,type,category,subcategory,applications,summary,description,features,benefits,specs,variants,accessories,configurations,
      gallery:gallery.map(({label})=>label),guide:Object.hasOwn(guides,slug)?guides[slug]:undefined
    })),
    categories: categories.map(({slug,name,description,subcategories})=>({slug,name,description,
      children:subcategories?.map(({slug,name})=>({slug,name}))})),
    applications: applications.filter(a=>a.enabled!==false && a.published!==false)
      .map(({slug,name,summary,problem,benefits})=>({slug,name,summary,problem,benefits})),
    services: services.map(({slug,name,summary})=>({slug,name,summary})),
    links:config.navigation.links.map(({href,label})=>({href,label})),
    hints:config.content.contact.hints
  },
  products: products.map(({slug,name,type,image})=>({slug,name,type,image})),
  applications: catalog.applications.filter(a=>a.enabled!==false && a.published!==false).map(({slug,name})=>({slug,name}))
} : undefined;
await writeFile(join(root,'.release.json'),JSON.stringify({mode,origin,hashes,redirects,analytics:live && !!process.env.PUBLIC_CF_ANALYTICS_TOKEN,local}));
console.log('Verified '+documents.size+' HTML documents, '+productPages.size+' product pages, '+links.length+' internal references and '+urls.length+' sitemap entries.');
