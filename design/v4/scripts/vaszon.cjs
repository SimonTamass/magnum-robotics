/**
 * A lebuildelt oldalakból (dist/) szerkeszthető .dc.html lapokat készít a Claude Design vászonhoz.
 * Futtatás: node scripts/vaszon.cjs <kimeneti mappa> <képek.json> <playwright-core mappa>
 * képek.json: { "robot-livrare": "/_blob/…" }  (a vászonra feltöltött képek címei)
 */
const fs = require('fs'), path = require('path'), http = require('http');
const [, , OUT, IMAGES, PLAYWRIGHT] = process.argv;
const { chromium } = require(PLAYWRIGHT);
const images = JSON.parse(fs.readFileSync(IMAGES, 'utf8'));
const dist = path.join(__dirname, '../dist');
const FONTS = 'https://fonts.googleapis.com/css2?family=Mona+Sans:wdth,wght@75..125,200..900&display=swap';

const PAGES = [
  { file: 'Acasa', url: '/ro/', title: 'Acasă' },
  { file: 'Categorie', url: '/ro/roboti/categorie/livrare/', title: 'Categorie' },
  { file: 'Produs', url: '/ro/roboti/robot-de-livrare/', title: 'Produs' },
  { file: 'Aplicatie', url: '/ro/aplicatii/hoteluri/', title: 'Aplicație' },
  { file: 'Oferta', url: '/ro/contact/?tip=oferta&produs=robot-de-livrare', title: 'Solicită ofertă' }
];
const SYSTEM = { sistem: 'Designrendszer' };

