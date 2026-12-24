const app = document.querySelector('#app');
const dialog = document.querySelector('dialog');
const notice = document.querySelector('#notice');
const e = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths = {
  overview:'M3 3h7v10H3zM14 3h7v6h-7zM14 13h7v8h-7zM3 17h7v4H3z',
  analytics:'M3 4v17h18M8 16v-5m5 5V4m5 12V8',
  settings:'M3 6h4m4 0h10M3 18h10m4 0h4M3 12h10m4 0h4M7 4h4v4H7zM13 10h4v4h-4zM13 16h4v4h-4z',
  download:'M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5',
  refresh:'M20 5v6h-6M4 19v-6h6M5 8a8 8 0 0 1 15 3M4 13a8 8 0 0 0 15 3',
  site:'M3 4h18v16H3zM3 9h18M7 6.5h.1M10 6.5h.1',
  user:'M15 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2a6 5 0 0 1 6-5h4a6 5 0 0 1 6 5v2',
  users:'M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M17 4q6 3.5 0 7M19 15q3 1 3 6',
  role:'M12 2q4 3 9 3v6q0 7-9 11Q3 18 3 11V5q5 0 9-3M8.5 11.5l2.5 2.5 4.5-5',
  history:'M3 10a9 9 0 1 1 1 7M3 4v6h6M12 7v5l3 2',
  mcp:'M10 6l2-2a5.66 5.66 0 0 1 8 8l-3 3a5.66 5.66 0 0 1-8 0M14 18l-2 2a5.66 5.66 0 0 1-8-8l3-3a5.66 5.66 0 0 1 8 0',
  copy:'M9 9h12v12H9zM5 15H3V3h12v2',
  deployment:'M4 16v4h16v-4M12 15V3m-5 5 5-5 5 5',
  logout:'M10 4H4v16h6M10 12h11m-5-5 5 5-5 5',
  arrow:'M4 12h16m-7-7 7 7-7 7', back:'M20 12H4m7 7-7-7 7-7',
  external:'M5 19 19 5M6 5h13v13', next:'m9 6 6 6-6 6',
  add:'M12 4v16M4 12h16', close:'m6 6 12 12M6 18 18 6',
  edit:'M4 15 16 3l5 5L9 20l-6 1zM13 6l5 5',
  mail:'M3 5h18v14H3zM3 6l9 7 9-7',
  cube:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M8 4.5l9 5',
  eye:'M2 12Q12 -3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hidden:'M3 3l18 18M9 5a10 10 0 0 1 3-.5q6 0 10 7.5a18 18 0 0 1-3 4M6 6a17 17 0 0 0-4 6q6 10 15 6M10 10a3 3 0 0 0 4 4',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2Q12 12.5 12 14M12 17h.01',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  menu:'M3 6h18M3 12h18M3 18h18',
  check:'m4 12 5 5L20 6',
};
const icon = (name,size=19) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const brand = `<a class="brand" href="/admin/"><img src="/img/magnum-robotics-800.webp" width="800" height="267" alt="Magnum Robotics"></a>`;
const names = {overview:'Prezentare generală',analytics:'Statistici',users:'Utilizatori',roles:'Roluri',history:'Istoricul versiunilor',mcp:'Conexiuni MCP'};
const kinds = {site:'Site',user:'Utilizator',role:'Rol',settings:'Google Analytics',notifications:'E-mail',deployment:'Publicare'};
const labels = {name:'Nume', email:'Adresă de e-mail', role:'Rol', active:'Stare', permissions:'Permisiuni', archived:'Acces',intro:'Introducere',pages:'Pagini',products:'Modele de roboți',build:'Versiunea site-ului',measurementId:'ID de măsurare GA4',recipient:'Adresă de e-mail pentru notificări'};
const date = (stamp, seconds=false) => new Date(stamp).toLocaleString('ro-RO',{dateStyle:'medium',timeStyle:seconds?'medium':'short'});
const initials = name => e(name.trim().split(/\s+/).slice(0,2).map(p=>p[0]).join('').toUpperCase());
const button = (action,text,ico,cls='primary') => `<button type="button" class="${cls}" data-action="${action}">${ico?icon(ico,17):''}${text}</button>`;
const openSite = `<a class="outline" href="/ro/" target="_blank" rel="noopener">Deschide site-ul ${icon('external',16)}</a>`;
let state, page, kind='', offset=0, toastTimer, request=0;
let period=7, metric='views';
const hosted = () => state.environment === 'hosted';
const mcpEnabled = () => hosted() && !!state.mcp;
const mcpRequests = () => new URLSearchParams(location.search).getAll('mcp');
const loopback = ['127.0.0.1','localhost','[::1]'].includes(location.hostname);
const can = key => state.me.permissions.includes(key);
const canEditNotifications = () => state.me?.role===1 && !!state.notifications;
const group = id => state.roles.find(g=>g.id === id);
const grant = role => role && (role.id !== 1 || state.me.role === 1) && role.permissions.every(can);
const ownerOnlyContent = role => state.me.role!==1 && role.permissions.includes('content');
const editable = item => grant(group(item.role));
const roleEditable = role => role.id!==1 && role.id!==state.me.role && grant(role);
const flag = (yes,yesLabel='Activ',noLabel='Dezactivat') => `<span class="flag ${yes?'ok':''}">${yes?yesLabel:noLabel}</span>`;
const errorBox = '<p class="error" role="alert"></p>';
const keyInput = (name,label,autocomplete='new-password',required=true) => `<label>${label}<span class="control"><input name="${name}" type="password" maxlength="256" ${autocomplete==='new-password'?'minlength="12"':''} autocomplete="${autocomplete}" ${required?'required':''}><button type="button" class="reveal" aria-label="${revealLabel(false)}" aria-pressed="false" data-action="show">${icon('eye')}</button></span></label>`;
const nameInput = (value='') => `<label>Nume complet<input name="name" maxlength="80" autocomplete="name" value="${e(value)}" required></label>`;
const emailInput = (value='') => `<label>Adresă de e-mail<input name="email" type="email" autocomplete="username" maxlength="254" value="${e(value)}" required></label>`;
const emblem = `<div class="emblem" aria-hidden="true">
  <div class="blueprint"></div>
  <svg class="orbits" viewBox="0 0 800 800" fill="none">
    <circle cx="400" cy="400" r="329" stroke-opacity=".3" stroke-dasharray="1 9.34" stroke-width="4"/>
    <circle cx="400" cy="400" r="310" stroke-opacity=".26"/>
    <circle cx="400" cy="400" r="268" stroke-opacity=".14"/>
    <path d="M400 64v26m0 620v26M64 400h26m620 0h26M152 159h14m-7-7v14m475 475h14m-7-7v14M152 641h14m-7-7v14m475-482v-14m-7 7h14"/>
    <g transform="rotate(-26 400 400)">
      <ellipse cx="400" cy="400" rx="384" ry="155" stroke-opacity=".56"/>
      <circle cx="16" cy="400" r="4" class="spark"/><circle cx="784" cy="400" r="4" class="spark"/>
    </g>
    <circle cx="212" cy="153.5" r="4" class="spark amber"/>
    <circle cx="635" cy="602.2" r="4" class="spark"/>
  </svg>
  <div class="monogram"></div>
</div>`;

const revealLabel = visible => visible?'Ascunde parola':'Afișează parola';
const lengthHint = 'Cel puțin 12 caractere';
const awaitingSetup = 'Accesul nu este încă activ în acest mediu. Verifică adresa site-ului sau contactează echipa tehnică.';
const registering = () => !state.setup && location.hash==='#inregistrare';
function accessField(name,label,ico,placeholder,autocomplete,help='') {
  const secret = name==='password';
  const type = secret ? 'password' : name==='email' && registering() ? 'email' : 'text';
  const limit = secret ? 256 : name==='email' ? 254 : 80;
  const newPassword = autocomplete==='new-password';
  const id = 'access-'+name;
  return `<div class="access-field">
    <div class="field-title"><label for="${id}">${label}</label>${help?button('access-tip',help,null,'tip'):''}</div>
    <div class="control">${icon(ico,20)}
      <input id="${id}" type="${type}" name="${name}" placeholder="${placeholder}" autocomplete="${autocomplete}"
        required maxlength="${limit}" ${newPassword?'minlength="12"':''} ${name==='name'?'':'autocapitalize="none" spellcheck="false"'}
        aria-describedby="${id}-error${newPassword?' length-hint':''}">
      ${secret?`<button type="button" class="reveal" aria-controls="${id}" aria-label="${revealLabel(false)}" aria-pressed="false" data-action="show">${icon('eye',21)}</button>`:''}
    </div>
    <small class="field-error" id="${id}-error" hidden></small>
    ${newPassword?`<small id="length-hint" role="status">${icon('check',14)}<span>${lengthHint}</span></small>`:''}
    ${secret?'<small class="caps" role="status" hidden>Tasta Caps Lock este activată.</small>':''}
  </div>`;
}

