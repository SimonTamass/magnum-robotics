// Trusted operator tool. A proposal is data, never a project, checkout or script.
import {spawnSync} from 'node:child_process';
import {cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {dataFiles, editorContext, json, prepareProposal} from './editor-data.mjs';
import {origin as httpsOrigin, requireThat as check} from './policy.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const template = name => readFileSync(new URL('./editor-chat/' + name, import.meta.url), 'utf8');
export function snapshot() {
  return Object.fromEntries(dataFiles.map(file => [file, readFileSync(join(root, file), 'utf8')]));
}

export function exportKit(files, dest) {
  const context = editorContext(files);
  const viewer = template('previzualizare.html');
  check(viewer.split('__CONTEXT_BASE64__').length === 2, 'Șablon invalid.');
  const instructions = 'Citește AGENTS.md și aplică regulile lui. Editează exclusiv propunere.json.\n';
  const contents = {
    'context.json': json(context),
    'propunere.json': json({revizie: context.revizie, sursa:'', rezumat:'', modificari:[]}),
    'README.md': template('README.md'),
    'AGENTS.md': template('AGENTS.md'),
    'CLAUDE.md': '@AGENTS.md\n\n' + instructions,
    '.github/copilot-instructions.md': instructions,
    'previzualizare.html': viewer.replace('__CONTEXT_BASE64__', Buffer.from(JSON.stringify(context)).toString('base64'))
  };
  mkdirSync(dest); // Refuse to overwrite an existing client workspace or draft.
  mkdirSync(join(dest, '.github'));
  for (const [file, body] of Object.entries(contents)) writeFileSync(join(dest, file), body, {flag: 'wx'});
}

// Produce a portable, data-only patch for a separate, human-reviewed branch.
// Both names and paths are fixed here. No paths or Git options from the client.
export function makePatch(folder, before, after) {
  let patch = '';
  for (const file of dataFiles.filter(file => before[file] !== after[file])) {
    for (const [side, data] of [['old',before],['new',after]]) {
      mkdirSync(join(folder, side, 'website/src/data'), {recursive:true});
      writeFileSync(join(folder, side, 'website', file), data[file].replaceAll('\r\n','\n'), {flag:'wx'});
    }
    const result = spawnSync('git', ['-c','core.autocrlf=false','diff','--no-index','--no-color','--no-ext-diff',
      '--no-textconv','--src-prefix=a/','--dst-prefix=b/','--','old/website/'+file,'new/website/'+file],
    {cwd:folder, encoding:'utf8', maxBuffer:2**21});
    check(result.status === 1 && result.stdout?.startsWith('diff --git '), 'Nu am putut genera diferența.');
    patch += result.stdout.replace(/^(diff --git a\/|--- a\/)old\//gm, '$1')
      .replace(/^(diff --git [^\n]+ b\/|\+\+\+ b\/)new\//gm, '$1');
  }
  writeFileSync(join(folder, 'content.patch'), patch, {flag:'wx'});
  return patch;
}

export const origin = 'http://127.0.0.1:4691';
export function buildPreview(prepared, referenceOrigin) {
  const reports = join(root, 'reports');
  mkdirSync(reports, {recursive:true});
  const folder = mkdtempSync(join(reports, 'editor-'));
  const stage = join(folder, 'preview');
  mkdirSync(stage);
  for (const path of ['src','public','scripts','server/error-pages.mjs','package.json','tsconfig.json','astro.config.mjs']) {
    cpSync(join(root,path), join(stage,path), {recursive:true, filter: path => {
      check(!lstatSync(path).isSymbolicLink(), 'Legătură simbolică în sursă.');
      return true;
    }});
  }
  for (const file of dataFiles) writeFileSync(join(stage, file), prepared.after[file]);
  const env = {SITE_MODE:'preview', SITE_URL:origin, ASTRO_TELEMETRY_DISABLED:'1'};
  if (referenceOrigin) {
    check(prepared.removal, 'Referința este disponibilă doar pentru retragerea verificată a unui produs.');
    env.SITE_URL = httpsOrigin(referenceOrigin);
    env.ADMIN_HOSTED = '1';
  }
  for (const key of ['PATH','SystemRoot','TEMP','TMP','HOME','USERPROFILE','LOCALAPPDATA','APPDATA','LANG']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  for (const args of [['scripts/check-site.mjs'], ['scripts/check-data.mjs'],
    [join(root, 'node_modules/astro/bin/astro.mjs'), 'build'], ['scripts/audit-build.mjs']]) {
    const child = spawnSync(process.execPath, args, {cwd:stage, env, stdio:'inherit', timeout:180000});
    check(child.status === 0, 'Previzualizare nereușită. Nu aplica modificările.');
  }
  if (prepared.removal) {
    const release = JSON.parse(readFileSync(join(stage, 'dist/.release.json'), 'utf8'));
    const {url, aliases, redirect, slug} = prepared.removal;
    check(!Object.hasOwn(release.hashes, url+'index.html') &&
      [url, ...aliases].every(path => release.redirects[path] === redirect) &&
      (!referenceOrigin || (release.origin === referenceOrigin && release.local &&
        !release.local.products.some(product => product.slug === slug))),
    'Verificarea retragerii sau a redirecționărilor a eșuat.');
  }
  return {folder,stage};
}

export async function preview(before, prepared, serve = false, referenceOrigin) {
  check(!referenceOrigin || !serve, 'Referința pentru găzduire nu poate fi servită local.');
  const {folder,stage} = buildPreview(prepared, referenceOrigin);
  check(json(snapshot()) === json(before), 'Sursa s-a schimbat în timpul verificării.');
  makePatch(folder, before, prepared.after);
  writeFileSync(join(folder, 'review.json'), json({proposal:prepared.request, changes:prepared.changes,
    drafts:prepared.drafts, removal:prepared.removal}));
  console.log('Rezultat privat pentru revizie locală', folder);
  if (referenceOrigin) console.log('Referință propusă pentru verificare separată de operator',join(stage,'dist'));
  if (!serve) return {folder};
  return {folder,server:await servePreview(stage)};
}

export async function servePreview(stage) {
  const {makeServer} = await import('../server/site.mjs');
  const {createInquiries} = await import('../server/inquiries/index.mjs');
  // The actual preview API simulates submission in memory, with no administrator,
  // database, SMTP, production environment variables or public network listener.
  const isolated = {SITE_MODE:'preview', SITE_URL:origin};
  const inquiries = await createInquiries({root:stage,env:isolated});
  const server = await makeServer({root:stage,env:isolated,inquiries});
  server.once('close', () => inquiries.close());
  await new Promise((ready, fail) => {
    server.once('error', fail);
    server.listen(4691,'127.0.0.1',ready);
  });
  console.log('Previzualizare locală', origin + '/ro/');
  return server;
}

async function main([command, path, option, ...extra]) {
  check(['export','validate','preview','reference'].includes(command) && path && !extra.length &&
    (command === 'reference' ? option : (!option || (command === 'preview' && option === '--serve'))),
  'npm run editor -- export DOSAR_NOU | validate FIȘIER_JSON | preview FIȘIER_JSON [--serve] | reference FIȘIER_JSON ORIGINE_HTTPS');
  const files = snapshot();
  const target = resolve(path);
  if (command === 'export') {
    exportKit(files, target);
    console.log('Pachet editorial creat', target);
    return;
  }
  const stat = lstatSync(target);
  check(stat.isFile() && stat.size <= 256 * 1024, 'Este necesar un fișier JSON local de maximum 256 KiB.');
  const prepared = prepareProposal(files, new TextDecoder('utf-8', {fatal:true}).decode(readFileSync(target)));
  console.log('Modificări validate', prepared.changes.length);
  if (prepared.removal) {
    console.log('ȘTERGERE PROPUSĂ · necesită aprobare umană', prepared.removal);
  }
  console.log('Schițe excluse din site', prepared.drafts);
  if (command === 'preview') await preview(files, prepared, option === '--serve');
  if (command === 'reference') await preview(files, prepared, false, httpsOrigin(option));
}
if (import.meta.main) {
  try { await main(process.argv.slice(2)); }
  catch (error) {
    console.error('Editor MAGNUM ·', error.message);
    process.exitCode = 1;
  }
}