// ---------- a böngészőben futó átalakítás ----------
function convert({ images, mobile, board }) {
  const W = innerWidth;
  const rules = [], frames = [];
  const walk = (list, media, container) => {
    for (const r of list) {
      if (r instanceof CSSStyleRule) rules.push({ sel: r.selectorText, css: r.style.cssText, media, container, n: rules.length });
      else if (r instanceof CSSMediaRule) { if (!/print|reduced-motion/.test(r.conditionText)) walk(r.cssRules, r.conditionText, container); }
      else if (r instanceof CSSContainerRule) walk(r.cssRules, media, r.conditionText);
      else if (r instanceof CSSKeyframesRule && r.name !== 'draw') frames.push(r.cssText);
    }
  };
  for (const sheet of document.styleSheets) { try { walk(sheet.cssRules); } catch { /* a Google Fonts lapja nem olvasható */ } }

  const split = (s, sep) => {
    const out = []; let depth = 0, quote = '', cur = '';
    for (const c of s) {
      if (quote) { if (c === quote) quote = ''; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === '(' || c === '[') depth++;
      else if (c === ')' || c === ']') depth--;
      if (c === sep && !depth && !quote) { out.push(cur.trim()); cur = ''; } else cur += c;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  };
  const specificity = s => {
    let a = 0, b = 0, c = 0;
    s = s.replace(/:(is|not|has|where)\(((?:[^()]|\([^()]*\))*)\)/g, (_, kind, inner) => {
      if (kind !== 'where') { const m = split(inner, ',').map(specificity).sort((x, y) => y[0] - x[0] || y[1] - x[1] || y[2] - x[2])[0]; a += m[0]; b += m[1]; c += m[2]; }
      return '';
    });
    s = s.replace(/::[\w-]+/g, () => { c++; return ''; }).replace(/#[\w-]+/g, () => { a++; return ''; }).replace(/\[[^\]]*\]|\.[\w-]+|:[\w-]+(\([^)]*\))?/g, () => { b++; return ''; });
    c += (s.match(/[a-z][\w-]*/gi) || []).length;
    return [a, b, c];
  };
  const STATE = /:hover|:focus|:active|:checked|:disabled|:has\(|\.busy|aria-invalid|\.site-head[^ ]*\.open|^\.open\[[^\]]*\] #|\.filters[^ ]*open|data-mood|\.vesel/;
  const PSEUDO = /::(before|after|placeholder)/;
  const RESET = /^(\*|a|img|svg|button|input|select|textarea|summary|::before|::after|:focus-visible)$/;
  const parts = [];
  for (const r of rules) for (const sel of split(r.sel, ',')) parts.push({ ...r, sel, spec: specificity(sel), kind: RESET.test(sel) ? 'reset' : PSEUDO.test(sel) || STATE.test(sel) ? 'live' : 'static' });
  const narrow = el => { const box = el.closest('.inquiry-box'); return !!box && box.clientWidth - parseFloat(getComputedStyle(box).paddingLeft) * 2 <= 576; };
  const applies = (r, el) => (!r.media || matchMedia(r.media).matches) && (!r.container || narrow(el));
  const decls = css => split(css, ';').filter(d => d.includes(':')).map(d => { const i = d.indexOf(':'), v = d.slice(i + 1).trim(); return { p: d.slice(0, i).trim(), v: v.replace(/\s*!important$/, ''), imp: /!important$/.test(v) }; });
  const solve = (v, cs) => { for (let i = 0; i < 6 && /var\(/.test(v); i++) v = v.replace(/var\((--[\w-]+)(?:,\s*([^()]*))?\)/g, (_, n, f) => cs.getPropertyValue(n).trim() || f || ''); return v; };
  const px = v => mobile ? v.replace(/(-?[\d.]+)vw/g, (_, n) => +(n * W / 100).toFixed(3) + 'px') : v;
  const hex = v => v.replace(/rgb\((\d+), (\d+), (\d+)\)/g, (_, r, g, b) => '#' + [r, g, b].map(x => (+x).toString(16).padStart(2, '0')).join('').toUpperCase());

  // ---------- az elemekre kerülő stílus: a kaszkád végeredménye ----------
  const statics = parts.filter(r => r.kind === 'static' && !/^(:root|body|html)/.test(r.sel));
  const styleOf = el => {
    const cs = getComputedStyle(el), scratch = document.createElement('div').style, hits = [];
    for (const r of statics) {
      let match = false;
      try { match = el.matches(r.sel); } catch { /* ismeretlen szelektor */ }
      if (match && applies(r, el)) for (const d of decls(r.css)) hits.push({ ...d, s: r.spec, n: r.n });
    }
    hits.sort((x, y) => x.imp - y.imp || x.s[0] - y.s[0] || x.s[1] - y.s[1] || x.s[2] - y.s[2] || x.n - y.n);
    // A logikai térközöket fizikaira bontjuk, különben összevonáskor felcserélődne a sorrendjük.
    const flat = hits.flatMap(d => {
      const m = d.p.match(/^(padding|margin|inset)-(block|inline)$/);
      if (!m) return [d];
      const [from, to = from] = split(d.v, ' '), sides = m[2] === 'block' ? ['top', 'bottom'] : ['left', 'right'];
      return [from, to].map((v, i) => ({ ...d, p: m[1] === 'inset' ? sides[i] : m[1] + '-' + sides[i], v }));
    });
    for (const d of flat) { scratch.removeProperty(d.p); scratch.setProperty(d.p, d.p.startsWith('--') ? d.v : px(solve(d.v, cs))); }
    for (const d of decls(el.getAttribute('style') || '')) scratch.setProperty(d.p, d.v);
    for (const p of ['-webkit-font-smoothing', 'view-transition-name', 'view-timeline', 'view-timeline-name', 'view-timeline-axis']) scratch.removeProperty(p);
    return hex(scratch.cssText).replace(/"/g, "'").trim();
  };

  // ---------- a lap stíluslapja: alapok, pszeudoelemek, állapotok, töréspontok ----------
  const scope = board ? document.querySelector('[data-board="' + board + '"]') : document.body;
  const cid = s => s.replace(/\[data-astro-cid-(\w+)\]/g, '.s-$1');
  const used = new Set();
  const exists = sel => {
    const bare = sel.replace(/::[\w-]+/g, '').replace(/:(hover|focus-visible|focus|active|checked|disabled)/g, '').replace(/:is\(\s*,?\s*\)/g, '')
      .replace(/:not\(:has\([^)]*\)\)/g, '').replace(/\[aria-invalid[^\]]*\]/g, '').replace(/\.busy/g, '').replace(/\[data-mood[^\]]*\]/g, '')
      .replace(/(\.site-head[^ ]*)\.open/, '$1').replace(/^\.open(\[[^\]]*\]) #/, '#').replace(/(\.filters[^ ]*?)(\.ready)?(:not\(\.open\)|\.open)/, '$1');
    try { return !!(scope.matches(bare) || scope.querySelector(bare)); } catch { return true; }
  };
  const emit = (r, important) => {
    const body = decls(r.css).map(d => d.p + ': ' + px(d.v) + ((important && !/^(animation|transition)/.test(d.p)) || d.imp ? ' !important' : '')).join('; ');
    const sel = cid(r.sel);
    for (const m of sel.matchAll(/\.([\w-]+)/g)) used.add(m[1]);
    return sel + ' { ' + body + '; }';
  };
  const css = [], tokens = {}, steps = {};
  for (const r of rules) if (/^:root/.test(r.sel)) {
    if (!r.media || (mobile && matchMedia(r.media).matches)) { for (const d of decls(r.css)) if (d.p.startsWith('--')) tokens[d.p] = d.v; }
    else { steps[r.media] = steps[r.media] || {}; for (const d of decls(r.css)) steps[r.media][d.p] = d.v; }
  }
  css.push(':root { ' + Object.entries(tokens).map(([k, v]) => k + ': ' + v).join('; ') + '; }');
  css.push('body { margin: 0; background: #FFFFFF; }');
  for (const r of parts) if (r.kind === 'reset' && !r.media && !r.sel.startsWith('::')) css.push(emit(r));
  css.push('::before, ::after { box-sizing: border-box; }');
  for (const r of parts) if (r.kind === 'live' && exists(r.sel)) {
    const base = !r.media && !r.container;
    const small = mobile && (!r.media || matchMedia(r.media).matches) && (r.media || r.container);
    if (base || small) css.push(emit(r, STATE.test(r.sel)));
  }
  if (!mobile) {
    // Az asztali lap teljes ablakban, keskeny képernyőn is a saját töréspontjai szerint törik.
    let acc = {};
    for (const [media, vars] of Object.entries(steps)) {
      acc = { ...acc, ...vars };
      const re = new RegExp('var\\((' + Object.keys(acc).join('|') + ')\\)');
      const lines = parts.filter(r => r.kind === 'static' && !r.media && !r.container && re.test(r.css) && exists(r.sel))
        .map(r => emit({ ...r, css: decls(r.css).filter(d => re.test(d.v)).map(d => d.p + ': ' + d.v.replace(/var\((--[\w-]+)\)/g, (m, n) => acc[n] || tokens[n] || m)).join('; ') }, true));
      css.push('@media ' + media + ' {\n:root { ' + Object.entries(vars).map(([k, v]) => k + ': ' + v).join('; ') + '; }\n' + lines.join('\n') + '\n}');
    }
    let cur = null;
    for (const r of parts) if ((r.media || r.container) && !/^(:root|html|body)/.test(r.sel) && exists(r.sel)) {
      const head = r.container ? '@container ' + r.container : '@media ' + r.media;
      if (!cur || cur.head !== head) { cur = { head, lines: [] }; css.push(cur); }
      cur.lines.push(emit(r, true));
    }
  }
  if (!mobile && !board) css.push('[data-kep="small"] { display: none !important; }\n@media (max-width: 719px) { [data-kep="wide"] { display: none !important; } [data-kep="small"] { display: block !important; } }');
  css.push(...frames.filter(f => !/^@keyframes (lumina|pata|drum|intra|pleaca|apropie) /.test(f)));
  css.push('@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition-duration: .01ms !important; animation-duration: .01ms !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; } }');
  const head = hex(css.map(c => c.lines ? c.head + ' {\n' + c.lines.join('\n') + '\n}' : c).join('\n'));

  // ---------- jelölés ----------
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const attr = s => esc(s).replace(/"/g, '&quot;');
  const suffix = mobile ? '-mobil' : '';
  const link = href => {
    if (href.startsWith('#')) return href;
    const p = new URL(href, location.href).pathname;
    if (p === '/ro/') return 'V4-Acasa' + suffix + '.dc.html';
    if (p.startsWith('/ro/contact')) return 'V4-Oferta' + suffix + '.dc.html';
    if (p === '/ro/roboti/' || p.includes('/categorie/')) return 'V4-Categorie' + suffix + '.dc.html';
    if (p.startsWith('/ro/roboti/')) return 'V4-Produs' + suffix + '.dc.html';
    if (p.startsWith('/ro/aplicatii')) return 'V4-Aplicatie' + suffix + '.dc.html';
    return '#sus';
  };
  const blob = src => {
    const key = new URL(src, location.href).pathname.split('/').pop().replace(/-\d+\.webp$/, '');
    if (!images[key]) throw new Error('Nincs feltöltött kép: ' + key);
    return images[key];
  };
  const VOID = /^(img|input|br|hr)$/, INLINE = /^(a|b|i|span|small|em|strong)$/;
  const DROP = /^(style|class|src|href|loading|decoding|fetchpriority|srcset|sizes|maxlength|autocomplete|novalidate|method|tabindex|inputmode|step|min|hidden|required|disabled|checked|selected)$/;
  const node = (n, depth) => {
    if (n.nodeType === 3) {
      const t = n.textContent.replace(/\s+/g, ' ');
      if (t.trim()) return esc(t);
      const prev = n.previousElementSibling, next = n.nextElementSibling;
      return prev && next && INLINE.test(prev.localName) && INLINE.test(next.localName) ? ' ' : '';
    }
    if (n.nodeType !== 1 || /^(script|style|noscript|template|source)$/.test(n.localName) || n.hidden) return '';
    if (n.localName === 'picture') {
      // Két kivágás ugyanahhoz a helyhez: a lap mindkettőt tartalmazza, a szélesség dönti el, melyik látszik.
      const img = n.querySelector('img'), source = n.querySelector('source');
      if (mobile || !source) return node(img, depth);
      const last = set => set.split(',').pop().trim().split(' ')[0];
      const pair = /max-width/.test(source.media) ? { small: last(source.srcset), wide: last(img.srcset) } : { small: last(img.srcset), wide: last(source.srcset) };
      return ['wide', 'small'].map(kind => node(img, depth).replace(/ src="[^"]*"/, ' src="' + blob(pair[kind]) + '"').replace('<img', '<img data-kep="' + kind + '"')).join('');
    }
    let tag = n.localName, a = '';
    const dc = name => n.getAttribute('data-dc-' + name);
    if (tag === 'form') { tag = 'div'; a += ' role="group"'; }
    const cls = [...n.classList, ...[...n.attributes].filter(x => x.name.startsWith('data-astro-cid-')).map(x => 's-' + x.name.slice(15))].filter(c => used.has(c));
    if (dc('class')) cls.push('{{ ' + dc('class') + ' }}');
    if (cls.length) a += ' class="' + cls.join(' ') + '"';
    const st = n.closest('svg') && tag !== 'svg' ? '' : styleOf(n);
    if (st) a += ' style="' + attr(st) + '"';
    for (const x of n.attributes) {
      if (x.name.startsWith('data-dc-on-')) a += ' on' + x.name[11].toUpperCase() + x.name.slice(12) + '="{{ ' + x.value + ' }}"';
      else if (x.name.startsWith('data-dc-attr-')) a += ' ' + x.name.slice(13) + '="{{ ' + x.value + ' }}"';
      else if (!DROP.test(x.name) && (!x.name.startsWith('data-') || x.name === 'data-mood' || x.name === 'data-track') && dc('attr-' + x.name) === null) a += ' ' + x.name + '="' + attr(x.value) + '"';
    }
    if (n.hasAttribute('disabled') && dc('attr-disabled') === null) a += ' disabled="{{ true }}"';
    if (n.hasAttribute('checked') && dc('attr-checked') === null && (board || n.type !== 'radio')) a += ' checked="{{ true }}"';
    if (tag === 'a') a += ' href="' + attr(link(n.getAttribute('href'))) + '"';
    if (tag === 'img') {
      a += ' src="' + blob(n.currentSrc || n.src) + '"';
    }
    let out;
    if (VOID.test(tag)) out = '<' + tag + a + '>';
    else {
      const kids = dc('text') ? '{{ ' + dc('text') + ' }}' : [...n.childNodes].map(c => node(c, depth + 1)).join('');
      out = '<' + tag + a + '>' + kids + '</' + tag + '>';
      if (!n.closest('svg') && /^(div|section|nav|header|main|footer|article|ul|ol|li|table|tbody|tr|fieldset)$/.test(tag)) out = '\n' + '  '.repeat(Math.min(depth, 6)) + out;
    }
    if (dc('if')) out = '<sc-if value="{{ ' + dc('if') + ' }}" hint-placeholder-val="{{ ' + (dc('hint') || 'false') + ' }}">' + out + '</sc-if>';
    return out;
  };
  const inner = board ? node(scope, 1) : [...document.body.children].filter(e => !e.matches('.tools, .skip, #overlay')).map(e => node(e, 1)).join('');
  const cs = getComputedStyle(document.body), s = document.createElement('div').style;
  s.setProperty('position', 'relative');
  s.setProperty('font', solve('400 ' + cs.fontSize + ' / 1.6 var(--font)', cs));
  s.setProperty('color', solve('var(--ink)', cs));
  s.setProperty('background', '#FFFFFF');
  if (mobile) { s.setProperty('max-width', '480px'); s.setProperty('margin', '0px auto'); }
  return { html: '<div id="sus" lang="' + (board ? 'hu' : 'ro') + '" style="' + attr(hex(s.cssText).replace(/"/g, "'")) + '">' + inner + '\n</div>', css: head };
}

// ---------- melyik elem melyik állapothoz kötődik ----------
function prepare({ page }) {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const set = (el, o) => { for (const [k, v] of Object.entries(o)) el.setAttribute('data-dc-' + k, v); };
  const info = {};
  $('#navigation').style.setProperty('--menu-top', Math.round($('.site-head').getBoundingClientRect().bottom) + 'px');
  $$('[data-face]').forEach(el => set(el, { 'attr-data-mood': 'mood' }));
  set($('#menu-button'), { 'on-click': 'toggleMenu', 'attr-aria-expanded': 'menuOpen' });
  set($('.site-head'), { class: 'menuClass' });
  const cookie = $('[data-cookie]'), options = cookie.querySelector('.options');
  cookie.hidden = options.hidden = false;
  set(cookie, { if: 'cookieOpen' });
  set(options, { if: 'cookieMore' });
  cookie.querySelectorAll('[data-cookie-close]').forEach(b => set(b, { 'on-click': 'closeCookie' }));
  set(cookie.querySelector('[data-cookie-more]'), { 'on-click': 'moreCookie', 'attr-aria-expanded': 'cookieMore' });
  set($('[data-cookie-open]'), { 'on-click': 'openCookie' });
  if ($('#inquiry')) {
    const first = page === 'Oferta' ? 'oferta' : 'proiect';
    for (const r of $$('[name=tip]')) set(r, { 'attr-checked': 'is_' + r.value, 'on-change': 'pick_' + r.value });
    for (const box of $$('[data-for]')) {
      box.hidden = false;
      box.querySelector('input').disabled = false;
      set(box, { if: 'is_' + box.dataset.for, hint: String(box.dataset.for === first) });
    }
    $('#quantity-error').remove();
    set($('#inquiry-product'), { 'attr-value': 'produs', 'on-change': 'setProdus' });
    set($('#inquiry-application'), { 'attr-value': 'aplicatie', 'on-change': 'setAplicatie' });
    if (page === 'Oferta') { set($('#picked'), { if: 'hasDefault', hint: 'true' }); set($('#picked-clear'), { 'on-click': 'clearProdus' }); } else $('#picked').remove();
    for (const [id, key] of [['name', 'nume'], ['email', 'email'], ['message', 'mesaj']]) {
      set($('#inquiry-' + id), { 'on-change': 'set_' + key, 'attr-aria-invalid': 'bad_' + key });
      const error = $('#' + id + '-error');
      error.hidden = false;
      set(error, { if: 'bad_' + key });
    }
    const fields = $('#inquiry-fields');
    fields.removeAttribute('disabled');
    set(fields, { if: 'editing', hint: 'true', 'attr-disabled': 'busy' });
    const button = $('#inquiry [type=submit]'), text = button.querySelector('.text'), wait = text.cloneNode(true);
    button.type = 'button';
    set(button, { 'on-click': 'submit', class: 'busyClass' });
    set(text, { if: 'idle', hint: 'true' });
    wait.textContent = 'Se verifică…';
    set(wait, { if: 'busy' });
    text.after(wait);
    set($('#simulate-error'), { 'attr-checked': 'simulate', 'on-change': 'toggleSimulate' });
    $('#inquiry-progress').remove();
    const bad = $('#inquiry-failure'), good = $('#inquiry-result');
    bad.hidden = good.hidden = false;
    set(bad, { if: 'failed' });
    set(good, { if: 'done' });
    set(good.querySelector('button'), { 'on-click': 'restart' });
  }
  if (page === 'Categorie') {
    info.items = $$('#results > div').map((d, i) => {
      set(d, { if: 'show_' + i, hint: 'true' });
      return { sub: d.dataset.subcategorie, tip: d.dataset.tip, domeniu: d.dataset.domeniu.split('|'), functie: d.dataset.functie.split('|'), text: d.dataset.q };
    });
    const names = { q: 'q', subcategorie: 'sub', tip: 'tip', domeniu: 'domeniu', functie: 'functie' };
    for (const el of $$('#filters [name]')) set(el, { 'attr-value': 'f_' + names[el.name], 'on-change': 'set_' + names[el.name] });
    set($('#count'), { text: 'countText' });
    $('#chips').remove();
    $('#filter-count').remove();
    $('#clear').hidden = $('#empty').hidden = false;
    set($('#clear'), { if: 'filtered', 'on-click': 'resetFilters' });
    set($('#filter-toggle'), { 'on-click': 'toggleFilters', 'attr-aria-expanded': 'filtersOpen' });
    set($('#filters'), { class: 'filtersClass' });
    set($('#empty'), { if: 'none' });
    set($('#empty [data-reset]'), { 'on-click': 'resetFilters' });
  }
  return info;
}

// ---------- a lapok működése ----------
const COMMON = `    const s = this.state, set = (patch) => () => this.setState(patch);
    const out = {
      menuOpen: s.menu, menuClass: s.menu ? 'open' : '', toggleMenu: set({ menu: !s.menu }),
      cookieOpen: s.cookie, cookieMore: s.more, openCookie: set({ cookie: true, more: false }), closeCookie: set({ cookie: false }),
      moreCookie: set(s.more ? { cookie: false } : { more: true })
    };
`;
const FORM = `    const checks = { nume: (v) => v.trim().length > 0, email: (v) => /^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(v), mesaj: (v) => v.trim().length > 0 };
    for (const tip of ['oferta', 'demonstratie', 'proiect', 'contact']) { out['is_' + tip] = s.tip === tip; out['pick_' + tip] = set({ tip }); }
    for (const key of Object.keys(checks)) {
      out['bad_' + key] = !!s.bad[key];
      out['set_' + key] = (e) => { const v = e.target.value; this.setState((p) => ({ [key]: v, bad: { ...p.bad, [key]: p.bad[key] && !checks[key](v) } })); };
    }
    Object.assign(out, {
      produs: s.produs, setProdus: (e) => this.setState({ produs: e.target.value }), clearProdus: set({ produs: '' }), hasDefault: s.produs === 'robot-de-livrare',
      aplicatie: s.aplicatie, setAplicatie: (e) => this.setState({ aplicatie: e.target.value }),
      simulate: s.simulate, toggleSimulate: set({ simulate: !s.simulate }),
      editing: s.step !== 'done', busy: s.step === 'busy', idle: s.step !== 'busy', busyClass: s.step === 'busy' ? 'busy' : '', failed: s.failed, done: s.step === 'done',
      mood: s.step === 'busy' ? 'asteapta' : s.step === 'done' ? 'bucuros' : s.failed || Object.values(s.bad).some(Boolean) ? 'trist' : 'neutral',
      restart: set({ step: 'edit', nume: '', email: '', mesaj: '', bad: {} }),
      submit: () => {
        if (s.step === 'busy') return;
        const bad = {};
        for (const key of Object.keys(checks)) if (!checks[key](s[key])) bad[key] = true;
        if (Object.keys(bad).length) { this.setState({ bad, failed: false }); return; }
        this.setState({ step: 'busy', failed: false, bad: {} });
        this.timer = setTimeout(() => this.setState(s.simulate ? { step: 'edit', failed: true, simulate: false } : { step: 'done' }), 900);
      }
    });
`;
const FILTER = `    const norm = (v) => v.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').trim().toLowerCase();
    const f = s.f;
    const shown = items.map((i) => (!f.q || norm(i.text).includes(norm(f.q))) && (!f.sub || i.sub === f.sub) && (!f.tip || i.tip === f.tip) && (!f.domeniu || i.domeniu.includes(f.domeniu)) && (!f.functie || i.functie.includes(f.functie)));
    shown.forEach((v, i) => { out['show_' + i] = v; });
    const n = shown.filter(Boolean).length;
    for (const key of Object.keys(f)) { out['f_' + key] = f[key]; out['set_' + key] = (e) => this.setState({ f: { ...f, [key]: e.target.value } }); }
    Object.assign(out, {
      countText: n + (n === 1 ? ' rezultat' : ' rezultate'), none: n === 0, filtered: Object.values(f).some(Boolean),
      resetFilters: set({ f: { q: '', sub: '', tip: '', domeniu: '', functie: '' } }),
      filtersOpen: s.filtersOpen, filtersClass: s.filtersOpen ? 'open' : '', toggleFilters: set({ filtersOpen: !s.filtersOpen })
    });
`;
const EYES = `  componentDidMount() {
    // A robotok szeme a mutatót követi; csökkentett mozgásnál egyenesen néz.
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.look = (e) => {
      if (calm.matches) return;
      for (const eye of document.querySelectorAll('[data-track]')) {
        const b = eye.getBoundingClientRect(), dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2, far = Math.hypot(dx, dy) || 1, pull = Math.min(1, far / 280);
        eye.style.setProperty('--dx', (dx / far * pull).toFixed(3));
        eye.style.setProperty('--dy', (dy / far * pull).toFixed(3));
      }
    };
    addEventListener('pointermove', this.look, { passive: true });
  }
`;
const logic = (page, info) => {
  const start = {
    Oferta: ", tip: 'oferta', produs: 'robot-de-livrare', aplicatie: ''",
    Aplicatie: ", tip: 'proiect', produs: '', aplicatie: 'hoteluri'",
    Categorie: ", filtersOpen: false, f: { q: '', sub: '', tip: '', domeniu: '', functie: '' }"
  }[page] || '';
  const form = page === 'Oferta' || page === 'Aplicatie';
  return 'class Component extends DCLogic {\n  constructor(props) {\n    super(props);\n    this.state = { menu: false, cookie: false, more: false' + start
    + (form ? ", nume: '', email: '', mesaj: '', bad: {}, step: 'edit', failed: false, simulate: false" : '') + ' };\n  }\n'
    + EYES + '  componentWillUnmount() { ' + (form ? 'clearTimeout(this.timer); ' : '') + "removeEventListener('pointermove', this.look); }\n" + '  renderVals() {\n' + COMMON + (form ? FORM : '')
    + (page === 'Categorie' ? '    const items = ' + JSON.stringify(info.items) + ';\n' + FILTER : '') + '    return out;\n  }\n}';
};
const wrap = (title, r, script, w, h, lang) => '<!doctype html>\n<html lang="' + lang + '">\n<head>\n<meta charset="utf-8">\n<title>' + title + '</title>\n<script src="./support.js"></script>\n</head>\n<body>\n<x-dc>\n<helmet>\n<link rel="stylesheet" href="' + FONTS.replace(/&/g, '&amp;') + '">\n<style>\n' + r.css + '\n</style>\n</helmet>\n' + r.html
  + "\n</x-dc>\n<script type=\"text/x-dc\" data-dc-script data-props='" + JSON.stringify({ $preview: { width: w, height: h } }) + "'>\n" + script + '\n</script>\n</body>\n</html>\n';

(async () => {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp' };
  const server = http.createServer((q, a) => {
    let p = path.join(dist, decodeURIComponent(q.url.split('?')[0]));
    if (/[\\/]$/.test(p)) p = path.join(p, 'index.html');
    fs.readFile(p, (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); a.end(e ? '' : d); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  fs.mkdirSync(OUT, { recursive: true });
  const jobs = [];
  for (const p of PAGES) for (const mobile of [false, true]) jobs.push({ ...p, mobile });
  for (const [board, title] of Object.entries(SYSTEM)) jobs.push({ file: 'Sistem', url: '/sistem/', title, board });
  const sizes = {};
  await Promise.all(jobs.map(async job => {
    const w = job.mobile ? 390 : 1440;
    const pg = await browser.newPage({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await pg.goto(base + job.url + (job.url.includes('?') ? '&' : '?') + 'curat');
    await pg.evaluate(async () => {
      document.querySelectorAll('img').forEach(i => { i.loading = 'eager'; });
      await document.fonts.ready;
      await Promise.all([...document.images].filter(i => i.src).map(i => i.decode().catch(() => {})));
      await new Promise(r => setTimeout(r, 400));
    });
    if (job.board) await pg.evaluate(b => { document.querySelector('main > div').dataset.board = b; }, job.board);
    const h = Math.ceil(await pg.evaluate(b => b ? document.querySelector('[data-board="' + b + '"]').getBoundingClientRect().height : document.documentElement.scrollHeight, job.board));
    const info = job.board ? {} : await pg.evaluate(prepare, { page: job.file });
    const r = await pg.evaluate(convert, { images, mobile: !!job.mobile, board: job.board });
    const name = 'V4-' + job.file + (job.mobile ? '-mobil' : '');
    const script = job.board ? 'class Component extends DCLogic {\n  renderVals() {\n    return {};\n  }\n}' : logic(job.file, info);
    fs.writeFileSync(path.join(OUT, name + '.dc.html'), wrap(job.title + (job.mobile ? ' · mobil' : ''), r, script, w, h, job.board ? 'hu' : 'ro'));
    sizes[name] = { w, h, title: job.title, kb: Math.round((r.html.length + r.css.length) / 1024) };
    await pg.close();
  }));
  fs.writeFileSync(path.join(OUT, '../meretek.json'), JSON.stringify(sizes, null, 1));
  console.log(Object.entries(sizes).map(([k, v]) => k + ' ' + v.w + '×' + v.h + ' ' + v.kb + ' kB').join('\n'));
  await browser.close();
  server.close();
})().catch(e => { console.error(e); process.exit(1); });
