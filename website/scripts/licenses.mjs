// Inventory of the complete dependency lock. Presence in the lock is not proof of distribution.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const load=async path=>JSON.parse(await readFile(path,'utf8'));
const lock=await load('package-lock.json');
const root=lock.packages[''];
const rows=Object.entries(lock.packages).filter(([key])=>key).map(([key,p])=>{
  const name=key.split('node_modules/').at(-1);
  const scope=p.dev?'build și test':'runtime';
  return {name,version:p.version,license:p.license||'NEPRECIZATĂ',scope,optional:!!p.optional,
    direct:key==='node_modules/'+name && Object.hasOwn({...root.dependencies,...root.devDependencies},name),
    path:key};
});
const counts=new Map();
for(const row of rows)counts.set(row.license,(counts.get(row.license)||0)+1);
const summary=[...counts].sort((a,b)=>b[1]-a[1]);
const runtime=rows.filter(p=>p.scope==='runtime');
const md=[
 '# Componente terțe și materiale',
 '',
 'Inventar generat din package-lock.json cu npm run licenses. Fiecare locație blocată apare separat, inclusiv variantele pentru alte platforme.',
 '',
 'Total '+rows.length+' intrări, dintre care '+runtime.length+' pentru dependențele de execuție și '+(rows.length-runtime.length)+' pentru construire sau verificare. Câmpul opțional marchează și pachetele dependente de platformă. Catalogul în format JSON este în dependencies.json.',
 '',
 '## Elemente care se verifică separat',
 '',
 '- Interfața publică folosește Mona Sans Variable. Păstrați public/fonts/Mona-Sans-OFL.txt lângă fișierele derivate. Pachetele de construire pot genera JavaScript sau alte fișiere publice. Examinați și artefactele efective.',
 '- Verificați separat imaginile și permisiunile pentru fotografii, video, broșuri, design și siglă. Predarea lucrărilor personalizate se consemnează de părțile îndreptățite.',
 '- Licențele instrumentelor externe, imaginii de bază OCI, pachetelor de sistem și serviciilor utilizate se inventariază la alegerea furnizorului. Pentru imaginea finală păstrați digestul și inventarul componentelor sale.',
 '- Etichetele din lock nu echivalează cu o aprobare juridică. Condiția din ofertă privind licențele permisive trebuie clarificată pentru OFL, MPL, LGPL și orice excepție înainte de acceptare. Nu schimbați licența unui fișier fără acordul titularului.',
 '',
 '## Rezumatul etichetelor de licență',
 '',
 '| Licență declarată | Înregistrări |',
 '|---|---:|',
 ...summary.map(([n,count])=>'| '+n.replaceAll('|','\\|')+' | '+count+' |'),
 '',
 '## Dependențe de execuție și instrumente directe',
 '',
 '| Pachet | Versiune | Rol | Licență |',
 '|---|---|---|---|',
 ...rows.filter(r=>r.scope==='runtime'||r.direct).map(r=>'| '+r.name+' | '+r.version+' | '+r.scope+(r.optional?', opțional':'')+' | '+r.license+' |'),
 ''
].join('\n');
await mkdir('docs',{recursive:true});
await writeFile('docs/dependencies.json',JSON.stringify(rows,null,2)+'\n');
await writeFile('docs/LICENSES.md',md);
console.log('Inventory',rows.length,'entries, runtime:',runtime.length,'unclassified:',counts.get('NEPRECIZATĂ')||0);
