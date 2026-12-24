import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {reviewClientFiles, reviewClientProposal} from '../ops/client-policy.mjs';
import {dataFiles, editorContext, json, prepareProposal} from '../ops/editor-data.mjs';
import {snapshot, makePatch} from '../ops/editor.mjs';

const catalog = 'src/data/catalog.json';
const nav = 'src/data/navigation.json';
const seo = 'src/data/seo.json';
const target = {tip:'produs',actiune:'sterge',slug:'proba-retragere',nume:'Robot probă 110'};
const url = '/ro/roboti/proba-retragere/';
const alias = '/ro/roboti/proba-veche/';
const fallback = '/ro/roboti/';
const patch = (files, file, change) => {
  const data = JSON.parse(files[file]);
  change(data);
  return {...files, [file]:json(data)};
};
const base = snapshot();
const before = patch(patch(patch(base, catalog, data => {
  const robot = {slug:target.slug, name:target.nume, published:true, featured:true, category:data.categories[0].slug,
    type:'Robot de livrare', summary:'Model temporar.', image:'cap-robot'};
  data.products.push(robot, {...robot, slug:'proba-retragere-2', name:'Robot probă 110 Plus'},
    {slug:'ciorna-privata', name:'Ciornă', published:false});
}), seo, data => {
  data.pages[url] = {title:'Model de probă'};
  data.redirects[alias] = url;
}), nav, data => data.links.push({href:url,label:target.nume}));
const packet = {revizie:editorContext(before).revizie, sursa:'Mesaj de probă', rezumat:'Retragere', modificari:[target]};
const proposal = (input=packet) => prepareProposal(before, json(input));

test('one explicit product removal cleans its menu and SEO and keeps old addresses one hop from the catalog', () => {
  const {after, changes, removal, request} = proposal();
  assert.deepEqual(request,packet);
  assert.deepEqual(removal,{slug:target.slug,name:target.nume,url,redirect:fallback,aliases:[alias],menu:true,seo:true});
  assert.deepEqual(changes,['catalog/products/'+target.slug+'/delete']);
  assert.deepEqual(JSON.parse(after[catalog]).products,JSON.parse(before[catalog]).products.filter(row=>row.slug!==target.slug));
  assert.equal(after[nav].replaceAll('\r\n','\n'),base[nav].replaceAll('\r\n','\n'));
  assert.deepEqual(JSON.parse(after[seo]).pages,JSON.parse(base[seo]).pages);
  assert.deepEqual(JSON.parse(after[seo]).redirects,{...JSON.parse(base[seo]).redirects,[alias]:fallback,[url]:fallback});
  assert(!editorContext(after).produse.some(row=>row.slug===target.slug));
  assert.equal(after['src/data/media.json'],before['src/data/media.json']);
  assert.throws(()=>prepareProposal(after,json(packet)),/depășită/);
  assert.deepEqual(base,snapshot());
});

test('rejects stale, mixed, partial, hidden, mismatched and mass deletion instructions', () => {
  for (const change of [{nume:undefined}, {nume:'Robot probă 110 Plus'}, {slug:undefined},
    {slug:'proba-retragere-2'}, {slug:'ciorna-privata',nume:'Ciornă'}, {slug:'*'}, {slug:'../x'},
    {tip:'pagina'}, {campuri:{}}, {redirect:'/ro/'}, {nume:[target.nume]}, {approved:true}]) {
    assert.throws(()=>proposal({...packet,modificari:[{...target,...change}]}));
  }
  assert.throws(()=>proposal({...packet,modificari:[target,{...target,slug:'proba-retragere-2'}]}));
  assert.throws(()=>proposal({...packet,modificari:[target,{tip:'continut',actiune:'modifica',campuri:{services:'alt text'}}]}));
  assert.throws(()=>proposal({...packet,revizie:'0'.repeat(64)}));
  for (const attachment of [{pdf:{src:'/media/test.pdf',reviewed:true}}, {video:{src:'/media/test.mp4'}}]) {
    const linked = patch(before,catalog,data=>Object.assign(data.products.at(-3),attachment));
    assert.throws(()=>prepareProposal(linked,json({...packet,revizie:editorContext(linked).revizie})),/operator/);
  }
});

test('independent PR verification rejects deletion alone without required redirects or with any unrelated change', () => {
  const {after} = proposal();
  for (const altered of [
    {...before,[catalog]:after[catalog]}, {...after,[nav]:before[nav]}, {...after,[seo]:before[seo]},
    patch(after,seo,data=>{data.redirects[url]='/ro/';}),
    patch(after,seo,data=>{data.redirects[alias]=url;}),
    patch(after,seo,data=>{data.redirects['/ro/alta/']=fallback;}),
    patch(after,catalog,data=>{data.products.splice(-2,1);}),
    patch(after,catalog,data=>{data.products.at(-2).name='Substituit';}),
    patch(after,'src/data/content.json',data=>{data.home.lead='Modificare separată.';}),
    patch(after,nav,data=>{data.links[0].label='Acasă azi';})
  ]) assert.throws(()=>reviewClientFiles(before,altered));
});

test('a removal survives actual Git review and can be reversed byte-for-byte in an isolated checkout', t => {
  const workspace = mkdtempSync(join(tmpdir(),'magnum-removal-'));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  const cwd = join(workspace,'repo');
  mkdirSync(join(cwd,'website/src/data'),{recursive:true});
  const git = (...args) => execFileSync('git',['-c','core.autocrlf=false','-c','commit.gpgsign=false',
    '-c','user.name=Fixture','-c','user.email=test@example.invalid',...args],{cwd,encoding:'utf8'}).trim();
  git('init','-q');
  for (const file of dataFiles) writeFileSync(join(cwd,'website',file),before[file].replaceAll('\r\n','\n'));
  git('add','--','website/src/data');
  git('commit','-qm','Initial fixture');
  const start = git('rev-parse','HEAD');
  const {after,changes} = proposal();
  makePatch(workspace,before,after);
  const path = join(workspace,'content.patch');
  git('apply','--check',path);
  git('apply',path);
  git('commit','-qam','Proposed deletion');
  const end = git('rev-parse','HEAD');
  assert.deepEqual(reviewClientProposal(start,end,cwd),changes);
  git('apply','--reverse','--check',path);
  git('apply','--reverse',path);
  for (const file of dataFiles) assert.equal(readFileSync(join(cwd,'website',file),'utf8'),before[file].replaceAll('\r\n','\n'));
});
