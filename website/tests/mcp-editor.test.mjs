import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {compileEditor} from '../server/admin/editor.mjs';
import {archive} from '../server/admin/archive.mjs';

const path='/ro/roboti/test/index.html';
const catalog='/ro/roboti/index.html';
const guide='/ro/ghid/index.html';
const product={slug:'test',name:'Model',type:'Autonom',features:['Transport'],specs:[{label:'Tăvi',value:'3 tăvi'}],
  gallery:['Tăvi'],applications:[]};
const local={products:[product],applications:[],editor:{products:[product,
  {...product,slug:'test2',name:'Al doilea',specs:[],gallery:[]}],applications:[]}};
const code=JSON.stringify({'@type':'Product',name:product.name,additionalProperty:[{name:'Tăvi',value:'3 tăvi'}]});
const hash=s=>"'sha256-"+createHash('sha256').update(s).digest('base64')+"'";
const html='<title>Model</title><script type="application/ld+json">'+code+'</script><main><h1>Model</h1>'+
  '<label><span>Tăvi</span></label><table class="specs"><tr><th>Tăvi</th><td>3 tăvi</td></tr></table>'+
  '<a href="/ro/contact/">Ofertă</a></main>';
const files=new Map(Object.entries({
  [path]:html,[guide]:'<main><article data-product="test"><dl><div><dt>Tăvi</dt><dd>3 tăvi</dd></div></dl></article></main>',
  [catalog]:'<main><select name="functie"><option value="">Toate</option><option value="Transport">Transport</option></select>'+
    '<article data-model="test" data-functie="Transport" data-q="Model Autonom Transport Tăvi 3 tăvi"><h2>Model</h2></article></main>',
  '/ro/index.html':'<main><p>Acasă</p></main>', '/404.html':'<main><h1>Pagina lipsește</h1></main>'
}).map(([k,v])=>[k,Buffer.from(v)]));
const compile=compileEditor(local,files);
const edit=(key,value)=>({id:'product:test:'+key,value});

test('Shared fields update search, filter options, guide, data and JSON-LD script policy together',()=>{
  const changes=[edit('name','Nou & bun'),edit('specs.0.label','Suporturi'),edit('features.0','Livrare "A"')];
  const result=compile(compile({}).edit(changes)).render();
  const doc=result.changed.get(path);
  const updated=doc.bytes.toString();
  const json=updated.match(/<script[^>]*>(.*?)<\/script>/)[1];
  assert.equal(JSON.parse(json).name,'Nou & bun');
  assert.equal(JSON.parse(json).additionalProperty[0].name,'Suporturi');
  assert.equal(doc.hashes.get(hash(code)),hash(json));
  assert.match(updated,/<span>Tăvi<\/span>/);
  assert.match(updated,/<th>Suporturi<\/th>/);
  assert.match(updated,/<h1>Nou &amp; bun<\/h1>/);
  assert.match(result.changed.get(guide).bytes.toString(),/<dt>Suporturi<\/dt>/);
  const filters=result.changed.get(catalog).bytes.toString();
  assert.match(filters,/value="Livrare &quot;A&quot;"/);
  assert.match(filters,/value="Transport"/);
  assert.match(filters,/data-q="Nou &amp; bun Autonom Livrare &quot;A&quot; Suporturi 3 tăvi"/);
  assert.equal(result.products[0].name,'Nou & bun');
  assert.equal(compile({}).render().changed.size,0);
});

test('A gallery caption cannot change an identically named specification or unrelated page',()=>{
  const changes=[edit('gallery.0','Tăvi noi')];
  const {changed}=compile(compile({}).edit(changes)).render();
  assert.deepEqual([...changed.keys()],[path]);
  assert.match(changed.get(path).bytes.toString(),/<span>Tăvi noi<\/span>.*<th>Tăvi<\/th>/);
});

test('Public text edits cannot change links, prices, protected identifiers or the document structure',()=>{
  const editor=compile({});
  for(const entry of [edit('slug','nou'),edit('name','<b>Nou</b>'),edit('name','120 RON'),
    edit('name','/ro/contact/'),edit('specs.0.label','Cod intern'),edit('name','Exemplu\ntext')])
    assert.throws(()=>editor.edit([entry]));
  assert.throws(()=>editor.edit([edit('type','Nou'),edit('type','Alt tip')]));
  assert.throws(()=>editor.getItem({id:'product:ascuns'}));
  assert.equal(editor.render().changed.size,0);
});

test('Content survives reopen and unchanged builds, while source conflicts and restores use the correct bytes',t=>{
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../server/admin/schema.sql',import.meta.url),'utf8'));
  const root=mkdtempSync(join(tmpdir(),'editor-'));
  t.after(()=>{db.close();rmSync(root,{recursive:true,force:true});});
  const release={local,hashes:{[path]:[hash(code)]}};
  const disk=new Map([...files].map(([key,data],i)=>{
    const file=join(root,String(i));
    writeFileSync(file,data);
    return [key,{disk:file}];
  }));
  const open=()=>archive(db,()=>false,release);
  const a=open(),before=a.capture({release,files:disk});
  const after=a.save(before,a.load(before).editor.edit([edit('name','Primul model')]));
  const b=open();
  const active=b.load(after);
  assert.equal(active.catalog.product.get('test'),'Primul model');
  assert.notDeepEqual(active.release.hashes[path],release.hashes[path]);
  const next=b.carry(after,b.capture({release:{...release,revision:2},files:disk}));
  assert.equal(next.contentVersion,after.contentVersion);
  assert.equal(b.load(next).catalog.product.get('test'),'Primul model');
  const changed=structuredClone(release);
  changed.local.editor.products[0].name='Nume diferit';
  writeFileSync(disk.get(path).disk,html.replaceAll('Model','Nume diferit'));
  const conflict=b.carry(next,b.capture({release:changed,files:disk}));
  assert.equal(conflict.contentVersion,undefined);
  assert.equal(b.load(conflict).catalog.product.get('test'),'Nume diferit');
  assert.equal(b.load(before).files.get(path).bytes.toString(),html);
  assert.equal(b.load(after).catalog.product.get('test'),'Primul model');
  assert.equal(b.diff(after,before)[0].after,'Model');
});
