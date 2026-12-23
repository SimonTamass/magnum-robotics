// Separate one-time handoff review from the permanent production guards.
// This emits all missing materials at once, without printing secret values.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {checkSite,loadSite} from './check-site.mjs';
import {checkCatalog,checkFiles} from './check-data.mjs';

export function launchReview(config,catalog,env={}) {
  const {content,media}=config;
  const items=[];
  const item=(id,ok,what,details=[])=>items.push({id,ok,what,details});
  const visible=catalog.products.filter(p=>p.published);
  const blanks=['email','phone','address'].filter(k=>!content.contact[k]?.trim());
  const legal=Object.entries(content.legal).filter(([,doc])=>!doc.approved || !doc.sections?.length).map(([id])=>id);
  const concepts=Object.entries(media).filter(([,m])=>m.concept).map(([id])=>id);
  item('A06',!concepts.length,'Înlocuiți sau excludeți imaginile demonstrative din livrarea publică.',concepts);
  item('B07',!content.demo && !blanks.length,'Aprobați textele și completați contactele.',[...blanks,...(content.demo?['content.demo']:[])]);
  item('C01',!catalog.demo && visible.length>=6,'La prima predare sunt necesare șase fișe reale.',
    ['produse publicate = '+visible.length,...(catalog.demo?['catalog.demo']:[])]);
  item('F04',!legal.length,'Completați și aprobați cele trei texte juridice.',legal);
  for(const [id,title,test] of [
    ['I01','Verificați adresa HTTPS de publicare.',()=>{
      const u=new URL(env.SITE_URL);
      if(u.protocol!=='https:' || u.href!==u.origin+'/' || /^(localhost|127\.|\[)|\.(?:invalid|localhost|test|example)$/.test(u.hostname)) throw Error('SITE_URL');
    }],
    ['B07','Verificare suplimentară de producție pentru site.',()=>checkSite(config,{SITE_MODE:'production',SITE_URL:'https://audit.localhost.ro'})],
    ['C01','Verificare suplimentară de producție pentru catalog.',()=>checkCatalog(catalog,media,'production')]
  ]) {
    try {test();item(id,true,title);}
    catch(error) {item(id,false,title,[id==='I01'?'SITE_URL':error.message.split('\n')[0]]);}
  }
  return {readyForInitialContentReview:items.every(row=>row.ok),items,
    manual:['Aprobarea siglei, imaginilor, produselor și surselor de materiale.',
      'Destinatari, câmpuri, export, termene de păstrare și două e-mailuri livrate la test.',
      'Verificarea organizației, infrastructurii, fluxului Claude, restaurării și decizia de lansare.']};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const config=await loadSite();
  const catalog=JSON.parse(await readFile(new URL('../src/data/catalog.json',import.meta.url),'utf8'));
  checkSite(config,{SITE_MODE:'local'});
  await checkFiles(config.media,checkCatalog(catalog,config.media));
  const result=launchReview(config,catalog,process.env);
  await mkdir('reports',{recursive:true});
  await writeFile('reports/readiness.json',JSON.stringify(result,null,2)+'\n');
  for(const row of result.items) console.log(row.ok?'OK':'OPEN',row.id,row.what,...row.details);
  console.log('Verificări manuale necesare:',...result.manual);
  if(!result.readyForInitialContentReview)process.exitCode=1;
}
