import {parse} from 'parse5';
import {createHash} from 'node:crypto';

const escapeText=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const escapeAttr=value=>escapeText(value).replaceAll('"','&quot;').replaceAll("'",'&#39;');
const scriptHash=code=>"'sha256-"+createHash('sha256').update(code).digest('base64')+"'";
const attrs=node=>Object.fromEntries((node.attrs||[]).map(a=>[a.name,a.value]));
const text=node=>node.nodeName==='#text'?node.value:(node.childNodes||[]).map(text).join('');
const children=node=>(node.childNodes||[]).filter(n=>n.tagName);
const labels={h1:'Titlu principal',h2:'Titlu secțiune',h3:'Subtitlu',h4:'Subtitlu',p:'Paragraf',li:'Listă',
  span:'Text',strong:'Text accentuat',b:'Text accentuat',a:'Text link',button:'Buton',small:'Notă',summary:'Întrebare',
  dt:'Termen',dd:'Detaliu',blockquote:'Citat',figcaption:'Legendă',label:'Etichetă',alt:'Descriere imagine'};
const technical=new Set(['script','style','svg','template','noscript','iframe','textarea','code','pre','math','object']);
const classHas=(a,key)=>a.class?.split(/\s+/).includes(key);
const words=s=>s && /[\p{L}\d]/u.test(s);
const val=(owner,key)=>owner?.refs.get(key);

