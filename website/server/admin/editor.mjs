import {check} from './accounts.mjs';
import {compilePages} from './editor-html.mjs';

// The editor only returns fields that have a real, safe binding in the
// approved build. Identifiers, URLs and visibility flags are never writable.
const textLabels={
  name:'Denumire', type:'Tip', summary:'Rezumat', description:'Descriere', problem:'Situație',
  features:'Funcționalitate', benefits:'Avantaj', configurations:'Configurație', variants:'Variantă',
  accessories:'Accesoriu', gallery:'Legendă galerie',task:'Activitate',trial:'Probă',check:'De verificat',
  measure:'Evaluare',keywords:'Cuvinte pentru căutare'
};
const introId='page:/ro/:intro';
const oneLine=s=>typeof s==='string' && s.trim() && s.length<=1500 && !/[\p{Cc}\p{Cs}\p{Cf}\p{Zl}\p{Zp}]/u.test(s);
function plain(value) {
  return oneLine(value) && value===value.trim() && value===value.normalize('NFC') &&
    !/[<>\\{}@|]|\x60|(?:https?|javascript|vbscript|data|mailto|ftp):|\/\/|(?:^|[\s(])\/\S|\.\.\/|&(?:#|[a-z]+;)|\b(?:eval|alert|fetch)\s*\(/iu.test(value) &&
    !/[\p{L}\d]\.[a-z]{2,}\b|-----BEGIN |(?:github_pat_|gh[pousr]_|sk-(?:proj-|ant-)?)[\w-]{8,}|ssh-(?:rsa|ed25519)|(?:token|secret|password|api[_-]?key)\s*[:=]/iu.test(value) &&
    !/(?:\d\s*(?:[€$£]|(?:lei|ron|euro?|usd|huf)\b)|(?:[€$£]|\b(?:lei|ron|euro?|usd|huf))\s*\d|\b(?:pre[tțţ](?:ul)?|price)\s*[:=]?\s*\d)/iu.test(value);
}

export function compileEditor(local,files) {
  const fields=new Map(),items=new Map(),byPath=new Map(),byValue=new Map();
  function item(kind,slug,path,group,source) {
    const id=kind+':'+slug;
    const entity={id,kind,group,path,source,refs:new Map()};
    items.set(id,entity);
    if(kind!=='page' && kind!=='error' && kind!=='subcategory') byPath.set(path,entity);
    return entity;
  }
  function add(owner,key,label,base,limit=1500) {
    if(!oneLine(base)) return;
    if(owner.refs.has(key)) return owner.refs.get(key);
    const id=owner.id+':'+key;
    if(id.length>300 || fields.has(id)) return;
    const field={id,label,base,owner,key,limit:Math.max(limit,base.length),paths:new Set()};
    owner.refs.set(key,field);
    fields.set(id,field);
    if(owner.source) {
      if(!byValue.has(base)) byValue.set(base,[]);
      byValue.get(base).push(field);
    }
    return field;
  }
  const catalog=local.editor || {};
  function entity(kind,row,base) {
    const owner=item(kind,row.slug,base+row.slug+'/',row.name,row);
    for(const [key,label] of Object.entries(textLabels)) {
      const value=row[key] ?? row.guide?.[key];
      if(Array.isArray(value)) value.forEach((v,i)=>add(owner,key+'.'+i,label+' '+(i+1),v,500));
      else if(value) add(owner,key,label,value,key==='name'||key==='type'?120:key==='summary'?500:1500);
    }
    row.specs?.forEach(({label,value},i)=>{
      add(owner,'specs.'+i+'.label','Specificație '+(i+1)+' · denumire',label,100);
      add(owner,'specs.'+i+'.value','Specificație '+(i+1)+' · '+label,value,300);
    });
    return owner;
  }
  for(const p of catalog.products || []) entity('product',p,'/ro/roboti/');
  for(const c of catalog.categories || []) {
    const parent=entity('category',c,'/ro/roboti/categorie/');
    for(const child of c.children || []) {
      const sub=item('subcategory',c.slug+'/'+child.slug,parent.path,child.name,child);
      add(sub,'name','Subcategorie · '+c.name,child.name,120);
    }
  }
  for(const a of catalog.applications || []) entity('application',a,'/ro/aplicatii/');
  for(const s of catalog.services || []) entity('service',s,'/ro/servicii/');
  const plans=compilePages({files,local,items,byPath,byValue,add,item});
  const readable=f=>f && f.paths.size>0;
  const refs=owner=>[...owner.refs.values()].filter(readable);
  const defined=f=>{check(readable(f),'Câmp indisponibil. Recitește versiunea curentă.',409);return f;};

  function editor(snapshot) {
    const value=f=>!f?undefined:f.id===introId?snapshot.intro:snapshot.content?.[f.id]?.value??f.base;
    const summary=owner=>({id:owner.id,kind:owner.kind,group:owner.refs.has('name')?value(owner.refs.get('name')):owner.group,path:owner.path});
    function list({kind}) {
      return {items:[...items.values()].filter(o=>(kind==='pages')===['page','error'].includes(o.kind))
        .map(o=>({...summary(o),fields:refs(o).length})).filter(o=>o.fields)};
    }
    function getItem({id}) {
      const owner=items.get(id);
      check(owner && refs(owner).length,'Element necunoscut.',404);
      return {...summary(owner),fields:refs(owner).map(f=>({id:f.id,label:f.label,value:value(f),paths:[...f.paths].sort()}))};
    }
    function validate({changes}) {
      check(Array.isArray(changes) && changes.length && changes.length<=8 && new Set(changes.map(c=>c.id)).size===changes.length,
        'Alege între 1 și 8 câmpuri diferite.',422);
      return changes.map(({id,value:after})=>{
        const f=defined(fields.get(id)), before=value(f);
        check(plain(after) && after.length<=f.limit && before!==after,
          'Verifică textul pentru „'+f.label+'”. Folosește text simplu, maximum '+f.limit+' de caractere, fără linkuri sau prețuri.',422);
        if(f.key.endsWith('.label')) {
          const label=after.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
          check(!/(?:sku|ean|gtin|codintern|internalcode|coddebare|barcode|marca|brand|compatibil|limbi|language|instalare|installation|disponibil|availability|pret|price)/.test(label),
            'Această denumire necesită verificare separată.',422);
        }
        const {group,path}=summary(f.owner);
        return {id,group,label:f.label,path,paths:[...f.paths].sort(),before,after};
      });
    }
    function edit(changes) {
      const edits=validate({changes});
      const content={...snapshot.content};
      let intro=snapshot.intro;
      for(const row of edits) {
        const f=fields.get(row.id);
        if(row.id===introId) intro=row.after;
        else if(row.after===f.base) delete content[row.id];
        else content[row.id]={base:f.base,value:row.after,group:row.group,label:row.label,path:row.path,paths:row.paths};
      }
      return {intro,content,edits};
    }
    function render() {
      const changed=new Map();
      for(const [file,plan] of plans) {
        const patch=plan(value);
        if(patch) changed.set(file,patch);
      }
      const update=(kind,row)=>{
        const owner=items.get(kind+':'+row.slug);
        const result={...row};
        for(const key of ['name','type']) if(owner?.refs.has(key)) result[key]=value(owner.refs.get(key));
        return result;
      };
      return {changed,products:local.products.map(p=>update('product',p)),
        applications:local.applications.map(a=>update('application',a))};
    }
    function match(id,base) {
      const f=fields.get(id);
      if(readable(f) && f.base===base) return {paths:[...f.paths].sort()};
    }
    return {getItem,list,validate,edit,render,match};
  }
  return editor;
}