function accessHelp(tip) {
  const signup = registering();
  const title = signup?'Cum primesc acces?':'Ai uitat parola?';
  const text = signup?'După trimitere, păstrează numărul cererii. Confirmă-l direct cu administratorul site-ului. Te poți autentifica după ce acesta îți aprobă cererea.':
    state.setup?awaitingSetup:
    'Cere unui alt administrator să îți seteze o parolă nouă. Dacă ești singurul administrator, contactează echipa tehnică.';
  const section = (heading,copy) => `<h3>${heading}</h3><p>${copy}</p>`;
  modal(tip?title:signup?'Ajutor pentru înregistrare':'Ajutor pentru autentificare',`<div class="access-guide">
    ${tip?`<p>${text}</p>`:section(title,text)+
      (signup?section('Cum aleg parola?','Alege o parolă unică de 12–256 de caractere. Spațiile de la început și de la sfârșit nu se iau în calcul pentru lungimea minimă.'):
        state.setup?'':
        section('Nu ai încă un cont?','Alege „Înregistrează-te” și trimite cererea. Un administrator trebuie să o aprobe înainte de prima autentificare.'))+
      section('Sesiunea ta','Sesiunea durează 8 ore. Dacă folosești un dispozitiv comun, deconectează-te la final.')}
    </div>`);
}