// Offsets always come from parsing the archived HTML, never from MCP or a
// proposed patch. Only explicit text contexts can become replacement slots.
export function compilePages({files,local,items,byPath,byValue,add,item}) {
  const plans=new Map(),pages=new Map();
  const product=slug=>items.get('product:'+slug);
  const fromHref=href=>byPath.get(href?.split(/[?#]/)[0]);
  const products=[...items.values()].filter(o=>o.kind==='product');
  const names=[...items.values()].filter(o=>o.kind==='product'||o.kind==='category').map(o=>val(o,'name')).filter(Boolean);
  for(const [file,bytes] of files) {
    if(!/^\/(?:(?:ro|en|hu)\/(?:[^/]+\/)*index|[45]\d\d)\.html$/.test(file)) continue;
    const path=file.replace(/index\.html$/,'');
    const page=item(path.endsWith('.html')?'error':'page',path,path,path);
    pages.set(path,{file,page,html:bytes.toString('utf8')});
  }
  for(const {href,label} of local.editor?.links || []) {
    const target=pages.get(href)?.page;
    if(target) add(target,'menu','Meniu',label,70);
  }
  const contact=pages.get('/ro/contact/')?.page;
  if(contact) for(const [key,hint] of Object.entries(local.editor?.hints||{}))
    add(contact,'hint.'+key,'Indicații formular · '+key,hint,500);
  for(const [path,{page,file,html}] of pages) {
    const original=byPath.get(path);
    const slots=[],counts=new Map();
    const idFor=tag=>{counts.set(tag,(counts.get(tag)||0)+1);return tag+'.'+counts.get(tag);};
    const field=(tag,value)=>{
      const key=idFor(tag);
      return add(page,key,(labels[tag]||'Text')+' '+counts.get(tag),value,/^h\d$/.test(tag)?200:1500);
    };
    function slot(range,render,jsonLd=false) {
      if(!range) return;
      const used=new Set();
      const base=render(f=>{if(f) used.add(f);return f?.base;});
      if(!used.size) return;
      for(const f of used) f.paths.add(path);
      slots.push({start:range.startOffset,end:range.endOffset,render,base,jsonLd});
    }
    const attr=(node,name,render)=>{
      const pos=node.sourceCodeLocation?.attrs?.[name];
      if(pos) slot(pos,get=>name+'="'+escapeAttr(render(get))+'"');
    };
    function replace(value,preferred,choices=names) {
      const match=preferred && value.includes(preferred.base)?preferred:choices.find(f=>value.includes(f.base));
      if(!match) return ()=>value;
      return get=>value.replaceAll(match.base,()=>get(match));
    }
    function exact(value,context) {
      const possible=byValue.get(value)||[];
      const editorial=possible.filter(f=>!f.key.startsWith('specs.'));
      const own=editorial.filter(f=>context && f.owner===context);
      if(own.length===1) return own[0];
      if(own.length>1) return own.find(f=>f.key==='name')||own[0];
      const shared=editorial.filter(f=>!f.key.startsWith('gallery.'));
      return shared.length===1 ? shared[0] : undefined;
    }
    function search(node,a,model,name) {
      if(!model || !a[name]) return;
      const p=model.source,source=a[name];
      const bindings=['name','summary','description','type'].map(k=>val(model,k));
      bindings.push(val(items.get('category:'+p.category),'name'),val(items.get('subcategory:'+p.category+'/'+p.subcategory),'name'));
      for(const [key,f] of model.refs) if(key.startsWith('features.')||key.startsWith('specs.')) bindings.push(f);
      for(const app of local.editor.applications) if(p.applications.includes(app.slug))
        bindings.push(val(items.get('application:'+app.slug),'name'));
      const runs=[];
      let offset=0;
      function part(f,compact=false) {
        if(!f) return;
        const before=compact?f.base.replace(/[ -]/g,''):f.base;
        const idx=source.indexOf(before,offset);
        if(idx<0) return;
        runs.push({idx,end:idx+before.length,f,compact});
        offset=idx+before.length;
      }
      bindings.forEach(f=>part(f));
      part(val(model,'name'),true);
      part(val(model,'keywords'));part(val(model,'task'));
      attr(node,name,get=>{
        let result=source;
        for(let i=runs.length-1;i>=0;i--) {
          const {idx,end,f,compact}=runs[i];
          const value=get(f);
          result=result.slice(0,idx)+(compact?value.replace(/[ -]/g,''):value)+result.slice(end);
        }
        return result;
      });
    }
    function comparator(node,value) {
      const data=JSON.parse(value);
      attr(node,'data-products',get=>JSON.stringify(data.map(row=>{
        const owner=product(row.slug);
        if(!owner) return row;
        const p=owner.source;
        const joined=key=>p[key].map((_,i)=>get(val(owner,key+'.'+i))).join(' · ');
        const domain=local.editor.applications.filter(a=>p.applications.includes(a.slug))
          .map(a=>get(val(items.get('application:'+a.slug),'name'))).join(', ');
        const values=[get(val(owner,'task'))||get(val(items.get('category:'+p.category),'name')),domain,
          joined('features'),joined('configurations'),joined('accessories'),get(val(owner,'check'))];
        return {...row,name:get(val(owner,'name')),rows:row.rows.map((v,i)=>({...v,value:values[i]??v.value})),
          specs:row.specs.map((v,i)=>({label:get(val(owner,'specs.'+i+'.label'))??v.label,
            value:get(val(owner,'specs.'+i+'.value'))??v.value}))};
      })));
    }
    function meta(value,name) {
      const f=exact(value,original);
      if(f) return get=>get(f);
      if(name==='title' && original && value.includes(original.group)) return replace(value,val(original,'name'));
      const suffix=name==='title' && value.endsWith(' — MAGNUM ROBOTICS')?' — MAGNUM ROBOTICS':'';
      const base=suffix?value.slice(0,-suffix.length):value;
      const seo=add(page,'seo.'+name,name==='title'?'Titlu SEO':'Descriere SEO',base,name==='title'?140:500);
      return get=>seo?get(seo)+suffix:value;
    }
    let heading;
    function schema(node) {
      const code=node.childNodes[0];
      if(!code?.value) return;
      const data=JSON.parse(code.value);
      const desc=typeof data.description==='string'?meta(data.description,'description'):null;
      const title=typeof data.name==='string'?exact(data.name,original):null;
      slot(code.sourceCodeLocation,get=>{
        const result={...data};
        if(desc) result.description=desc(get);
        if(title) result.name=get(title);
        if(data['@type']==='Product' && original?.kind==='product') {
          result.name=get(val(original,'name'));
          result.category=get(val(items.get('category:'+original.source.category),'name'))??data.category;
          if(Array.isArray(data.additionalProperty)) result.additionalProperty=data.additionalProperty.map((v,i)=>({...v,
            name:get(val(original,'specs.'+i+'.label'))??v.name,value:get(val(original,'specs.'+i+'.value'))??v.value}));
        }
        return JSON.stringify(result).replaceAll('<','\\u003c');
      },true);
    }
    function visit(node,state={}) {
      const tag=node.tagName,a=attrs(node);
      const child=children(node);
      if(tag==='script' && a.type==='application/ld+json') { schema(node); return; }
      if(technical.has(tag) || 'data-cookie' in a || 'data-cookie-open' in a || classHas(a,'cookie')) return;
      if(tag==='title') {
        const title=text(node).trim();
        page.group=title.replace(/ — MAGNUM ROBOTICS$/,'');
        const fn=meta(title,'title');
        slot(node.childNodes[0]?.sourceCodeLocation,get=>escapeText(fn(get)));
        return;
      }
      if(tag==='meta' && a.content) {
        const key=a.property||a.name;
        if(['description','og:description','twitter:description','og:title','twitter:title'].includes(key))
          attr(node,'content',meta(a.content,key.endsWith('title')?'title':'description'));
        return;
      }
      const main=state.main||tag==='main';
      const link=a.href||state.link;
      const card=classHas(a,'card')||a['data-q'] ? (child.find(c=>c.tagName==='article')||node) : null;
      const linked=card && fromHref(attrs(children(card).find(c=>c.tagName==='a')||{}).href);
      const model=product(a['data-model']||a['data-product']||a.value)||linked||fromHref(a.href)||state.model||original;
      if(a['data-products'] && a.id==='comparator') comparator(node,a['data-products']);
      if(a['data-help'] && tag==='form' && contact) {
        const help=JSON.parse(a['data-help']);
        attr(node,'data-help',get=>JSON.stringify({...help,
          services:help.services.map(s=>({...s,name:get(val(items.get('service:'+s.slug),'name'))??s.name})),
          hints:Object.fromEntries(Object.entries(help.hints).map(([k,v])=>[k,get(val(contact,'hint.'+k))??v]))}));
      }
      if(model?.kind==='product') {
        search(node,a,model,'data-index');search(node,a,model,'data-q');
        if(a['data-tip']) attr(node,'data-tip',get=>get(val(model,'type')));
        if(a['data-functie']) attr(node,'data-functie',get=>model.source.features.map((_,i)=>get(val(model,'features.'+i))).join('|'));
      }
      if(tag==='select' && ['tip','functie'].includes(a.name) && local.editor) {
        // Recreate filter labels from the same fields as the cards. A shared
        // feature may split into two choices when only one model is edited.
        const options=child.filter(n=>n.tagName==='option' && attrs(n).value);
        const first=options[0]?.sourceCodeLocation,last=options.at(-1)?.sourceCodeLocation;
        const models=products.filter(p=>original?.kind!=='category' || p.source.category===original.source.slug);
        if(first && last && options.length===child.length-1) {
          slot({startOffset:first.startOffset,endOffset:last.endOffset},get=>{
            const values=models.flatMap(p=>a.name==='tip'?[get(val(p,'type'))]:
              p.source.features.map((_,i)=>get(val(p,'features.'+i))));
            return [...new Set(values)].map(v=>'<option value="'+escapeAttr(v)+'">'+escapeText(v)+'</option>').join('');
          });
          return;
        }
      }
      for(const key of ['aria-label','placeholder','alt','data-kind']) {
        if(!a[key] || a[key].length>1500) continue;
        if(names.some(f=>a[key].includes(f.base))) attr(node,key,replace(a[key],val(model,'name')));
        else if(key==='alt' && main && words(a.alt)) {
          const alt=field('alt',a.alt);
          if(alt) attr(node,key,get=>get(alt));
        }
      }
      if(tag==='h1') {
        heading=text(node).trim();
        if(page.group===path && heading) page.group=heading.replace(/\s+/g,' ');
      }
      const spec=state.spec||classHas(a,'specs');
      const blocked=state.blocked||['form','fieldset','select','option','input','time'].includes(tag)||
        ['code','sr','concept','reference','reference-note','manufacturer','request-status','languages'].some(c=>classHas(a,c));
      const next={main,model,link,spec,blocked,crumb:state.crumb||classHas(a,'crumbs'),h1:state.h1||tag==='h1'};
      for(const n of node.childNodes||[]) {
        if(n.nodeName!=='#text') {visit(n,next);continue;}
        const source=n.value,value=source.trim(),range=n.sourceCodeLocation;
        if(!range || !words(value) || value.length>1500) continue;
        let f;
        const nav=val(pages.get(link)?.page,'menu');
        if(path==='/ro/ghid/' && model?.kind==='product' && (tag==='dt'||tag==='dd')) {
          const row=node.parentNode;
          const index=children(row.parentNode).indexOf(row);
          f=val(model,'specs.'+index+'.'+(tag==='dd'?'value':'label'));
          if(!f || f.base!==value) continue;
        } else if(classHas(attrs(node.parentNode?.parentNode||{}),'semn') && model?.kind==='product') {
          const [name,detail]=children(node.parentNode);
          const index=model.source.specs.findIndex(s=>s.label===text(name) && s.value===text(detail));
          f=val(model,'specs.'+index+'.'+(tag==='small'?'label':'value'));
          if(!f || f.base!==value) continue;
        } else if(spec && original?.kind==='product' && (tag==='td'||tag==='th')) {
          const row=node.parentNode;
          const index=children(row.parentNode).indexOf(row);
          f=val(original,'specs.'+index+'.'+(tag==='td'?'value':'label'));
          if(!f || f.base!==value) continue;
        } else if(nav?.base===value) f=nav;
        else if(path==='/ro/' && local.intro?.startOffset===range.startOffset && local.intro.text===value)
          f=add(page,'intro','Introducere',value,500);
        else if(path==='/ro/' && local.intro && value===local.intro.text && tag==='p')
          f=add(page,'intro','Introducere',value,500);
        else if(path.startsWith('/ro/')) f=exact(value,model);
        if(f) {
          if(f.owner===original) page.refs.set(f.id,f);
        } else if(model?.kind==='product' && (tag==='p'||tag==='h2') &&
          ['type','task'].some(key=>val(model,key) && value.endsWith('· '+val(model,key).base))) {
          const suffix=['type','task'].map(key=>val(model,key)).find(f=>f && value.endsWith('· '+f.base));
          slot(range,get=>escapeText(source.replace(suffix.base,()=>get(suffix))));
          continue;
        } else if(model && val(model,'name') && value.includes(model.group)) {
          const fn=replace(value,val(model,'name'));
          slot(range,get=>escapeText(source.replace(value,()=>fn(get))));
          continue;
        } else if(main && !blocked && !next.crumb && !spec && !/^(?:\d+|MAGNUM ROBOTICS|OrionStar)$/i.test(value) &&
            !value.startsWith('Document în pregătire.') && !(next.h1 && original?.kind==='product') &&
            !/^(?:https?:|www\.)/.test(value) && !value.includes('@')) {
          f=field(tag,value);
        }
        if(f) slot(range,get=>escapeText(source.replace(value,()=>get(f))));
      }
    }
    visit(parse(html,{sourceCodeLocationInfo:true}));
    slots.sort((a,b)=>a.start-b.start);
    for(let i=1;i<slots.length;i++) if(slots[i-1].end>slots[i].start) throw Error('Overlapping content bindings');
    plans.set(file,get=>{
      let result='',offset=0;
      const hashes=new Map();
      for(const binding of slots) {
        const value=binding.render(get);
        if(value===binding.base) continue;
        if(binding.jsonLd) hashes.set(scriptHash(html.slice(binding.start,binding.end)),scriptHash(value));
        result+=html.slice(offset,binding.start)+value;
        offset=binding.end;
      }
      if(offset) return {bytes:Buffer.from(result+html.slice(offset)),hashes};
    });
  }
  return plans;
}
