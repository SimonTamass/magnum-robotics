import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { brotliCompressSync } from 'node:zlib';
import {compileEditor} from './editor.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');
const homepage = '/ro/index.html';

export function archive(db, compressible, initial) {
  function manifest(build) {
    const row = db.prepare('SELECT manifest FROM builds WHERE digest=?').get(build);
    if (!row || digest(row.manifest) !== build) throw new Error('Invalid site manifest');
    return JSON.parse(row.manifest);
  }

  function capture({release, files}) {
    const insert = db.prepare('INSERT OR IGNORE INTO assets VALUES (?,?)');
    const entries = {};
    for (const url of [...files.keys()].sort()) {
      const bytes = readFileSync(files.get(url).disk);
      entries[url] = digest(bytes);
      insert.run(entries[url], bytes);
    }
    const json = JSON.stringify({release, entries});
    const build = digest(json);
    db.prepare('INSERT OR IGNORE INTO builds VALUES (?,?)').run(build, json);
    return {
      build, intro: release.local.intro?.text ?? null,
      pages: Object.keys(entries).filter(path => /^\/(ro|hu|en)\/.*index\.html$/.test(path)).length,
      products: release.local.products.length
    };
  }

  function stored(snapshot) {
    if (!snapshot?.contentVersion) return {};
    const row=db.prepare('SELECT fields FROM content_snapshots WHERE digest=?').get(snapshot.contentVersion);
    if (!row || digest(row.fields)!==snapshot.contentVersion) throw Error('Invalid content snapshot');
    return JSON.parse(row.fields);
  }

  function save(before,{intro,content}) {
    const after={...before,intro};
    delete after.contentVersion;
    if (Object.keys(content).length) {
      const fields=JSON.stringify(Object.fromEntries(Object.entries(content).sort(([a],[b])=>a<b?-1:1)));
      after.contentVersion=digest(fields);
      db.prepare('INSERT OR IGNORE INTO content_snapshots(digest,fields) VALUES(?,?)').run(after.contentVersion,fields);
    }
    return after;
  }

  function diff(before,after) {
    const a=stored(before),b=stored(after),edits=[];
    for (const id of new Set([...Object.keys(a),...Object.keys(b)])) {
      const {group,path,paths,label,base}=b[id]||a[id];
      const old=a[id]?.value??base, value=b[id]?.value??base;
      if(old!==value) edits.push({id,group,label,path,paths,before:old,after:value});
    }
    if (before && before.intro!==after.intro)
      edits.push({id:'page:/ro/:intro',group:'Acasă',path:'/ro/',paths:['/ro/'],label:'Introducere',before:before.intro,after:after.intro});
    return edits;
  }

  function changes(before, after) {
    if (!before) return null;
    const paths=new Set(diff(before,after).flatMap(edit=>edit.paths));
    if(before.build!==after.build) {
      const a=manifest(before.build).entries,b=manifest(after.build).entries;
      for(const path of new Set([...Object.keys(a),...Object.keys(b)]))
        if(a[path]!==b[path]) paths.add(path.replace(/index\.html$/,''));
    }
    return [...paths];
  }

  // The parsed template and field locations can be reused only for exactly
  // the same build. Always render from pristine bytes, including on restore.
  let cached;
  function template(build) {
    if(cached?.build===build) return cached;
    const {release,entries}=manifest(build);
    if(release.mode!==initial.mode || release.origin!==initial.origin || !release.local ||
      !entries[homepage] || !entries['/404.html']) throw Error('Invalid site build');
    const read=db.prepare('SELECT bytes FROM assets WHERE digest=?');
    const files=new Map(),html=new Map();
    for(const [url,hash] of Object.entries(entries)) {
      const bytes=Buffer.from(read.get(hash).bytes);
      if(digest(bytes)!==hash) throw Error('Invalid site asset');
      files.set(url,asset(url,bytes));
      if(url.endsWith('.html')) html.set(url,bytes);
    }
    cached={build,release,files,compile:compileEditor(release.local,html)};
    return cached;
  }
  function asset(url,bytes) {
    const size=bytes.length;
    return {bytes,size,compressed:compressible(url,size)?brotliCompressSync(bytes,{params:{1:4}}):null};
  }

  // Keep approved overrides across deployments only while their source field
  // still has its original text. Conflicting versions stay in the archive.
  function carry(before,build) {
    if(!before) return build;
    const old=manifest(before.build).release.local.intro?.text;
    const intro=old && old===build.intro ? before.intro : build.intro;
    if(!before.contentVersion) return {...build,intro};
    const editor=template(build.build).compile(build);
    const content={};
    for(const [id,entry] of Object.entries(stored(before))) {
      const matched=editor.match(id,entry.base);
      if(matched) content[id]={...entry,paths:matched.paths};
    }
    return save(build,{intro,content});
  }

  function load(snapshot) {
    const {build}=snapshot;
    const base=template(build);
    const editor=base.compile({...snapshot,content:stored(snapshot)});
    const {changed,products,applications}=editor.render();
    const files=new Map(base.files);
    const hashes={...base.release.hashes};
    for(const [url,patch] of changed) {
      files.set(url,asset(url,patch.bytes));
      if(patch.hashes.size) hashes[url]=(hashes[url]||[]).map(h=>patch.hashes.get(h)??h);
    }
    const release={...base.release,hashes,local:{...base.release.local,products,applications}};
    const entry=item=>[item.slug,item.name];
    const catalog={product:new Map(products.map(entry)),application:new Map(applications.map(entry))};
    const models=products.map(({slug,name,type,image})=>{
      const src='/img/'+image+'-320.webp';
      return {slug,name,type,image:files.has(src)?src:null};
    });
    return {build,files,release,catalog,models,editor};
  }

  return {capture,changes,load,save,diff,carry};
}