function login() {
  if ((!loopback && location.protocol!=='https:') || (state.setup && !state.setupRequiresToken && (hosted() || !loopback))) {
    document.title = 'Acces indisponibil · Magnum Robotics';
    return `<main class="loading"><h1>Panoul de administrare nu este disponibil</h1>
      <p class="sub">Verifică adresa securizată a site-ului sau contactează echipa tehnică.</p></main>`;
  }
  const signup = registering();
  const heading = signup?'Înregistrare':'Autentificare';
  const intro = signup?'Solicită acces la panoul de administrare. Te poți autentifica după aprobare.':
    mcpRequests().length?'Autentifică-te pentru a verifica cererea de conectare MCP. Vei decide apoi dacă permiți accesul.':
    'Accesează panoul de administrare al site-ului.';
  document.title = heading+' · Magnum Robotics';
  return `<main class="welcome">
    <div class="entry-top">${brand}<a class="back-link" href="/ro/" aria-label="Înapoi la site"><span>Înapoi la site</span>${icon('external',18)}</a></div>
    <form class="entry${signup?' new-account':''}" method="post" data-form="${signup?'register':'login'}">
      <p class="eyebrow">${icon('role',18)} Administrare</p>
      <h1>${heading}<span aria-hidden="true">.</span></h1>
      <p class="sub">${intro}</p>
      ${signup?accessField('name','Nume complet','user','Nume și prenume','name'):''}
      ${signup ? accessField('email','Adresă de e-mail','mail','nume@example.com','username') :
        accessField('email','Nume de utilizator sau e-mail','user','Utilizator sau e-mail','username')}
      ${accessField('password','Parolă','lock',signup?'Alege o parolă':'Introdu parola',signup?'new-password':'current-password',signup?'':'Ai uitat parola?')}
      ${errorBox}<button class="primary" type="submit">${signup?'Trimite cererea':'Autentifică-te'}${icon('arrow',21)}</button>
      ${state.setup?'':`<p class="account-switch">${signup?'Ai deja un cont?':'Nu ai cont?'}
        <a href="${signup?'#autentificare':'#inregistrare'}">${signup?'Autentifică-te':'Înregistrează-te'} ${icon('next',16)}</a></p>`}
    </form>
    ${emblem}
    <div class="entry-bottom">${button('access-help','Ajutor','help','help-link')}</div>
  </main>`;
}
function registrationReceipt(form,reference) {
  if (!form.isConnected) return;
  document.title = 'Cerere trimisă · Magnum Robotics';
  form.outerHTML = `<section class="entry receipt" aria-labelledby="receipt-title">
    <p class="eyebrow">${icon('check',20)} Înregistrare</p>
    <h1 id="receipt-title" tabindex="-1">Cerere trimisă<span aria-hidden="true">.</span></h1>
    <p class="sub">Păstrează numărul cererii și confirmă-l direct cu administratorul. Te poți autentifica după aprobare.</p>
    <div class="receipt-number"><span>Numărul cererii</span><strong>${e(reference)}</strong></div>
    <small>Dacă ai deja o cerere în așteptare, rămân valabile numărul și parola de la prima trimitere. Un cont existent nu se modifică.</small>
    <a class="primary" href="#autentificare">${icon('back',20)} Înapoi la autentificare</a>
  </section>`;
  document.querySelector('#receipt-title').focus();
}
function shell() {
  const {me} = state;
  const tabs = Object.keys(names).filter(key=>key==='mcp'?mcpEnabled():key==='overview' || can(key));
  const pending = {users:state.registrations?.length,mcp:state.mcp?.proposals.length};
  const hash = location.hash.slice(1);
  page = tabs.includes(hash) ? hash : 'overview';
  document.title = names[page]+' · Magnum Robotics';
  const actions = page==='users' ? button('user','Utilizator nou','add') : page==='roles' ? button('role','Rol nou','add') :
    page==='analytics'?periodControl():page==='mcp'?button('refresh','Actualizează','refresh','outline'):openSite;
  return `<div class="workspace">
    <aside class="rail">
      ${brand}<button type="button" class="mobile" data-action="menu" aria-expanded="false" aria-label="Meniu">${icon('menu',24)}</button>
      <nav aria-label="Panou de administrare">
        <p class="eyebrow">Administrare</p>
        ${tabs.map(key=>`<a href="#${key}" ${key===page?'aria-current="page"':''}>${icon(key==='roles'?'role':key)}${names[key]}
          ${pending[key]?`<span class="request-count" title="În așteptare">${pending[key]}</span>`:''}</a>`).join('')}
      </nav>
      <div class="profile">
        <button data-action="profile" type="button" title="Contul meu"><span class="avatar">${initials(me.name)}</span><span class="identity">${e(me.name)}<small>${e(me.roleName)}</small></span></button>
        <button data-action="logout" type="button" title="Deconectare" aria-label="Deconectare">${icon('logout')}</button>
      </div>
    </aside>
    <main class="main">
      <header><div>${loopback?`<span class="local">${hosted()?'Conexiune SSH':'Mediu local'}</span>`:''}<h1>${names[page]}</h1></div>${actions}</header>
      ${{overview,users,roles,history,analytics,mcp}[page]()}
    </main></div>`;
}
const mcpOwner = () => `<bdi>${e(state.me.name)}</bdi> · ID ${e(state.me.id)}`;
const mcpDates = item => `<small>${date(item.stamp)} · Expiră la ${date(item.expires)}</small>`;
function mcpScopes({browse,write,content}) {
  const intro='introducerea de pe pagina principală';
  const texts='textele editabile de pe toate paginile publice și din catalog';
  const scopes=['Poate citi numele și identificatorul contului tău.',
    browse || content?'Poate citi toate paginile publice și catalogul.':`Poate citi ${intro}.`];
  if (write || content) {
    const targets=[write && intro,content && texts].filter(Boolean).join(' și pentru ');
    scopes.push(`Poate trimite propuneri pentru ${targets}. Fiecare propunere necesită aprobarea ta separată în panoul de administrare.`);
  }
  return scopes;
}
const editPaths = edit => [...new Set([edit.path,...(edit.paths || [])].filter(Boolean))];
const editLabel = edit => `${edit.group} · ${edit.label}`;
function editCounts(edits) {
  const pages=new Set(edits.flatMap(editPaths)).size;
  return (edits.length===1?'Un câmp':edits.length+' câmpuri')+' · '+(pages===1?'O pagină':pages+' pagini');
}
function editSummary(edits) {
  return `<span class="release-summary">${e(edits.map(editLabel).join('  /  '))}</span>`;
}
function editDiffs(edits,pending=false) {
  return edits.map((edit,index)=>{
    const [main,...others]=editPaths(edit);
    return `<section class="content-edit">
      <h3><span>${index+1}</span> ${e(editLabel(edit))}</h3>
      <code dir="ltr">${e(main)}</code>
      ${others.length?`<details><summary>Alte pagini afectate (${others.length})</summary>
        ${others.map(path=>`<code dir="ltr">${e(path)}</code>`).join('')}</details>`:''}
      <div class="diff"><b>Text anterior</b><del>${e(edit.before)}</del></div>
      <div class="diff"><b>${pending?'Text propus':'Text salvat'}</b><ins>${e(edit.after)}</ins></div>
    </section>`;
  }).join('');
}
function mcp() {
  const {url,proposals,connections} = state.mcp;
  return `<div class="reports mcp">
    <section class="panel mcp-address">
      <div class="setting-title">${icon('mcp')}<h2>Adresa serverului MCP</h2></div>
      <small>Copiază adresa în aplicația pe care vrei să o conectezi, apoi verifică accesul solicitat pentru ${mcpOwner()}.</small>
      <div class="mcp-copy"><code dir="ltr">${e(url)}</code>${button('mcp-copy','Copiază adresa','copy','outline')}</div>
    </section>
    <section class="panel proposals">
      <div class="heading"><h2>Propuneri de verificat <span class="count">${proposals.length}</span></h2></div>
      ${proposals.length?`<div class="search revisions">${icon('search',17)}<input type="search" aria-label="Caută în propuneri după câmp, pagină, text sau identificator" placeholder="Caută în propuneri"></div>`:''}
      ${proposals.map((item,index)=>`<button class="event" data-action="mcp-proposal/${index}">
        <span class="tile">${icon('edit')}</span><span class="identity">
          ${item.edits?.length?editCounts(item.edits)+editSummary(item.edits):
            `Introducerea de pe pagina principală<span class="release-summary">${e(item.after)}</span>`}
          ${mcpDates(item)}</span><span class="revision">#${e(item.id)}</span>${icon('next',16)}</button>`).join('') ||
        '<p class="empty">Nu ai propuneri în așteptare. Verifică aici fiecare modificare înainte de publicare.</p>'}
      <p class="empty" hidden>Nu am găsit propuneri pentru această căutare.</p>
    </section>
    <section class="panel">
      <div class="heading"><h2>Conexiunile mele <span class="count">${connections.length}</span></h2></div>
      ${connections.map((item,index)=>`<div class="mcp-connection">
        <div class="identity"><bdi dir="ltr">${e(item.redirect)}</bdi>
          <small>${mcpScopes(item).join(' ')}</small>${mcpDates(item)}</div>
        ${button('mcp-connection/'+index,'Revocă accesul',null,'outline')}</div>`).join('') ||
        '<p class="empty">Nu ai conexiuni active.</p>'}
    </section>
  </div>`;
}
async function copyMcpUrl() {
  try {
    await navigator.clipboard.writeText(state.mcp.url);
    showMessage('Adresa a fost copiată.');
  } catch {
    const text=app.querySelector('.mcp-copy code');
    if (!text) return;
    window.getSelection()?.selectAllChildren(text);
    showMessage('Copiază manual adresa selectată.');
  }
}
function reviewMcp(index,revoke) {
  const item=(revoke?state.mcp.connections:state.mcp.proposals)[index];
  if (!item || (!revoke && (!can('site') || (item.edits && !can('content'))))) return;
  const stale=!revoke && item.version!=null && item.version!==state.site.id;
  const edits=item.edits?.length?item.edits:null;
  const body=revoke?
    `<p class="sub"><bdi dir="ltr">${e(item.redirect)}</bdi></p>
      <p>Aplicația va pierde accesul la contul tău. Propunerile neaprobate de la această conexiune vor fi eliminate. Modificările publicate rămân în istoric.</p>`:
    `<p class="sub">${edits?editCounts(edits):'Introducerea de pe pagina principală · RO'} · #${e(item.id)} ${mcpDates(item)}</p>
      ${edits?editDiffs(edits,true):`<div class="diff"><b>Text anterior</b><del>${e(item.before)}</del></div>
        <div class="diff"><b>Text propus</b><ins>${e(item.after)}</ins></div>`}
      <p class="hint">${stale?'Pagina s-a schimbat între timp. Respinge propunerea și solicită una nouă pentru versiunea curentă.':
        `Dacă aprobi propunerea, toate modificările devin publice imediat. Acestea vor apărea în istoric sub numele tău, ${mcpOwner()}.`}</p>`;
  modal(revoke?'Revoci accesul aplicației?':'Verifică propunerea MCP',`<div class="mcp-review">
    ${body}${!revoke && !stale && item.verification?'<label><input type="checkbox" id="verify-content"> Am verificat sursa și aprobarea informațiilor tehnice sau juridice.</label>':''}
    ${errorBox}<footer>${revoke?button('close','Anulează',null,'outline'):button('mcp-reject','Respinge',null,'outline')}
      ${stale?'':button('mcp-confirm',revoke?'Revocă accesul':'Aprobă și publică',revoke?null:'check')}</footer></div>`,true);
  const verification=dialog.querySelector('#verify-content');
  if(verification) {
    const confirm=dialog.querySelector('[data-action="mcp-confirm"]');
    confirm.disabled=true;
    verification.onchange=()=>{confirm.disabled=!verification.checked;};
  }
  for (const b of dialog.querySelectorAll('.mcp-review [data-action^="mcp-"]')) {
    b.addEventListener('click',async ()=>{
      const approve=b.dataset.action==='mcp-confirm';
      const buttons=dialog.querySelectorAll('button');
      buttons.forEach(el=>el.disabled=true);
      try {
        if (revoke) await api('mcp-revoke',{id:item.id});
        else await api('mcp-review',{id:item.id,approve,version:state.version,
          ...(approve && verification?{verified:verification.checked}:{})});
        showMessage(revoke?'Accesul a fost revocat.':approve?'Modificările au fost publicate.':'Propunerea a fost respinsă.');
        await render();
      } catch (error) {
        if (!b.isConnected) return;
        dialog.querySelector('.error').textContent=error.status===409?'Datele s-au schimbat. Actualizează lista și verifică din nou.':error.message;
        buttons.forEach(el=>el.disabled=false);
      }
    });
  }
}
function mcpDestination(value) {
  const url=new URL(value);
  const local=url.protocol==='http:' && ['127.0.0.1','[::1]'].includes(url.hostname);
  if ((url.protocol!=='https:' && !local) || url.username || url.password || url.hash) throw Error();
  return url;
}
async function mcpConsent(ids,ticket) {
  const [requestId]=ids;
  const fail=()=>{
    document.title='Cerere indisponibilă · Magnum Robotics';
    app.innerHTML=`<main class="mcp-consent panel">${brand}<h1>Cerere indisponibilă</h1>
      <p class="sub" role="alert">Nu am putut verifica cererea. Reia conectarea din aplicația ta.</p>
      <a class="outline" href="/admin/#mcp">Înapoi la administrare</a></main>`;
  };
  if (!mcpEnabled() || ids.length!==1 || !/^[a-zA-Z0-9_-]{43}$/.test(requestId)) return fail();
  let destination,consent;
  try {
    consent=await api('mcp-consent',{request:requestId});
    if (typeof consent.write!=='boolean' || ['browse','content'].some(k=>k in consent && typeof consent[k]!=='boolean')) throw Error();
    destination=mcpDestination(consent.redirect);
  } catch {
    if (ticket===request) fail();
    return;
  }
  if (ticket!==request) return;
  window.history.replaceState(null,'','/admin/');
  document.title='Conectare MCP · Magnum Robotics';
  app.innerHTML=`<main class="mcp-consent panel">
    ${brand}<h1 tabindex="-1">Permiți conectarea prin MCP?</h1>
    <p class="sub">Verifică adresa aplicației. Permite accesul doar dacă ai inițiat această conectare și recunoști destinația.</p>
    <div class="mcp-account"><span class="avatar">${initials(state.me.name)}</span><strong>${mcpOwner()}</strong></div>
    <small>Adresa de redirecționare a aplicației</small><code dir="ltr">${e(consent.redirect)}</code>
    <h2>Acces solicitat</h2>
    <ul>${mcpScopes(consent).map(text=>`<li>${text}</li>`).join('')}</ul>
    <small>Poți revoca accesul oricând din „Conexiuni MCP”.</small>
    <footer>${button('mcp-deny','Refuză',null,'outline')}${button('mcp-allow','Permite accesul','arrow')}</footer>
  </main>`;
  app.querySelector('h1').focus();
  const buttons=app.querySelectorAll('footer button');
  for (const b of buttons) b.addEventListener('click',async ()=>{
    if (ticket!==request) return;
    buttons.forEach(el=>el.disabled=true);
    try {
      const reply=await api('mcp-authorize',{request:requestId,approve:b.dataset.action==='mcp-allow'});
      const target=mcpDestination(reply.location);
      if (target.origin!==destination.origin || target.pathname!==destination.pathname) throw Error();
      for (const [key,value] of destination.searchParams) {
        if (!target.searchParams.has(key,value)) throw Error();
      }
      if (ticket===request) location.assign(target.href);
    } catch {
      if (ticket===request) fail();
    }
  });
}
function cards(stats) {
  return `<div class="stats">${stats.map(([ico,label,n])=>`<div><span class="tile">${icon(ico,21)}</span><div><small>${label}</small><strong>${e(n)}</strong></div></div>`).join('')}</div>`;
}
function notificationCard() {
  if (!canEditNotifications()) return '';
  const {recipient,available} = state.notifications;
  return `<section class="panel notifications" aria-labelledby="notifications-title">
    <div>
      <div class="setting-title">${icon('mail')}<h2 id="notifications-title">E-mail</h2>
        ${flag(available && recipient,'Activat',recipient?'Trimitere suspendată':'Dezactivat')}</div>
      <small>Destinatarul celor patru formulare de contact</small>
      ${recipient?`<bdi>${e(recipient)}</bdi>`:''}
      ${available?'':'<small>Poți salva adresa, dar sistemul nu trimite e-mailuri în acest mediu.</small>'}
    </div>
    ${button('notifications',recipient?'Schimbă adresa':'Adaugă destinatar',recipient?'edit':'settings','outline')}
  </section>`;
}
function editNotifications() {
  if (!canEditNotifications()) return;
  const {recipient,available} = state.notifications;
  modal('Setări de e-mail',form('notifications',`<label>Adresă de e-mail pentru notificări
    <input name="recipient" type="email" maxlength="254" value="${e(recipient)}" autocomplete="off"
      spellcheck="false" autocapitalize="none" aria-describedby="recipient-help"></label>
    <small id="recipient-help">Mesajele din toate cele patru formulare de contact ajung la această adresă. Pentru a opri trimiterea, șterge adresa și salvează modificările.</small>
    ${available?'':'<p class="hint">Poți salva adresa, dar sistemul nu trimite e-mailuri în acest mediu.</p>'}`));
}
function overview() {
  const s = state.site;
  const stats = [['site','Pagini',s.pages],['cube','Modele de roboți',s.products],['mail','Solicitări',s.total]];
  if (state.users) stats.push(['users','Conturi active',state.users.filter(u=>u.active).length]);
  return `${cards(stats)}
    <div class="grid"><div>
      <section class="banner panel">
        <div><p class="eyebrow">Site &nbsp; / &nbsp; RO</p><h2>Magnum Robotics</h2>
          <p>Versiunea curentă &nbsp; #${s.id} <span>·</span> <time>${date(s.stamp)}</time></p>
          ${can('site') && s.intro!==null?button('site','Editează pagina principală','edit','white'):'<a class="white" href="/ro/" target="_blank" rel="noopener">Deschide pagina principală '+icon('external')+'</a>'}
        </div><img src="/img/orionstar-greetingbot-ad-fata-800.webp" alt="">
      </section>
      ${notificationCard()}
      ${can('history')?`<section class="panel activity"><div class="heading"><h2>Modificări recente</h2><a href="#history">Vezi tot ${icon('arrow',16)}</a></div>${events(state.history.slice(0,4))}</section>`:`<section class="panel"><div class="heading"><h2>Introducerea de pe pagina principală</h2></div><p class="copy" lang="ro">${e(s.intro)}</p></section>`}
    </div>
    <section class="panel models"><div class="heading"><h2>Catalog</h2><a href="/ro/roboti/" target="_blank" rel="noopener">Deschide ${icon('external',16)}</a></div>
      ${s.models.map(m=>`<a class="model" href="/ro/roboti/${encodeURIComponent(m.slug)}/" target="_blank" rel="noopener"><span>${m.image?`<img src="${e(m.image)}" alt="">`:icon('cube')}</span><div>${e(m.name)}<small lang="ro">${e(m.type)}</small></div>${icon('external',17)}</a>`).join('') || '<p class="empty">Nu există modele publicate.</p>'}
    </section></div>`;
}
const metrics = {views:'Vizualizări',inquiries:'Solicitări'};
const count = n => Number(n).toLocaleString('ro-RO',{maximumFractionDigits:1});
const shortDate = iso => new Date(iso+'T00:00:00Z').toLocaleDateString('ro-RO',{month:'short',day:'numeric',timeZone:'UTC'});
function periodControl() {
  return `<div class="period">
    <div class="switch" role="group" aria-label="Perioadă">${[7,30].map(n=>`<button data-action="period/${n}" aria-pressed="${period===n}">Ultimele ${n} zile</button>`).join('')}</div>
    <button class="outline" aria-label="Actualizează statisticile" title="Actualizează" data-action="refresh">${icon('refresh')}</button>
  </div>`;
}
function dailyReport(days) {
  const rows = days.map(d=>[d.date,Number(d.views),Number(d.inquiries)]);
  const csv = ['Data (UTC);Vizualizări;Solicitări',...rows.map(row=>row.join(';'))].join('\r\n');
  return `<div class="daily"><details><summary>Date zilnice</summary>
    <table><thead><tr><th>Ziua (UTC)</th><th>Vizualizări</th><th>Solicitări</th></tr></thead>
      <tbody>${rows.slice().reverse().map(([date,views,inquiries])=>`<tr><th scope="row">${shortDate(date)}</th><td>${count(views)}</td><td>${count(inquiries)}</td></tr>`).join('')}</tbody></table>
    </details><a href="data:text/csv;charset=utf-8,${encodeURIComponent('\ufeff'+csv)}" download="magnum-${e(days[0].date)}-${e(days.at(-1).date)}.csv">${icon('download',16)} Descarcă CSV</a>
  </div>`;
}
function chart(days) {
  const peak = Math.max(...days.map(day=>day[metric]));
  const scale = peak && Math.ceil(peak / 4)*4;
  const selected = days.findLastIndex(d=>d[metric]===peak);
  const controls = Object.entries(metrics).map(([key,label])=>`<button data-action="metric/${key}" aria-pressed="${key===metric}">${label}</button>`).join('');
  const points = days.map((d,i)=>{
    const height = scale ? 100*d[metric]/scale : 0;
    const label = shortDate(d.date)+' · '+metrics[metric]+' · '+count(d[metric]);
    return `<button type="button" class="bar" data-action="bar/${i}" title="${label}" aria-label="${label}" aria-pressed="${i===selected}" tabindex="${i===selected?'0':'-1'}">
        <svg aria-hidden="true" width="100%" height="100%"><rect y="${100-height}%" width="100%" height="${height}%" rx="3"/></svg></button>`;
  }).join('');
  const ticks = days.length===7 ? days : [days[0],days[9],days[19],days.at(-1)];
  return `<div class="switch metrics" role="group" aria-label="Indicator">${controls}</div>
    ${peak?`<div class="readout"><span>${shortDate(days[selected].date)}</span> <b>${count(peak)}</b></div>
      <div class="chart ${metric}"><div class="axis">${[4,3,2,1,0].map(n=>`<span>${count(scale*n/4)}</span>`).join('')}</div>
      <div class="bars" role="group" aria-label="Valori zilnice. Folosește săgețile pentru a schimba ziua.">${points}</div>
      <div class="ticks" aria-hidden="true">${ticks.map(d=>`<span>${days.length===7?Number(d.date.slice(-2)):shortDate(d.date)}</span>`).join('')}</div></div>`:
      `<div class="no-data"><span class="tile">${icon(metric==='views'?'analytics':'mail',23)}</span>
        <strong>${metric==='views'?'Încă nu există vizualizări':'Încă nu există solicitări'}</strong>
        <small>${metric==='views'?'Aici vei vedea traficul înregistrat cu acordul vizitatorilor.':'Nu s-au trimis formulare în această perioadă.'}</small></div>`}`;
}
function pageLink(path) {
  if (!/^\/(?:ro|hu|en)\/(?:[a-z0-9-]+\/)*$/.test(path)) return e(path);
  const pages = {'/ro/':'Acasă','/ro/roboti/':'Catalog','/ro/ghid/':'Ghid de alegere','/ro/compara/':'Compară modele','/ro/contact/':'Contact'};
  const name = pages[path] || state.site.models.find(model=>'/ro/roboti/'+model.slug+'/'===path)?.name;
  return `<a href="${e(path)}" target="_blank" rel="noopener"><span>${name?e(name)+'<small>'+e(path)+'</small>':e(path)}</span>${icon('external',14)}</a>`;
}
function analytics() {
  const a = state.analytics;
  if (!a) return `<section class="panel"><div class="heading" role="alert">Nu am putut încărca statisticile. ${button('refresh','Încearcă din nou','refresh','outline')}</div></section>`;
  const {days,topPages,totalViews,totalInquiries,measurementId,gaActive} = a;
  const stats = [['eye','Vizualizări de pagină',count(totalViews)],['analytics','Media zilnică',count(totalViews/days.length)],['mail','Solicitări',count(totalInquiries)]];
  const gaStatus = measurementId ? 'ID salvat' : 'Dezactivat';
  return `${cards(stats)}
    <div class="grid insights">
      <section class="panel timeline">
        <div class="heading"><div><h2>Trafic zilnic</h2><small>Statistici interne · ${shortDate(days[0].date)} – ${shortDate(days.at(-1).date)} · UTC</small></div></div>
        <div id="chart">${chart(days)}</div>${dailyReport(days)}
      </section>
      <div class="reports"><section class="panel popular">
        <div class="heading"><h2>Cele mai vizitate pagini</h2></div>
        ${topPages.length?`<ol>${topPages.map(({path,views})=>`<li><div>${pageLink(path)}
          <strong>${count(views)}</strong></div><progress aria-label="Ponderea vizualizărilor pentru ${e(path)} în total" value="${Number(views)}" max="${Number(totalViews)}"></progress></li>`).join('')}</ol>`:
          '<p class="empty">După prima vizualizare înregistrată, vei vedea aici cele mai vizitate pagini.</p>'}
      </section>
    <section class="panel tracking">
      <div class="setting-title"><h2>Google Analytics 4</h2>${flag(gaActive,'Activat',gaStatus)}</div>
      <p>${gaActive?'Colectarea datelor începe doar prin HTTPS, după ce vizitatorul își dă acordul.':measurementId?'Colectarea datelor este suspendată în acest mediu. ID-ul funcționează doar pe un server cu HTTPS.':'Nu trimitem date statistice către Google.'}${can('settings')&&measurementId?` <b>${e(measurementId)}</b>`:''}</p>
      ${can('settings')?button('ga',measurementId?'Setări':'Configurează ID-ul','settings','outline'):''}
    </section></div></div>
    <p class="explanation">Înregistrăm vizualizările cu acordul vizitatorilor, independent de Google Analytics. Numărăm ca solicitări doar formularele trimise cu succes.</p>`;
}
function editAnalytics() {
  const id = state.analytics.measurementId || '';
  modal('Google Analytics 4',form('analytics',`<label>ID de măsurare
    <input name="measurementId" type="text" value="${e(id)}" placeholder="G-XXXXXXXXXX" pattern="G-[A-Z0-9]{6,20}" title="G- urmat de 6–20 de litere mari sau cifre" spellcheck="false" autocomplete="off"></label>
    <small>Introdu doar ID-ul care începe cu G-. Pentru dezactivare, șterge ID-ul și salvează modificările.</small>
    <p class="hint">Google Analytics colectează date doar pe server, prin HTTPS și cu acordul vizitatorului. Statisticile interne funcționează independent.</p>`));
}
function selectDay(bar) {
  const previous = document.querySelector('.bar[aria-pressed=true]');
  previous.setAttribute('aria-pressed','false');
  previous.tabIndex=-1;
  bar.setAttribute('aria-pressed','true');
  bar.tabIndex=0;
  const day = state.analytics.days[Number(bar.dataset.action.split('/')[1])];
  document.querySelector('.readout span').textContent=shortDate(day.date);
  document.querySelector('.readout b').textContent=count(day[metric]);
}
function applicant(r) {
  return `<span class="identity"><bdi>${e(r.name)}</bdi><small><bdi>${e(r.email)}</bdi></small></span>`;
}
function users() {
  const pending = state.registrations;
  const requests = pending?.length?`<section class="panel registrations" aria-labelledby="registration-title">
    <div class="heading"><h2 id="registration-title">Cereri în așteptare</h2><span class="request-count">${pending.length}</span></div>
    <div class="registration-list">${pending.map(r=>`<button type="button" class="registration" data-action="review/${r.id}">
      <span class="avatar" aria-hidden="true">${initials(r.name)}</span>${applicant(r)}
      <span class="revision">${date(r.stamp)}</span>
      <span class="review-link">Verifică ${icon('next',16)}</span>
    </button>`).join('')}</div>
    </section>`:'';
  return requests+`<section class="panel list">
    <div class="heading"><h2>Toate conturile <span class="count">${state.users.length}</span></h2>
    <div class="search">${icon('search',17)}<input type="search" aria-label="Caută utilizatori" placeholder="Nume sau e-mail"></div></div>
    ${state.users.map(u=>`<div class="person"><span class="avatar">${initials(u.name)}</span>
      <div class="identity">${e(u.name)}${u.id===state.me.id?' (tu)':''}<small>${e(u.email)}</small></div>
      <span>${e(group(u.role).name)}</span>${flag(u.active)}
      ${editable(u)?button('user/'+u.id,'Editează','edit','outline'):icon('lock')}</div>`).join('')}
    <p class="empty" hidden>Nu am găsit rezultate.</p>
    </section>`;
}
function roles() {
  return `<section class="panel list"><div class="heading"><h2>Roluri și permisiuni</h2></div>
    ${state.roles.map(g=>`<div class="group"><div class="tile">${icon('role')}</div><div class="identity">${e(g.name)}
      ${g.archived?flag(false,'','Arhivat'):''}
      <small>${g.permissions.map(p=>e(state.permissions[p])).join(' · ') || 'Acces doar la prezentarea generală.'}</small></div>
      ${roleEditable(g)?button('role/'+g.id,'Editează','edit','outline'):`<span class="locked">${icon('lock',16)} ${g.id===1?'Protejat':'Restricționat'}</span>`}</div>`).join('')}</section>`;
}

function history() {
  const tabs = {'':'Toate',deployment:'Publicări',site:'Site'};
  if (can('users')) tabs.user='Utilizatori';
  if (can('roles')) tabs.role='Roluri';
  if (can('settings')) tabs.settings='Google Analytics';
  if (canEditNotifications()) tabs.notifications=kinds.notifications;
  return `<section class="panel activity"><div class="filters">${Object.entries(tabs).map(([k,label])=>`<button data-action="filter/${k}" aria-pressed="${kind===k}">${label}</button>`).join('')}</div>
    ${state.history.length?`<div class="search revisions">${icon('search',17)}<input type="search" aria-label="Caută în istoricul afișat după nume, câmp, text, pagină, fișier sau identificator" placeholder="Caută în istoric"></div>`:''}
    ${events(state.history)}
    <p class="empty" hidden>Nu am găsit rezultate pe această pagină.</p>
    ${offset || state.more ? `<div class="pager">${offset?button('newer','Mai noi','back','outline'):''}${state.more?button('older','Mai vechi','arrow','outline'):''}</div>`:''}</section>`;
}
function title(r) {
  if (r.kind==='deployment') return r.after.action==='rollback'?'Revenire':'Publicare';
  if (r.source) return 'Versiune restaurată · #'+r.source;
  if (r.kind==='settings') return r.after.measurementId?'Google Analytics configurat':'Google Analytics dezactivat';
  if (r.kind==='notifications') return r.after.recipient?'Adresă de notificare configurată':'Trimitere de e-mailuri dezactivată';
  if (r.kind==='site' && r.edits?.length) return 'Conținut actualizat · '+editCounts(r.edits);
  if (r.kind==='site') return r.actorId ? 'Introducerea de pe pagina principală a fost modificată' : 'Versiune a site-ului salvată';
  if (!r.before) return kinds[r.kind]+' creat';
  if (r.passwordChanged && JSON.stringify(r.before)===JSON.stringify(r.after)) return 'Parolă schimbată';
  if (r.kind==='user' && r.before.active !== r.after.active) return r.after.active?'Cont activat':'Cont dezactivat';
  if (r.kind==='role' && r.before.archived !== r.after.archived) return r.after.archived?'Rol arhivat':'Rol activat';
  return kinds[r.kind]+' modificat';
}
const mcpActor = r => r.kind==='site' && r.channel==='mcp' ? ' · MCP · ID '+e(r.actorId) : '';
function events(list) {
  return list.map(r=>r.kind==='deployment'?deploymentRow(r):`<button class="event" data-action="diff/${r.id}">
    <span class="tile ${r.kind}">${icon(r.source?'history':r.kind==='notifications'?'mail':r.kind,18)}</span>
    <span class="identity">${title(r)}${r.after.name?' · '+e(r.after.name):''}
      ${r.kind==='site' && r.edits?.length?editSummary(r.edits):''}
      <small>${e(r.actor)}${mcpActor(r)} &nbsp;·&nbsp; ${date(r.stamp)}</small></span>
    <span class="revision">#${r.id}</span>${icon('next',16)}</button>`).join('') || '<p class="empty">Nu există modificări de afișat.</p>';
}
function present(key,value) {
  if ((key==='measurementId' || key==='recipient') && !value) return 'Dezactivat';
  if (value==null) return '—';
  if (key==='role') return e(group(value)?.name || '#'+value);
  if (key==='active') return value?'Activ':'Dezactivat';
  if (key==='archived') return value?'Arhivat':'Disponibil';
  if (key==='permissions') return value.map(p=>e(state.permissions[p])).join(' · ') || 'Doar prezentarea generală';
  if (key==='build') return e(value.slice(0,12));
  return e(value);
}
function comparison(a,b) {
  return Object.keys(labels).filter(k=>k in b && JSON.stringify(a?.[k])!==JSON.stringify(b[k])).map(k=>
    `<div class="diff"><b>${labels[k]}</b>${a?`<del>${present(k,a[k])}</del>`:''}<ins>${present(k,b[k])}</ins></div>`).join('');
}
function modal(title,body,wide=false) {
  dialog.classList.toggle('wide',wide);
  dialog.innerHTML = `<div class="modal-head"><h2 id="modal-heading">${title}</h2><button aria-label="Închide" data-action="close">${icon('close',22)}</button></div>${body}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function form(action,body,submit='Salvează',id) {
  return `<form method="post" data-form="${action}" data-id="${id || ''}">${body}${errorBox}<footer>${button('close','Anulează',null,'outline')}<button class="primary">${submit}</button></footer></form>`;
}
const commitId = value => typeof value==='string' && /^[a-f0-9]{40}$/.test(value);
const shortId = value => commitId(value)?value.slice(0,8):'Necunoscută';
const githubUser = user => `@${e(user.login)}${user.id?' · ID '+e(user.id):''}`;
function deploymentSearch({actorId,after:d}) {
  return [actorId,d.sha,d.previous,d.repo,d.run,d.github?.login,d.github?.id,d.triggeredBy,
    ...(d.authors || []).flatMap(a=>[a.login,a.id]),...(d.files || [])].join(' ');
}
function deploymentRow(r) {
  const d=r.after;
  const badge=d.status==='failed'?'<span class="flag failed">Eșuată</span>':r.active?flag(true,'Activă'):'';
  return `<button class="event release-row" data-action="diff/${r.id}">
    <span class="tile deployment">${icon(d.action==='rollback'?'history':'deployment',18)}</span>
    <span class="identity">
      <span class="release-title">${title(r)} <code>${shortId(d.sha)}</code>${badge}</span>
      ${d.summary?`<span class="release-summary">${e(d.summary)}</span>`:''}
      <small>${e(r.actor)} &nbsp;·&nbsp; ${date(r.stamp)}</small>
    </span>
    <span class="revision">#${r.id}</span>${icon('next',16)}</button>`;
}
function canRollback(r) {
  return r?.kind==='deployment' && r.active && r.after.status==='success' &&
    commitId(r.restoreTarget) && r.restoreTarget===r.after.previous &&
    state.me.role===1 && can('history') && can('restore');
}
function deploymentDetails(r,confirm) {
  const d=r.after;
  const label=title(r)+' · #'+r.id;
  if (confirm && canRollback(r)) {
    modal('Revino la versiunea anterioară',form('rollback',`
      <p class="sub">Versiunea <code>${shortId(d.sha)}</code> va fi înlocuită cu <code>${shortId(r.restoreTarget)}</code>.</p>
      <p class="hint">Se va crea o copie de siguranță înainte de revenire. Site-ul, panoul de administrare și serverul vor folosi codul anterior. Conturile, solicitările, fișierele încărcate și setările se păstrează.</p>
      <small>Panoul se va reîncărca. Versiunile mai vechi pot avea alte funcții.</small>
      ${keyInput('current','Parola actuală','current-password')}
      <p class="rollback-progress" role="status"></p>`,'Confirmă revenirea',r.id));
    dialog.querySelector('[name="current"]').focus({preventScroll:true});
    return;
  }
  const repo = typeof d.repo==='string' && /^[a-z0-9][a-z0-9-]*\/[a-z0-9_-][a-z0-9_.-]*$/i.test(d.repo)
    ? 'https://github.com/'+d.repo : '';
  const compare = repo && commitId(d.sha) && commitId(d.previous) && d.previous!==d.sha;
  const github = (path,text) => `<a href="${repo}/${path}" target="_blank" rel="noopener noreferrer">${text} ${icon('external',15)}</a>`;
  const versions = (text,sha) => `<div><small>${text}</small><code title="${e(sha)}">${shortId(sha)}</code></div>`;
  const row = (key,value) => `<div><dt>${key}</dt><dd>${value}</dd></div>`;
  const files=d.files || [];
  const count=d.total ?? files.length;
  const partial=d.truncated || count>files.length;
  const backup=d.backupAt ? `${date(d.backupAt,true)}<small>${r.backupAvailable?'Disponibilă':'Nu mai este disponibilă în ultimele trei copii automate'}</small>` : 'Fără dată înregistrată';
  const action=d.source==='mcp'?'Cont MCP':'Cont administrator';
  const actor=`${e(r.actor)}${r.actorId?' · ID '+e(r.actorId):''}`;
  const failed=d.status==='failed';
  modal(label,`<div class="release-details">
    <div class="release-title">${failed?'<span class="flag failed">Eșuată</span>':flag(true,r.active?'Activă':'Finalizată')}
      <span>${date(r.stamp,true)}</span></div>
    ${d.summary?`<p class="release-description">${e(d.summary)}</p>`:''}
    <div class="release-versions">
      ${versions('Versiune anterioară',d.previous)}${icon('arrow',18)}
      ${versions(failed?'Versiune încercată':d.action==='rollback'?'Versiune restaurată':'Versiune publicată',d.sha)}
    </div>
    <dl>
      ${r.actorId || d.source==='mcp'?row(action,actor):!d.github?row('Inițiată de',actor):''}
      ${d.github?row('Cont GitHub',githubUser(d.github)):''}
      ${d.triggeredBy?row('Relansată de','@'+e(d.triggeredBy)):''}
      ${d.authors?.length?row('Autori GitHub',d.authors.map(githubUser).join('<br>')):''}
      ${row('Copie de siguranță',backup)}
    </dl>
    ${count || partial?`<details><summary>Fișiere modificate (${e(count)}${partial?', listă parțială':''})</summary>
      <ul>${files.map(f=>`<li><code>${e(f)}</code></li>`).join('')}</ul></details>`:''}
    ${repo?`<div class="release-links">
      ${compare?github('compare/'+d.previous+'..'+d.sha,'Compară pe GitHub'):commitId(d.sha)?github('commit/'+d.sha,'Vezi pe GitHub'):''}
      ${/^[1-9][0-9]*$/.test(d.run)?github('actions/runs/'+d.run,'Rulare #'+d.run):''}
    </div>`:''}
    <footer>${button('close','Închide',null,'outline')}${canRollback(r)?button('confirm/'+r.id,'Revino la versiunea anterioară','history'):''}</footer>
  </div>`,true);
}
function details(id,confirm=false) {
  const r = state.history.find(x=>x.id===id);
  if (r.kind==='deployment') return deploymentDetails(r,confirm);
  const target = r.after;
  const current = r.kind==='user'?state.users?.find(u=>u.id===r.entity):r.kind==='role'?group(r.entity):state[r.kind];
  const contentChanged = r.kind==='site' && (current?.contentVersion || '')!==(target.contentVersion || '');
  const canRestore = can('restore') && r.id!==r.latest && current && (contentChanged || comparison(current,target)) &&
    (!contentChanged || can('content')) &&
    !(r.kind==='user' && target.id===state.me.id && (!target.active || target.role!==state.me.role)) &&
    (r.kind==='site'?can('site'):r.kind==='settings'?can('settings'):r.kind==='notifications'?canEditNotifications():
      r.kind==='user'?can('users') && editable(current) && editable(target) &&
        (!ownerOnlyContent(group(target.role)) || (target.role===current.role && (current.active || !target.active))):
        can('roles') && roleEditable(current) && roleEditable(target) && !ownerOnlyContent(target));
  const meta = `<p class="sub">${title(r)}${target.name?' · '+e(target.name):''}<br>${e(r.actor)}${mcpActor(r) || (r.actorId?' (#'+e(r.actorId)+')':'')} · ${date(r.stamp,true)}</p>`;
  if (confirm && canRestore) {
    const hint = r.kind==='site'?'Întregul site va reveni la această versiune. Solicitările și conturile se păstrează.':
      r.kind==='settings'?'Setările Google Analytics se vor schimba. Statisticile interne se păstrează.':
      r.kind==='notifications'?'Destinatarul se va schimba pentru toate cele patru formulare de contact.':
      r.kind==='user'?'Profilul și drepturile de acces se pot schimba. Parola actuală se păstrează.':'Modificarea se aplică tuturor utilizatorilor cu acest rol.';
    modal('Restaurare · #'+r.id,form('restore',`${meta}<p class="hint">${hint} Se va crea o versiune nouă.</p>
      <h3>Valori actuale și valori de restaurat</h3>${comparison(current,target)}
      ${contentChanged?`<div class="diff"><b>Conținutul paginilor și al catalogului</b>
        <del>Versiunea actuală · #${e(current.id)}</del><ins>Versiunea de restaurat · #${e(r.id)}</ins></div>`:''}`,'Restaurează',id),true);
    return;
  }
  modal(kinds[r.kind]+' · #'+id,`${meta}
    <h3>${r.before?'Valori anterioare și valori salvate':'Valori salvate'}</h3>
    ${comparison(r.before,target)}
    ${r.kind==='site' && r.edits?.length?editDiffs(r.edits):''}
    ${r.passwordChanged?'<p class="hint">Parola a fost schimbată. Parolele nu pot fi restaurate.</p>':''}
    ${r.changes?.length?`<details><summary>Pagini și fișiere afectate (${r.changes.length})</summary>${r.changes.map(p=>`<small>${e(p)}</small>`).join('')}</details>`:''}
    <footer>${r.latest===id?flag(true,'Versiunea curentă'):''}${canRestore?button('confirm/'+id,'Restaurează versiunea','history'):button('close','Închide',null,'outline')}</footer>`,true);
}
function reviewRegistration(id,reject=false) {
  const r = state.registrations?.find(item=>item.id===id);
  if (!r) return;
  const summary = `<div class="applicant">${applicant(r)}<small>Trimisă la ${date(r.stamp)}</small><p>Numărul cererii <b>${e(r.reference)}</b></p></div>`;
  if (reject) {
    modal('Respingi cererea?',summary+form('reject',
      '<p>Cererea va fi eliminată din listă. Solicitantul nu va primi acces.</p>','Respinge',id));
    dialog.querySelector('[data-action="close"]').focus();
    return;
  }
  const available = state.roles.filter(g=>g.id!==1 && !g.archived && grant(g));
  const approve = available.length?form('approve',
    `<label>Rol<select name="role" required>
      <option value="">Alege un rol</option>
      ${available.map(g=>`<option value="${g.id}">${e(g.name)}</option>`).join('')}</select></label>
      <small>După aprobare, solicitantul se va putea autentifica cu acest rol.</small>`,'Aprobă',id):
    '<p class="sub">Pentru a aproba cererea, creează mai întâi un rol disponibil.</p>';
  modal('Verifică cererea de înregistrare',summary+
    '<p class="hint">Adresa de e-mail nu a fost verificată. Cere solicitantului numărul cererii printr-un canal de contact cunoscut. Aprobă cererea doar dacă numerele coincid.</p>'+
    approve+button('reject/'+id,'Respinge cererea','close','reject-request'));
}
function editUser(id) {
  const u = state.users.find(x=>x.id===id);
  const mine = id===state.me.id;
  const available = state.roles.filter(g=>!g.archived && grant(g) && (g.id===u?.role || !ownerOnlyContent(g)));
  modal(u?'Editează utilizatorul':'Utilizator nou',form('user',
    nameInput(u?.name)+emailInput(u?.email)+
    `<label>Rol<select name="role" required ${mine?'disabled':''}>
      <option value="">Alege un rol</option>
      ${available.map(g=>`<option value="${g.id}" ${u?.role===g.id?'selected':''}>${e(g.name)}</option>`).join('')}</select></label>
    ${mine?'':keyInput('password',u?'Parolă nouă (opțional)':'Parolă','new-password',!u)+'<small>Folosește cel puțin 12 caractere.</small>'}
    <label class="choice"><input type="checkbox" name="active" ${!u||u.active?'checked':''} ${mine?'disabled':''}>Cont activ</label>`,
    u?'Salvează':'Creează',id));
}
function editRole(id) {
  const g = group(id);
  const restricted=g && ownerOnlyContent(g);
  modal(g?'Editează rolul':'Rol nou',form('role',
    `<label>Denumirea rolului<input name="name" maxlength="60" required value="${e(g?.name)}"></label>
    <fieldset><legend>Permisiuni</legend><small>Toate conturile active au acces la prezentarea generală.</small>
    ${Object.entries(state.permissions).map(([p,label])=>`<label class="choice">
      <input type="checkbox" name="permissions" value="${p}" ${can(p) && (p!=='content' || state.me.role===1 || restricted)?'':'disabled'} ${g?.permissions.includes(p)?'checked':''}>${e(label)}</label>`).join('')}</fieldset>
    ${state.permissions.content && state.me.role!==1?'<small>Doar administratorul poate acorda sau păstra permisiunea de a modifica paginile și catalogul prin MCP.</small>':''}
    ${g?`<label class="choice"><input type="checkbox" name="archived" ${g.archived?'checked':''}>Arhivează rolul</label>`:''}`,
    g?'Salvează':'Creează',id));
  if (restricted) dialog.querySelector('.primary').disabled=true;
}
function showMessage(message) {
  clearTimeout(toastTimer);
  notice.textContent = message;
  toastTimer = setTimeout(()=>notice.textContent='',3600);
}
async function api(path,body) {
  const response = await fetch('/admin/api/'+path,body?{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  }:{cache:'no-store'}).catch(()=>{ throw Error('Verifică conexiunea la internet și încearcă din nou.'); });
  if (response.status===401 && !path.startsWith('state?') && path!=='mcp-consent') await render();
  const data = await response.json().catch(()=>null);
  if (!response.ok || !data) {
    const error = Error(data?.error || 'Serverul nu este disponibil momentan. Încearcă din nou mai târziu.');
    error.status = response.status;
    throw error;
  }
  return data;
}
async function render() {
  const ticket = ++request;
  try {
    const data = await api(`state?kind=${kind}&offset=${offset}`);
    if (ticket!==request) return;
    const ids=mcpRequests();
    if (!ids.length && data.me?.permissions.includes('analytics') && location.hash==='#analytics') {
      data.analytics = await api('analytics?days='+period).catch(()=>null);
    }
    if (ticket!==request) return;
    state = data;
    dialog.close();
    dialog.innerHTML='';
    if (state.me && ids.length) {
      app.innerHTML='<p class="loading" role="status">Verificăm cererea MCP…</p>';
      return await mcpConsent(ids,ticket);
    }
    app.innerHTML = state.me ? shell() : login();
  } catch (error) {
    if (ticket!==request) return;
    dialog.close();
    document.title = 'Pagină indisponibilă · Magnum Robotics';
    const message = state?.me ? error.message : accessError('state',error.status);
    app.innerHTML=`<main class="loading"><h1>Pagina nu este disponibilă</h1><p class="sub">${e(message)}</p><a href="/admin/">Încearcă din nou</a></main>`;
  }
}
function accessError(action,status) {
  if (status===429) return 'Încearcă din nou peste un minut.';
  if ((action==='register' && status===409) || (action==='login' && status===422 && state.setup)) return awaitingSetup;
  if (action==='register' && status===503) return 'Momentan nu putem primi cereri noi. Contactează administratorul site-ului.';
  if (status===403) return 'Acces refuzat. Verifică adresa site-ului sau contactează echipa tehnică.';
  if (status===422) return action==='login'?'Datele de autentificare sunt incorecte.':'Verifică datele introduse și încearcă din nou.';
  return 'Serverul nu este disponibil momentan. Încearcă din nou mai târziu.';
}
function checkAccessField(input) {
  const {name,value,validity,form} = input;
  const creating = form.dataset.form!=='login';
  const empty = {name:'Introdu numele complet.',email:creating?'Introdu adresa de e-mail.':'Introdu numele de utilizator sau adresa de e-mail.',password:'Introdu parola.'};
  let message = '';
  if (!value || (name!=='password' && !value.trim())) message = empty[name];
  else if (name==='email' && (validity.typeMismatch || (creating && !/@.+\..+/.test(value)))) message = 'Introdu o adresă de e-mail validă.';
  else if (creating && name==='password' && value.trim().length<12) message = 'Folosește cel puțin 12 caractere, fără a număra spațiile de la început și de la sfârșit.';
  else if (!validity.valid) message = 'Verifică acest câmp.';
  const error = document.getElementById(input.id+'-error');
  error.textContent = message;
  error.hidden = !message;
  input.setAttribute('aria-invalid',String(!!message));
  return !message;
}
document.addEventListener('invalid',event=>{
  const input = event.target;
  if (input.closest('dialog form')) {
    const {validity} = input;
    input.setCustomValidity(validity.typeMismatch ? 'Introdu o adresă de e-mail validă.' :
      validity.tooShort ? 'Folosește cel puțin 12 caractere.' :
      validity.patternMismatch ? input.title :
      input.name==='role' ? 'Alege un rol.' : 'Completează acest câmp.');
    return;
  }
  if (!input.closest('.entry')) return;
  event.preventDefault();
  checkAccessField(event.target);
  event.target.form.querySelector(':invalid')?.focus();
},true);
function capsLock(event) {
  if (!event.target.matches('#access-password')) return;
  event.target.closest('.access-field').querySelector('.caps').hidden =
    event.type==='focusout' || !event.getModifierState('CapsLock');
}
for (const type of ['keydown','keyup','focusout']) document.addEventListener(type,capsLock);
dialog.addEventListener('cancel',event=>{
  if (dialog.querySelector('[data-form=rollback] .primary:disabled, .mcp-review .primary:disabled')) event.preventDefault();
});
document.addEventListener('submit',async event=>{
  event.preventDefault();
  const f = event.target;
  const action = f.dataset.form;
  if (f.matches('.entry')) {
    const invalid = [...f.querySelectorAll('input')].filter(input=>!checkAccessField(input));
    if (invalid.length) return invalid[0].focus();
  }
  const data = new FormData(f);
  const body = Object.fromEntries(data);
  if (f.dataset.id) body.id = Number(f.dataset.id);
  if (action==='user'||action==='approve') {
    if (action==='user') body.active=f.elements.active.checked;
    body.role=Number(f.elements.role.value);
  } else if (action==='role') {
    body.permissions=data.getAll('permissions');
    body.archived=!!f.elements.archived?.checked;
  }
  const submit = f.querySelector('.primary');
  if (submit.disabled) return;
  submit.disabled=true;
  const error=f.querySelector('.error');
  error.textContent='';
  try {
    if (action==='register') {
      const {reference} = await api(action,body);
      registrationReceipt(f,reference);
      return;
    }
    if (action==='rollback') {
      const current=state.history.find(r=>r.id===body.id);
      if (!canRollback(current)) throw Error('Reîncarcă pagina și verifică versiunea activă.');
      const progress=f.querySelector('.rollback-progress');
      const close=dialog.querySelectorAll('[data-action=close]');
      close.forEach(b=>b.disabled=true);
      f.elements.current.value='';
      progress.textContent='Creăm copia de siguranță și verificăm versiunea anterioară…';
      try {
        const reply=await api(action,{id:current.id,version:state.version,current:body.current});
        if (!reply.ok || reply.revision!==current.restoreTarget) throw Error('Verifică versiunea activă înainte de a încerca din nou.');
        window.history.replaceState(null,'','/admin/#history');
        location.reload();
      } finally {
        close.forEach(b=>b.disabled=false);
        progress.textContent='';
      }
      return;
    }
    await api(action,{...body,version:state.version});
    if (action==='login') {
      kind='';offset=0;
      const tab=['#mcp','#history'].includes(location.hash)?location.hash:'';
      window.history.replaceState(null,'','/admin/'+(mcpRequests().length?location.search:tab));
    } else {
      offset=0;
      const messages = {restore:'Versiunea a fost restaurată.',approve:'Ai aprobat cererea. Contul este activ.',reject:'Ai respins cererea.'};
      showMessage(messages[action] || 'Modificările au fost salvate.');
    }
    await render();
  } catch (err) {
    error.textContent=f.matches('.entry')?accessError(action,err.status):err.message;
    submit.disabled=false;
  }
});
document.addEventListener('click',async event=>{
  if (event.target.closest('nav a[aria-current]')) {
    document.querySelector('.rail').classList.remove('expanded');
    document.querySelector('.mobile').setAttribute('aria-expanded','false');
  }
  const b = event.target.closest('[data-action]');
  if (!b) return;
  const [action,arg] = b.dataset.action.split('/');
  const id = Number(arg) || undefined;
  switch (action) {
    case 'menu': {
      const open = b.closest('.rail').classList.toggle('expanded');
      b.setAttribute('aria-expanded',String(open)); break;
    }
    case 'show': {
      const input = b.previousElementSibling;
      input.type = input.type==='password'?'text':'password';
      const visible = input.type==='text';
      b.setAttribute('aria-pressed',String(visible));
      b.setAttribute('aria-label',revealLabel(visible));
      b.innerHTML=icon(visible?'hidden':'eye',20);
      break;
    }
    case 'access-help': case 'access-tip': accessHelp(action==='access-tip'); break;
    case 'close': dialog.close(); dialog.innerHTML=''; break;
    case 'ga': editAnalytics(); break;
    case 'notifications': editNotifications(); break;
    case 'mcp-copy': await copyMcpUrl(); break;
    case 'mcp-connection': case 'mcp-proposal': reviewMcp(Number(arg),action==='mcp-connection'); break;
    case 'period': case 'refresh':
      if (action==='period') period=id;
      b.disabled=true;
      await render();
      document.querySelector(`[data-action="${b.dataset.action}"]`)?.focus({preventScroll:true});
      break;
    case 'metric':
      metric=arg;
      document.querySelector('#chart').innerHTML=chart(state.analytics.days);
      document.querySelector(`[data-action="metric/${metric}"]`).focus({preventScroll:true});
      break;
    case 'bar': selectDay(b); break;
    case 'review': case 'reject': reviewRegistration(id,action==='reject'); break;
    case 'user': editUser(id); break;
    case 'role': editRole(id); break;
    case 'diff': case 'confirm': details(id,action==='confirm'); break;
    case 'profile': modal('Contul meu',form('password',`<p class="sub">${e(state.me.name)}<br>${e(state.me.email)}</p>`+
      keyInput('current','Parola actuală','current-password')+keyInput('password','Parolă nouă')+
      '<small>Folosește cel puțin 12 caractere.</small>','Schimbă parola')); break;
    case 'site': modal('Editează pagina principală',form('site',`<label>Introducere în limba română<textarea name="intro" lang="ro" required rows="6" maxlength="500">${e(state.site.intro)}</textarea></label>
      <small>Modificările apar pe pagina principală imediat după salvare. Fișierul sursă rămâne neschimbat.</small>`,'Salvează versiunea'),true); break;
    case 'filter': kind=arg; offset=0; await render(); break;
    case 'older': case 'newer': offset+= action==='older'?20:-20; await render(); window.scrollTo(0,0); break;
    case 'logout':
      try { await api('logout',{}); location.replace('/admin/'); }
      catch (err) { showMessage(err.message); }
  }
});
const searchableText = text => text.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('ro-RO');
function changeSearch(item) {
  if (item.kind==='deployment') return deploymentSearch(item);
  const values=[item.id,item.actorId,...(item.changes || [])];
  if (item.kind==='site') values.push(item.before?.intro,item.after.intro);
  if (!item.kind) values.push(item.before,item.after);
  for (const edit of item.edits || []) values.push(edit.id,edit.group,edit.label,edit.before,edit.after,...editPaths(edit));
  return values.join(' ');
}
document.addEventListener('input',event=>{
  if (event.target.matches('.entry input')) {
    const input=event.target;
    input.form.querySelector('.error').textContent='';
    if (input.hasAttribute('aria-invalid')) checkAccessField(input);
    if (input.autocomplete==='new-password') {
      const hint=document.querySelector('#length-hint');
      const met=input.value.trim().length>=12;
      if (hint.classList.contains('met')!==met) {
        hint.classList.toggle('met',met);
        hint.querySelector('span').textContent=met?'Parola este suficient de lungă.':lengthHint;
      }
    }
    return;
  }
  if (event.target.matches('dialog input, dialog select, dialog textarea')) event.target.setCustomValidity('');
  if (event.target.name==='measurementId') {
    const input=event.target;
    const normalized=input.value.trim().toUpperCase();
    if (input.value!==normalized) {
      const start=input.selectionStart;
      input.value=normalized;
      input.setSelectionRange(start,start);
    }
  }
  if (event.target.name==='permissions') {
    const {value,checked,form} = event.target;
    if (value==='settings' && checked) form.querySelector('[value="analytics"]').checked=true;
    if (value==='analytics' && !checked && form.querySelector('[value="settings"]')) form.querySelector('[value="settings"]').checked=false;
    const content=form.querySelector('[value="content"]');
    if (value==='content' && checked) form.querySelector('[value="site"]').checked=true;
    if (value==='site' && !checked && content) content.checked=false;
    if (content && state.me.role!==1) form.querySelector('.primary').disabled=content.checked;
  }
  if (event.target.type!=='search') return;
  const query = searchableText(event.target.value.trim());
  const panel=event.target.closest('.panel');
  const items=panel.classList.contains('activity')?state.history:panel.classList.contains('proposals')?state.mcp.proposals:null;
  const selector=items?'.event':'.person';
  panel.querySelectorAll(selector).forEach((row,index)=>{
    const extra = items ? changeSearch(items[index]) : '';
    row.hidden=!searchableText(row.textContent+' '+extra).includes(query);
  });
  panel.querySelector('.empty').hidden=!!panel.querySelector(selector+':not([hidden])');
});
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && document.querySelector('.rail.expanded')) {
    document.querySelector('.mobile').click();
    document.querySelector('.mobile').focus();
    return;
  }
  const bar=event.target.closest('.bar');
  if (!bar || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
  event.preventDefault();
  const next=event.key==='ArrowLeft'?bar.previousElementSibling:event.key==='ArrowRight'?bar.nextElementSibling:
    event.key==='Home'?bar.parentElement.firstElementChild:bar.parentElement.lastElementChild;
  if (next) {selectDay(next);next.focus();}
});
window.addEventListener('hashchange',()=>{kind=''; offset=0;notice.textContent='';render();window.scrollTo(0,0);});
window.addEventListener('pageshow',event=>{if(event.persisted) render();});
render();
