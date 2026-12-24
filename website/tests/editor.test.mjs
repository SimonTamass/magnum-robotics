import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {editorContext, json, prepareProposal} from '../ops/editor-data.mjs';
import {snapshot, makePatch, exportKit} from '../ops/editor.mjs';

const base = snapshot();
const context = editorContext(base);
const file = 'src/data/content.json';
const models = 'src/data/catalog.json';
const page = {tip:'pagina', actiune:'creeaza', slug:'exemplu-vizita', campuri:{
  title:'Vizita la atelier',lead:'Cum pregătim demonstrația?',published:true,
  sections:[{heading:'Traseul',text:'Stabilim opririle.\nVerificăm accesul.'}]}};
const draft = {tip:'produs',actiune:'creeaza',slug:'robot-proba',campuri:{name:'Robot de probă'}};
const product = {...draft,campuri:{...draft.campuri, published:true,category:'livrare',
  type:'Robot de livrare',summary:'Model pentru demonstrație.',image:'cap-robot'}};
const seo = {tip:'seo',actiune:'modifica',cale:'/ro/exemplu-vizita/',campuri:{title:'Demonstrație în atelier'}};
const payload = (modificari, ctx=context) => ({revizie:ctx.revizie,sursa:'Test',rezumat:'Exemplu',modificari});
const run = (...items) => prepareProposal(base, json(payload(items)));
const temp = t => {
  const folder = mkdtempSync(join(tmpdir(), 'editor-test-'));
  t.after(() => rmSync(folder, {recursive:true,force:true}));
  return folder;
};

test('a chat can create an SEO page, link it, prepare a draft and finish the product in the same request', () => {
  const nav = {tip:'meniu',actiune:'modifica',campuri:{links:[...context.meniu.links,{href:seo.cale,label:'Vizită'}]}};
  const first = run(page, seo, draft, nav);
  assert.deepEqual(first.drafts,[{tip:'produs',slug:draft.slug}]);
  assert.equal(editorContext(first.after).produse.some(p=>p.slug===draft.slug),false);
  const next = run(page,seo,product,nav);
  const ctx = editorContext(next.after);
  assert.equal(ctx.produse.find(p=>p.slug===product.slug).featured,false);
  assert.equal(ctx.pagini.at(-1).title,page.campuri.title);
  assert.deepEqual(ctx.seo[seo.cale],seo.campuri);
  assert.deepEqual(next.drafts,[]);
  assert.deepEqual(base,snapshot());
  assert.throws(()=>prepareProposal(next.after,json(payload([draft]))),/depășită/);
  const correction = prepareProposal(next.after,json(payload([
    {tip:'pagina',actiune:'modifica',slug:page.slug,campuri:{title:'Vizite'}},
    {tip:'produs',actiune:'modifica',slug:product.slug,campuri:{summary:'Prezentare actualizată.'}},
    {tip:'continut',actiune:'modifica',campuri:{contact:{lead:'Programează o vizită.',hints:{oferta:'Alege un robot.'}}}}
  ],ctx)));
  const updated = editorContext(correction.after);
  assert.deepEqual(correction.request.modificari[2].campuri.contact.hints,{oferta:'Alege un robot.'});
  assert.equal(updated.pagini.at(-1).title,'Vizite');
  assert.deepEqual(updated.pagini.at(-1).sections,page.campuri.sections);
  assert.equal(updated.produse.at(-1).summary,'Prezentare actualizată.');
  assert.equal(updated.continut.contact.lead,'Programează o vizită.');
  assert.equal(updated.continut.contact.hints.oferta,'Alege un robot.');
  assert.equal(updated.continut.contact.hints.proiect,context.continut.contact.hints.proiect);
  assert.equal(JSON.parse(correction.after[file]).contact.email,JSON.parse(base[file]).contact.email);
});

test('rejects ambiguous records, unknown instructions, deletion, dangerous fields, invalid destinations and hidden targets', () => {
  for (const bad of [[page,page], [{...draft,actiune:'sterge'}], [{...draft,slug:'../x'}],
    [{...draft,actiune:'modifica'}], [{...draft,campuri:{...draft.campuri,published:true}}],
    [{...page,slug:'contact'}], [{...page,campuri:{...page.campuri,lead:'<script>'}}],
    [{...draft,campuri:{...draft.campuri,optional:{}}}], [{...draft,cale:'../x'}],
    [{tip:'continut',actiune:'modifica',campuri:{pages:[]}}], [{tip:'meniu',actiune:'modifica',campuri:{links:[]}}],
    [{...page,campuri:{...page.campuri,published:false}},seo],
    [{tip:'continut',actiune:'modifica',campuri:{contact:{email:'other@example.invalid'}}}],
    [{...draft,tip:'constructor'}], [{...draft,tip:['produs']}], [{...draft,tip:'cod'}]]) {
    assert.throws(()=>run(...bad));
  }
  for (const invalid of ['{','a'.repeat(262145),'{"__proto__":{}}',
    json({...payload([page]),approved:true}),json(payload([]))]) {
    assert.throws(()=>prepareProposal(base, invalid));
  }
  const hidden = run(draft).after;
  assert.throws(()=>prepareProposal(hidden, json(payload([{...product,actiune:'modifica'}],editorContext(hidden)))));
  assert.deepEqual(base,snapshot());
});

test('duplicate JSON keys cannot change the interpretation of a proposal', () => {
  const repeated = json(payload([page])).replace('"published": true','"publi\\u0073hed": false, "published": true');
  assert.throws(()=>prepareProposal(base,repeated),/duplicat/);
});

test('client kit excludes private data, embeds exact context, preserves CSP digests and never overwrites a proposal', t => {
  const kit = join(temp(t),'client');
  const files = run({...draft,campuri:{name:'Private-sentinel'}}).after;
  const catalog = JSON.parse(files[models]);
  catalog.products[0].optional = {sku:{value:'Internal-sentinel',visible:false}};
  files[models] = json(catalog);
  const content = JSON.parse(files[file]);
  content.contact.phone = 'Contact-sentinel';
  files[file] = json(content);
  exportKit(files,kit);
  assert.throws(()=>exportKit(files,kit),/EEXIST/);
  assert.equal(readdirSync(kit,{recursive:true}).length,8);
  const raw = readFileSync(join(kit,'context.json'),'utf8');
  assert.doesNotMatch(raw,/sentinel|manufacturerUrl|optional|visibility|"legal"|\.env/i);
  const html = readFileSync(join(kit,'previzualizare.html'),'utf8');
  assert(html.includes(Buffer.from(JSON.stringify(JSON.parse(raw))).toString('base64')));
  for (const tag of ['script','style']) {
    const code = html.replaceAll('\r\n','\n').split('<'+tag+'>')[1].split('</'+tag+'>')[0];
    assert(html.includes("'sha256-"+createHash('sha256').update(code).digest('base64')+"'"));
  }
});

test('review patch contains only the changed website JSON paths, with no staging prefixes', t => {
  const patch = makePatch(temp(t),base,run(page,product).after);
  assert.deepEqual(patch.match(/^diff --git .+$/gm),[models,file].map(f=>'diff --git a/website/'+f+' b/website/'+f));
  assert.equal(patch.match(/^\+\+\+ b\/website\//gm).length,2);
  assert.equal(patch.match(/^--- a\/website\//gm).length,2);
});
