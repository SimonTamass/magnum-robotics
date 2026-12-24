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
const brand = `<a class="brand" href="/admin/"><svg aria-hidden="true" viewBox="0 0 40 40"><path fill="currentColor" d="M12 0h16a12 12 0 0 1 12 12v25a3 3 0 0 1-3 3h-5V15a4 4 0 0 0-8 0v25h-8V15a4 4 0 0 0-8 0v25H3a3 3 0 0 1-3-3V12A12 12 0 0 1 12 0z"/></svg><span><b>Magnum</b> Robotics</span></a>`;
const names = {overview:'Áttekintés',analytics:'Statisztika',users:'Felhasználók',roles:'Szerepkörök',history:'Verzióelőzmények'};
const kinds = {site:'Weboldal',user:'Felhasználó',role:'Szerepkör',settings:'Google Analytics',notifications:'E-mail'};
const labels = {name:'Név', email:'E-mail-cím', role:'Szerepkör', active:'Állapot', permissions:'Jogosultságok', archived:'Hozzáférés',intro:'Bevezető',pages:'Oldalak',products:'Robotmodellek',build:'Weboldalverzió',measurementId:'GA4 mérési azonosító',recipient:'Értesítési e-mail-cím'};
const date = (stamp, seconds=false) => new Date(stamp).toLocaleString('hu-HU',{dateStyle:'medium',timeStyle:seconds?'medium':'short'});
const initials = name => e(name.trim().split(/\s+/).slice(0,2).map(p=>p[0]).join('').toUpperCase());
const button = (action,text,ico,cls='primary') => `<button type="button" class="${cls}" data-action="${action}">${ico?icon(ico,17):''}${text}</button>`;
const openSite = `<a class="outline" href="/ro/" target="_blank" rel="noopener">Weboldal megnyitása ${icon('external',16)}</a>`;
let state, page, kind='', offset=0, toastTimer, request=0;
let period=7, metric='views';
const hosted = () => state.environment === 'hosted';
const loopback = ['127.0.0.1','localhost','[::1]'].includes(location.hostname);
const can = key => state.me.permissions.includes(key);
const canEditNotifications = () => state.me?.role===1 && !!state.notifications;
const group = id => state.roles.find(g=>g.id === id);
const grant = role => role && (role.id !== 1 || state.me.role === 1) && role.permissions.every(can);
const editable = item => grant(group(item.role));
const roleEditable = role => role.id!==1 && role.id!==state.me.role && grant(role);
const flag = (yes,yesLabel='Aktív',noLabel='Letiltva') => `<span class="flag ${yes?'ok':''}">${yes?yesLabel:noLabel}</span>`;
const errorBox = '<p class="error" role="alert"></p>';
const keyInput = (name,label,autocomplete='new-password',required=true) => `<label>${label}<span class="control"><input name="${name}" type="password" maxlength="256" ${autocomplete==='new-password'?'minlength="12"':''} autocomplete="${autocomplete}" ${required?'required':''}><button type="button" class="reveal" aria-label="Jelszó megjelenítése" aria-pressed="false" data-action="show">${icon('eye')}</button></span></label>`;
const nameInput = (value='') => `<label>Teljes név<input name="name" maxlength="80" autocomplete="name" value="${e(value)}" required></label>`;
const emailInput = (value='') => `<label>E-mail-cím<input name="email" type="email" autocomplete="username" maxlength="254" value="${e(value)}" required></label>`;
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
  const tabs = Object.keys(names).filter(key=>key==='overview' || can(key));
  const pending = state.registrations?.length;
  const hash = location.hash.slice(1);
  page = tabs.includes(hash) ? hash : 'overview';
  document.title = names[page]+' · Magnum Robotics';
  const actions = page==='users' ? button('user','Új felhasználó','add') : page==='roles' ? button('role','Új szerepkör','add') :
    page==='analytics'?periodControl():openSite;
  return `<div class="workspace">
    <aside class="rail">
      ${brand}<button type="button" class="mobile" data-action="menu" aria-expanded="false" aria-label="Menü">${icon('menu',24)}</button>
      <nav aria-label="Kezelőfelület">
        <p class="eyebrow">Adminisztráció</p>
        ${tabs.map(key=>`<a href="#${key}" ${key===page?'aria-current="page"':''}>${icon(key==='roles'?'role':key)}${names[key]}
          ${key==='users' && pending?`<span class="request-count" title="Függő regisztrációk">${pending}</span>`:''}</a>`).join('')}
      </nav>
      <div class="profile">
        <button data-action="profile" type="button" title="Saját fiók"><span class="avatar">${initials(me.name)}</span><span class="identity">${e(me.name)}<small>${e(me.roleName)}</small></span></button>
        <button data-action="logout" type="button" title="Kijelentkezés" aria-label="Kijelentkezés">${icon('logout')}</button>
      </div>
    </aside>
    <main class="main">
      <header><div>${loopback?`<span class="local">${hosted()?'SSH-kapcsolat':'Helyi környezet'}</span>`:''}<h1>${names[page]}</h1></div>${actions}</header>
      ${{overview,users,roles,history,analytics}[page]()}
    </main></div>`;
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
        ${flag(available && recipient,'Bekapcsolva',recipient?'Küldés szünetel':'Kikapcsolva')}</div>
      <small>A négy kapcsolatfelvételi űrlap közös címzettje</small>
      ${recipient?`<bdi>${e(recipient)}</bdi>`:''}
      ${available?'':'<small>Ebben a környezetben a cím menthető, de a rendszer nem küld levelet.</small>'}
    </div>
    ${button('notifications',recipient?'Cím módosítása':'Címzett megadása',recipient?'edit':'settings','outline')}
  </section>`;
}
function editNotifications() {
  if (!canEditNotifications()) return;
  const {recipient,available} = state.notifications;
  modal('E-mail beállítása',form('notifications',`<label>Értesítési e-mail-cím
    <input name="recipient" type="email" maxlength="254" value="${e(recipient)}" autocomplete="off"
      spellcheck="false" autocapitalize="none" aria-describedby="recipient-help"></label>
    <small id="recipient-help">Mind a négy kapcsolatfelvételi űrlap üzenete erre a címre érkezik. A kikapcsoláshoz töröld a címet, majd mentsd a beállítást.</small>
    ${available?'':'<p class="hint">A címet elmentheted. Ebben a környezetben a levélküldés nem érhető el.</p>'}`));
}
function overview() {
  const s = state.site;
  const stats = [['site','Oldalak',s.pages],['cube','Robotmodellek',s.products],['mail','Megkeresések',s.total]];
  if (state.users) stats.push(['users','Aktív fiókok',state.users.filter(u=>u.active).length]);
  return `${cards(stats)}
    <div class="grid"><div>
      <section class="banner panel">
        <div><p class="eyebrow">Weboldal &nbsp; / &nbsp; RO</p><h2>Magnum Robotics</h2>
          <p>Aktuális verzió &nbsp; #${s.id} <span>·</span> <time>${date(s.stamp)}</time></p>
          ${can('site') && s.intro!==null?button('site','Főoldal szerkesztése','edit','white'):'<a class="white" href="/ro/" target="_blank" rel="noopener">Főoldal megnyitása '+icon('external')+'</a>'}
        </div><img src="/img/orionstar-greetingbot-ad-fata-800.webp" alt="">
      </section>
      ${notificationCard()}
      ${can('history')?`<section class="panel activity"><div class="heading"><h2>Legutóbbi változások</h2><a href="#history">Összes ${icon('arrow',16)}</a></div>${events(state.history.slice(0,4))}</section>`:`<section class="panel"><div class="heading"><h2>Főoldali bevezető</h2></div><p class="copy" lang="ro">${e(s.intro)}</p></section>`}
    </div>
    <section class="panel models"><div class="heading"><h2>Katalógus</h2><a href="/ro/roboti/" target="_blank" rel="noopener">Megnyitás ${icon('external',16)}</a></div>
      ${s.models.map(m=>`<a class="model" href="/ro/roboti/${encodeURIComponent(m.slug)}/" target="_blank" rel="noopener"><span>${m.image?`<img src="${e(m.image)}" alt="">`:icon('cube')}</span><div>${e(m.name)}<small lang="ro">${e(m.type)}</small></div>${icon('external',17)}</a>`).join('') || '<p class="empty">Nincs közzétett modell.</p>'}
    </section></div>`;
}
const metrics = {views:'Megtekintések',inquiries:'Megkeresések'};
const count = n => Number(n).toLocaleString('hu-HU',{maximumFractionDigits:1});
const shortDate = iso => new Date(iso+'T00:00:00Z').toLocaleDateString('hu-HU',{month:'short',day:'numeric',timeZone:'UTC'});
function periodControl() {
  return `<div class="period">
    <div class="switch" role="group" aria-label="Időszak">${[7,30].map(n=>`<button data-action="period/${n}" aria-pressed="${period===n}">Utolsó ${n} nap</button>`).join('')}</div>
    <button class="outline" aria-label="Statisztika frissítése" title="Frissítés" data-action="refresh">${icon('refresh')}</button>
  </div>`;
}
function dailyReport(days) {
  const rows = days.map(d=>[d.date,Number(d.views),Number(d.inquiries)]);
  const csv = ['Dátum (UTC);Megtekintések;Megkeresések',...rows.map(row=>row.join(';'))].join('\r\n');
  return `<div class="daily"><details><summary>Napi bontás</summary>
    <table><thead><tr><th>Nap (UTC)</th><th>Megtekintések</th><th>Megkeresések</th></tr></thead>
      <tbody>${rows.slice().reverse().map(([date,views,inquiries])=>`<tr><th scope="row">${shortDate(date)}</th><td>${count(views)}</td><td>${count(inquiries)}</td></tr>`).join('')}</tbody></table>
    </details><a href="data:text/csv;charset=utf-8,${encodeURIComponent('\ufeff'+csv)}" download="magnum-${e(days[0].date)}-${e(days.at(-1).date)}.csv">${icon('download',16)} CSV letöltése</a>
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
  return `<div class="switch metrics" role="group" aria-label="Mutató">${controls}</div>
    ${peak?`<div class="readout"><span>${shortDate(days[selected].date)}</span> <b>${count(peak)}</b></div>
      <div class="chart ${metric}"><div class="axis">${[4,3,2,1,0].map(n=>`<span>${count(scale*n/4)}</span>`).join('')}</div>
      <div class="bars" role="group" aria-label="Napi értékek. A nyílbillentyűkkel válthatsz napot.">${points}</div>
      <div class="ticks" aria-hidden="true">${ticks.map(d=>`<span>${days.length===7?Number(d.date.slice(-2))+'.':shortDate(d.date)}</span>`).join('')}</div></div>`:
      `<div class="no-data"><span class="tile">${icon(metric==='views'?'analytics':'mail',23)}</span>
        <strong>${metric==='views'?'Még nincs mért megtekintés':'Még nincs megkeresés'}</strong>
        <small>${metric==='views'?'A látogatók hozzájárulásával mért forgalom itt jelenik meg.':'Ebben az időszakban nincs mentett űrlapbeküldés.'}</small></div>`}`;
}
function pageLink(path) {
  if (!/^\/(?:ro|hu|en)\/(?:[a-z0-9-]+\/)*$/.test(path)) return e(path);
  const pages = {'/ro/':'Főoldal','/ro/roboti/':'Katalógus','/ro/ghid/':'Robotválasztó','/ro/compara/':'Összehasonlítás','/ro/contact/':'Kapcsolat'};
  const name = pages[path] || state.site.models.find(model=>'/ro/roboti/'+model.slug+'/'===path)?.name;
  return `<a href="${e(path)}" target="_blank" rel="noopener"><span>${name?e(name)+'<small>'+e(path)+'</small>':e(path)}</span>${icon('external',14)}</a>`;
}
function analytics() {
  const a = state.analytics;
  if (!a) return `<section class="panel"><div class="heading" role="alert">Nem sikerült betölteni a statisztikát. ${button('refresh','Újrapróbálás','refresh','outline')}</div></section>`;
  const {days,topPages,totalViews,totalInquiries,measurementId,gaActive} = a;
  const stats = [['eye','Oldalmegtekintések',count(totalViews)],['analytics','Napi átlag',count(totalViews/days.length)],['mail','Megkeresések',count(totalInquiries)]];
  const gaStatus = measurementId ? 'Azonosító mentve' : 'Kikapcsolva';
  return `${cards(stats)}
    <div class="grid insights">
      <section class="panel timeline">
        <div class="heading"><div><h2>Napi forgalom</h2><small>Saját mérés · ${shortDate(days[0].date)} – ${shortDate(days.at(-1).date)} · UTC</small></div></div>
        <div id="chart">${chart(days)}</div>${dailyReport(days)}
      </section>
      <div class="reports"><section class="panel popular">
        <div class="heading"><h2>Legnézettebb oldalak</h2></div>
        ${topPages.length?`<ol>${topPages.map(({path,views})=>`<li><div>${pageLink(path)}
          <strong>${count(views)}</strong></div><progress aria-label="${e(path)} megtekintései az összesből" value="${Number(views)}" max="${Number(totalViews)}"></progress></li>`).join('')}</ol>`:
          '<p class="empty">Az első mért megtekintés után láthatod, mely oldalakat keresik fel a legtöbben.</p>'}
      </section>
    <section class="panel tracking">
      <div class="setting-title"><h2>Google Analytics 4</h2>${flag(gaActive,'Engedélyezve',gaStatus)}</div>
      <p>${gaActive?'A mérés csak a HTTPS-en elérhető weboldalon, a látogató hozzájárulása után indul.':measurementId?'A mérés ebben a környezetben szünetel. Az azonosító csak a HTTPS-en működő szerveren használható.':'A Google felé nem küldünk mérési adatokat.'}${can('settings')&&measurementId?` <b>${e(measurementId)}</b>`:''}</p>
      ${can('settings')?button('ga',measurementId?'Beállítások':'Azonosító beállítása','settings','outline'):''}
    </section></div></div>
    <p class="explanation">Az oldalmegtekintéseket a látogató hozzájárulásával, a Google Analyticstől függetlenül mérjük. A megkereséseknél a sikeres űrlapbeküldéseket számoljuk.</p>`;
}
function editAnalytics() {
  const id = state.analytics.measurementId || '';
  modal('Google Analytics 4',form('analytics',`<label>Mérési azonosító
    <input name="measurementId" type="text" value="${e(id)}" placeholder="G-XXXXXXXXXX" pattern="G-[A-Z0-9]{6,20}" title="G- után 6–20 nagybetű vagy szám" spellcheck="false" autocomplete="off"></label>
    <small>Csak a G- kezdetű azonosítót add meg. A kikapcsoláshoz töröld az értéket, majd mentsd a beállítást.</small>
    <p class="hint">A Google-mérés csak a szerveren, HTTPS-kapcsolaton és a látogató hozzájárulásával indul. A saját statisztika ettől függetlenül működik.</p>`));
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
    <div class="heading"><h2 id="registration-title">Függő regisztrációk</h2><span class="request-count">${pending.length}</span></div>
    <div class="registration-list">${pending.map(r=>`<button type="button" class="registration" data-action="review/${r.id}">
      <span class="avatar" aria-hidden="true">${initials(r.name)}</span>${applicant(r)}
      <span class="revision">${date(r.stamp)}</span>
      <span class="review-link">Ellenőrzés ${icon('next',16)}</span>
    </button>`).join('')}</div>
    </section>`:'';
  return requests+`<section class="panel list">
    <div class="heading"><h2>Összes fiók <span class="count">${state.users.length}</span></h2>
    <div class="search">${icon('search',17)}<input type="search" aria-label="Felhasználók keresése" placeholder="Név vagy e-mail-cím"></div></div>
    ${state.users.map(u=>`<div class="person"><span class="avatar">${initials(u.name)}</span>
      <div class="identity">${e(u.name)}${u.id===state.me.id?' (te)':''}<small>${e(u.email)}</small></div>
      <span>${e(group(u.role).name)}</span>${flag(u.active)}
      ${editable(u)?button('user/'+u.id,'Szerkesztés','edit','outline'):icon('lock')}</div>`).join('')}
    <p class="empty" hidden>Nincs találat.</p>
    </section>`;
}
function roles() {
  return `<section class="panel list"><div class="heading"><h2>Szerepkörök és jogosultságok</h2></div>
    ${state.roles.map(g=>`<div class="group"><div class="tile">${icon('role')}</div><div class="identity">${e(g.name)}
      ${g.archived?flag(false,'','Archivált'):''}
      <small>${g.permissions.map(p=>e(state.permissions[p])).join(' · ') || 'Csak az áttekintés érhető el.'}</small></div>
      ${roleEditable(g)?button('role/'+g.id,'Szerkesztés','edit','outline'):`<span class="locked">${icon('lock',16)} ${g.id===1?'Védett':'Korlátozott'}</span>`}</div>`).join('')}</section>`;
}

function history() {
  const tabs = {'':'Mind',site:'Weboldal'};
  if (can('users')) tabs.user='Felhasználók';
  if (can('roles')) tabs.role='Szerepkörök';
  if (can('settings')) tabs.settings='Google Analytics';
  if (canEditNotifications()) tabs.notifications=kinds.notifications;
  return `<section class="panel activity"><div class="filters">${Object.entries(tabs).map(([k,label])=>`<button data-action="filter/${k}" aria-pressed="${kind===k}">${label}</button>`).join('')}</div>
    ${state.history.length?`<div class="search revisions">${icon('search',17)}<input type="search" aria-label="Keresés a megjelenített változások között" placeholder="Keresés ezen a lapon név, művelet vagy verziószám alapján"></div>`:''}
    ${events(state.history)}
    <p class="empty" hidden>Ezen a lapon nincs találat.</p>
    ${offset || state.more ? `<div class="pager">${offset?button('newer','Újabbak','back','outline'):''}${state.more?button('older','Korábbiak','arrow','outline'):''}</div>`:''}</section>`;
}
function title(r) {
  if (r.source) return 'Visszaállítva · #'+r.source;
  if (r.kind==='settings') return r.after.measurementId?'Google Analytics beállítva':'Google Analytics kikapcsolva';
  if (r.kind==='notifications') return r.after.recipient?'Értesítési cím beállítva':'E-mail-küldés kikapcsolva';
  if (r.kind==='site') return r.actorId ? 'Főoldali bevezető módosítva' : 'Weboldalverzió mentve';
  if (!r.before) return kinds[r.kind]+' létrehozva';
  if (r.passwordChanged && JSON.stringify(r.before)===JSON.stringify(r.after)) return 'Jelszó megváltoztatva';
  if (r.kind==='user' && r.before.active !== r.after.active) return r.after.active?'Fiók aktiválva':'Fiók letiltva';
  if (r.kind==='role' && r.before.archived !== r.after.archived) return r.after.archived?'Szerepkör archiválva':'Szerepkör aktiválva';
  return kinds[r.kind]+' módosítva';
}
function events(list) {
  return list.map(r=>`<button class="event" data-action="diff/${r.id}">
    <span class="tile ${r.kind}">${icon(r.source?'history':r.kind==='notifications'?'mail':r.kind,18)}</span>
    <span class="identity">${title(r)}${r.after.name?' · '+e(r.after.name):''}
      <small>${e(r.actor)} &nbsp;·&nbsp; ${date(r.stamp)}</small></span>
    <span class="revision">#${r.id}</span>${icon('next',16)}</button>`).join('') || '<p class="empty">Nincs megjeleníthető változás.</p>';
}
function present(key,value) {
  if ((key==='measurementId' || key==='recipient') && !value) return 'Kikapcsolva';
  if (value==null) return '—';
  if (key==='role') return e(group(value)?.name || '#'+value);
  if (key==='active') return value?'Aktív':'Letiltva';
  if (key==='archived') return value?'Archivált':'Használható';
  if (key==='permissions') return value.map(p=>e(state.permissions[p])).join(' · ') || 'Csak áttekintés';
  if (key==='build') return e(value.slice(0,12));
  return e(value);
}
function comparison(a,b) {
  return Object.keys(labels).filter(k=>k in b && JSON.stringify(a?.[k])!==JSON.stringify(b[k])).map(k=>
    `<div class="diff"><b>${labels[k]}</b>${a?`<del>${present(k,a[k])}</del>`:''}<ins>${present(k,b[k])}</ins></div>`).join('');
}
function modal(title,body,wide=false) {
  dialog.classList.toggle('wide',wide);
  dialog.innerHTML = `<div class="modal-head"><h2 id="modal-heading">${title}</h2><button aria-label="${state.me?'Bezárás':'Închide'}" data-action="close">${icon('close',22)}</button></div>${body}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function form(action,body,submit='Mentés',id) {
  return `<form method="post" data-form="${action}" data-id="${id || ''}">${body}${errorBox}<footer>${button('close','Mégse',null,'outline')}<button class="primary">${submit}</button></footer></form>`;
}
function details(id,confirm=false) {
  const r = state.history.find(x=>x.id===id);
  const target = r.after;
  const current = r.kind==='user'?state.users?.find(u=>u.id===r.entity):r.kind==='role'?group(r.entity):state[r.kind];
  const canRestore = can('restore') && r.id!==r.latest && current && comparison(current,target) &&
    !(r.kind==='user' && target.id===state.me.id && (!target.active || target.role!==state.me.role)) &&
    (r.kind==='site'?can('site'):r.kind==='settings'?can('settings'):r.kind==='notifications'?canEditNotifications():
      r.kind==='user'?can('users') && editable(current) && editable(target):can('roles') && roleEditable(current) && roleEditable(target));
  const meta = `<p class="sub">${title(r)}${target.name?' · '+e(target.name):''}<br>${e(r.actor)} ${r.actorId?'(#'+r.actorId+')':''} · ${date(r.stamp,true)}</p>`;
  if (confirm && canRestore) {
    const hint = r.kind==='site'?'A teljes weboldal erre a verzióra vált. A megkeresések és a fiókok megmaradnak.':
      r.kind==='settings'?'A Google Analytics beállítása megváltozik. A saját statisztika megmarad.':
      r.kind==='notifications'?'A változás mind a négy kapcsolatfelvételi űrlap címzettjére vonatkozik.':
      r.kind==='user'?'A profil és a hozzáférés változhat. A jelenlegi jelszó megmarad.':'A változás a szerepkör összes felhasználójára érvényes.';
    modal('Visszaállítás · #'+r.id,form('restore',`${meta}<p class="hint">${hint} Új verzió készül.</p>
      <h3>Jelenlegi és visszaállított értékek</h3>${comparison(current,target)}`,'Visszaállítás',id),true);
    return;
  }
  modal(kinds[r.kind]+' · #'+id,`${meta}
    <h3>${r.before?'Korábbi és mentett értékek':'Mentett értékek'}</h3>
    ${comparison(r.before,target)}
    ${r.passwordChanged?'<p class="hint">A jelszó megváltozott. A jelszavak nem állíthatók vissza.</p>':''}
    ${r.changes?.length?`<details><summary>Érintett oldalak és fájlok (${r.changes.length})</summary>${r.changes.map(p=>`<small>${e(p)}</small>`).join('')}</details>`:''}
    <footer>${r.latest===id?flag(true,'Aktuális verzió'):''}${canRestore?button('confirm/'+id,'Verzió visszaállítása','history'):button('close','Bezárás',null,'outline')}</footer>`,true);
}
function reviewRegistration(id,reject=false) {
  const r = state.registrations?.find(item=>item.id===id);
  if (!r) return;
  const summary = `<div class="applicant">${applicant(r)}<small>Beküldve ${date(r.stamp)}</small><p>Kérelem száma <b>${e(r.reference)}</b></p></div>`;
  if (reject) {
    modal('Elutasítod a kérelmet?',summary+form('reject',
      '<p>A kérelmet eltávolítjuk a listáról. A kérelmező nem kap hozzáférést.</p>','Elutasítás',id));
    dialog.querySelector('[data-action="close"]').focus();
    return;
  }
  const available = state.roles.filter(g=>g.id!==1 && !g.archived && grant(g));
  const approve = available.length?form('approve',
    `<label>Szerepkör<select name="role" required>
      <option value="">Válassz szerepkört</option>
      ${available.map(g=>`<option value="${g.id}">${e(g.name)}</option>`).join('')}</select></label>
      <small>Jóváhagyás után a kérelmező ezzel a szerepkörrel léphet be.</small>`,'Jóváhagyás',id):
    '<p class="sub">A jóváhagyáshoz előbb hozz létre egy használható szerepkört.</p>';
  modal('Regisztráció ellenőrzése',summary+
    '<p class="hint">Az e-mail-cím nincs ellenőrizve. Kérd el a kérelem számát egy már ismert elérhetőségen. Csak akkor hagyd jóvá, ha a szám egyezik.</p>'+
    approve+button('reject/'+id,'Kérelem elutasítása','close','reject-request'));
}
function editUser(id) {
  const u = state.users.find(x=>x.id===id);
  const mine = id===state.me.id;
  const available = state.roles.filter(g=>!g.archived && grant(g));
  modal(u?'Felhasználó szerkesztése':'Új felhasználó',form('user',
    nameInput(u?.name)+emailInput(u?.email)+
    `<label>Szerepkör<select name="role" required ${mine?'disabled':''}>
      <option value="">Válassz szerepkört</option>
      ${available.map(g=>`<option value="${g.id}" ${u?.role===g.id?'selected':''}>${e(g.name)}</option>`).join('')}</select></label>
    ${mine?'':keyInput('password',u?'Új jelszó (opcionális)':'Jelszó','new-password',!u)+'<small>Legalább 12 karaktert használj.</small>'}
    <label class="choice"><input type="checkbox" name="active" ${!u||u.active?'checked':''} ${mine?'disabled':''}>Aktív fiók</label>`,
    u?'Mentés':'Létrehozás',id));
}
function editRole(id) {
  const g = group(id);
  modal(g?'Szerepkör szerkesztése':'Új szerepkör',form('role',
    `<label>Szerepkör neve<input name="name" maxlength="60" required value="${e(g?.name)}"></label>
    <fieldset><legend>Jogosultságok</legend><small>Az áttekintés minden aktív fiókkal elérhető.</small>
    ${Object.entries(state.permissions).map(([p,label])=>`<label class="choice">
      <input type="checkbox" name="permissions" value="${p}" ${can(p)?'':'disabled'} ${g?.permissions.includes(p)?'checked':''}>${e(label)}</label>`).join('')}</fieldset>
    ${g?`<label class="choice"><input type="checkbox" name="archived" ${g.archived?'checked':''}>Szerepkör archiválása</label>`:''}`,
    g?'Mentés':'Létrehozás',id));
}
function showMessage(message) {
  clearTimeout(toastTimer);
  notice.textContent = message;
  toastTimer = setTimeout(()=>notice.textContent='',3600);
}
async function api(path,body) {
  const response = await fetch('/admin/api/'+path,body?{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  }:{cache:'no-store'});
  if (response.status===401 && !path.startsWith('state?')) await render();
  const data = await response.json().catch(()=>null);
  if (!response.ok || !data) {
    const error = Error(data?.error || 'A szerver nem érhető el. Próbáld újra később.');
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
    if (data.me?.permissions.includes('analytics') && location.hash==='#analytics') {
      data.analytics = await api('analytics?days='+period).catch(()=>null);
    }
    if (ticket!==request) return;
    state = data;
    document.documentElement.lang = state.me ? 'hu' : 'ro';
    dialog.close();
    dialog.innerHTML='';
    app.innerHTML = state.me ? shell() : login();
  } catch (error) {
    if (ticket!==request) return;
    dialog.close();
    if (!state?.me) {
      document.title = 'Pagină indisponibilă · Magnum Robotics';
      app.innerHTML=`<main class="loading"><h1>Pagina nu este disponibilă</h1><p class="sub">${accessError('state',error.status)}</p><a href="/admin/">Încearcă din nou</a></main>`;
    } else {
      app.innerHTML=`<main class="loading"><h1>Az oldal nem érhető el</h1><p>${e(error.message)}</p><a href="/admin/">Újrapróbálás</a></main>`;
    }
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
  if (!event.target.closest('.entry')) return;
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
    await api(action,{...body,version:state.version});
    if (action==='login') {
      kind='';offset=0;
      window.history.replaceState(null,'','/admin/');
    } else {
      offset=0;
      const messages = {restore:'A verzió visszaállítva.',approve:'A kérelmet jóváhagytad. A fiók aktív.',reject:'A kérelmet elutasítottad.'};
      showMessage(messages[action] || 'A módosításokat mentettük.');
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
      b.setAttribute('aria-label',input.closest('.entry')?revealLabel(visible):
        (visible?'Jelszó elrejtése':'Jelszó megjelenítése'));
      b.innerHTML=icon(visible?'hidden':'eye',20);
      break;
    }
    case 'access-help': case 'access-tip': accessHelp(action==='access-tip'); break;
    case 'close': dialog.close(); dialog.innerHTML=''; break;
    case 'ga': editAnalytics(); break;
    case 'notifications': editNotifications(); break;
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
    case 'profile': modal('Saját fiók',form('password',`<p class="sub">${e(state.me.name)}<br>${e(state.me.email)}</p>`+
      keyInput('current','Jelenlegi jelszó','current-password')+keyInput('password','Új jelszó')+
      '<small>Legalább 12 karaktert használj.</small>','Jelszócsere')); break;
    case 'site': modal('Főoldal szerkesztése',form('site',`<label>Román bevezető<textarea name="intro" lang="ro" required rows="6" maxlength="500">${e(state.site.intro)}</textarea></label>
      <small>A mentés azonnal látható a főoldalon. A forrásfájl változatlan marad.</small>`,'Verzió mentése'),true); break;
    case 'filter': kind=arg; offset=0; await render(); break;
    case 'older': case 'newer': offset+= action==='older'?20:-20; await render(); window.scrollTo(0,0); break;
    case 'logout':
      try { await api('logout',{}); location.replace('/admin/'); }
      catch (err) { showMessage(err.message); }
  }
});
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
  }
  if (event.target.type!=='search') return;
  const query = event.target.value.trim().toLocaleLowerCase('hu');
  const panel=event.target.closest('.panel');
  const selector=panel.classList.contains('activity')?'.event':'.person';
  panel.querySelectorAll(selector).forEach(row=>row.hidden=!row.textContent.toLocaleLowerCase('hu').includes(query));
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
