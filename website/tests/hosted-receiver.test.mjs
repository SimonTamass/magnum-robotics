import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawn, spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {PassThrough} from 'node:stream';
import {buffer} from 'node:stream/consumers';
import {cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync, gunzipSync} from 'node:zlib';
import {command, readHeader, unpack} from '../ops/hosted/receiver.mjs';
import {verifySite} from '../ops/hosted/verify-site.mjs';
import {errorStatuses} from '../server/error-pages.mjs';

const script = fileURLToPath(new URL('../ops/hosted/receiver.mjs', import.meta.url));
const sha = 'a'.repeat(40);
const origin = 'https://preview.example.org';
const action = verb => `${verb} ${sha} 123 1`;
const unpackArchive = bytes => unpack(bytes, sha, origin);

function fixture(t, statusCodes = [404]) {
  const cwd = mkdtempSync(join(tmpdir(), 'magnum-receiver-'));
  t.after(() => rmSync(cwd, {force: true, recursive: true, maxRetries: 3}));
  const write = (name, value) => {
    const path = join(cwd, name);
    mkdirSync(dirname(path), {recursive: true});
    writeFileSync(path, value);
  };
  const read = name => readFileSync(join(cwd, name), 'utf8');
  const raw = input => spawnSync(process.execPath, [script], {
    cwd, input, encoding: 'utf8', env: {...process.env, SSH_ORIGINAL_COMMAND: 'check'}, timeout: 8000
  });
  const run = (cmd, input = '') => raw(Buffer.concat([Buffer.from(cmd + '\n'), Buffer.from(input)]));
  write('host', 'preview.example.org');
  write('state/preserve', 'protected');
  write('guard/runtime/ops/hosted/run.mjs', 'pinned runner');
  write('guard/runtime/admin/app.js', 'pinned admin');
  write('guard/runtime/node_modules/nodemailer/package.json', '{}');
  write('guard/runtime/server/site.mjs', 'pinned site');
  write('guard/activate.mjs', `
    import {text} from 'node:stream/consumers';
    console.log(JSON.stringify([...process.argv.slice(2), await text(process.stdin)]));
  `);
  mkdirSync(join(cwd, 'releases'));
  write('REVISION', sha + '\n');
  const snippet = '<script>void 0</script>';
  const hashes = ["'sha256-" + createHash('sha256').update('void 0').digest('base64') + "'"];
  write('dist/index.html', 'Index' + snippet);
  for (const status of statusCodes) write('dist/'+status+'.html', 'Error '+status + snippet);
  write('dist/ro/index.html', 'Romanian homepage' + snippet);
  write('dist/_astro/app.js', 'client script');
  write('dist/robots.txt', 'User-agent: *\nDisallow: /\n');
  const catalog = {products: [], applications: []};
  write('dist/.release.json', JSON.stringify({
    mode: 'preview', origin, analytics: false, local: catalog, redirects: {},
    hashes: {'/ro/index.html': hashes, '/index.html': hashes,
      ...Object.fromEntries(statusCodes.map(code=>['/'+code+'.html',hashes]))}
  }));
  write('src/data/catalog.json', JSON.stringify(catalog));
  cpSync(join(cwd, 'dist'), join(cwd, 'guard/baseline/dist'), {recursive: true});
  const archive = execFileSync('tar', ['--format=ustar', '-czf', '-', 'REVISION', 'dist', 'src/data/catalog.json'], {cwd});
  return {cwd, raw, run, read, write, archive};
}

test('hosted releases carry every approved error document and its script policy', t => {
  const {archive,cwd} = fixture(t,errorStatuses);
  const files=unpackArchive(archive);
  for(const status of errorStatuses) assert(files.has('dist/'+status+'.html'));
  verifySite(files,join(cwd,'guard/baseline/dist'));
});

test('bounded ASCII header preserves packed bytes and accepts split input', async () => {
  const stream = new PassThrough();
  const header = readHeader(stream);
  stream.write('upl');
  await new Promise(resolve => setImmediate(resolve));
  const binary = Buffer.from([0x1f, 0x8b, 0x08, 0, 0xff, 10]);
  stream.end(Buffer.concat([Buffer.from(action('upload').slice(3) + '\n'), binary]));
  assert.equal(await header, action('upload'));
  assert.deepEqual(await buffer(stream), binary);
  await assert.rejects(readHeader(new PassThrough(), 10), /Unsupported operation/);
});

test('forced receiver ignores SSH command metadata and refuses empty or malformed stdin', t => {
  const {raw} = fixture(t);
  for (const bad of ['', '\n', 'check', 'check\r\n', 'a'.repeat(100) + '\n', 'chèck\n', 'check\0\n']) {
    const result = raw(bad);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /Unsupported operation/);
  }
});

test('activation can read a later confirmation on the same SSH stream', async t => {
  const {cwd, run, write, archive} = fixture(t);
  assert.equal(run(action('upload'), archive).status, 0);
  write('guard/activate.mjs', `
    import {text} from 'node:stream/consumers';
    console.log('ready');
    if (await text(process.stdin) !== 'confirm\\n') process.exitCode = 1;
  `);
  const child = spawn(process.execPath, [script], {cwd, timeout: 8000});
  const closed = once(child, 'close');
  child.stdin.write(action('activate') + '\n');
  const [ready] = await Promise.race([once(child.stdout, 'data'), closed]);
  assert.equal(ready.toString().trim(), 'ready');
  child.stdin.end('confirm\n');
  assert.equal((await closed)[0], 0);
});

test('only exact check, upload and activate requests are accepted', () => {
  assert.deepEqual(command('check'), {action: 'check'});
  assert.deepEqual(command(action('upload')), {action: 'upload', sha, run: 123, attempt: 1});
  assert.deepEqual(command(action('activate')), {action: 'activate', sha, run: 123, attempt: 1});
  for (const bad of [undefined, '', 'check\n', 'check arg', 'status', 'upload', action('upload') + '\n',
    action('upload') + ' extra', action('activate').toUpperCase(), 'upload ./path 123 1',
    'upload ' + sha + ' 00 1', 'upload ' + sha + ' 9999999999999999 1', 'activate ' + sha + ' 123 0']) {
    assert.throws(() => command(bad), /Unsupported operation/);
  }
});

test('rejects invalid USTAR paths, links, extensions, checksums, modes, framing and incorrect metadata', t => {
  const {archive} = fixture(t);
  assert.match(unpackArchive(archive).get('dist/ro/index.html').toString(), /^Romanian homepage/);
  const tar = gunzipSync(archive);
  const header = (name, type = '0', mode = '0000644') => {
    const extra = Buffer.from(tar.subarray(0, 1024));
    extra.fill(0, 0, 100);
    extra.write(name);
    extra.write(mode, 100);
    extra.write(type, 156);
    extra.fill(32, 148, 156);
    const sum = extra.subarray(0, 512).reduce((a, b) => a + b, 0);
    extra.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
    return gzipSync(Buffer.concat([extra, tar]));
  };
  assert(unpackArchive(header('dist/img/valid.webp')).has('dist/img/valid.webp'));
  for (const status of errorStatuses) {
    if (status===404) continue;
    const name='dist/'+status+'.html';
    const changed=header(name);
    // Unknown document metadata must never be accepted, even for an allowed filename.
    assert.throws(() => unpackArchive(changed), /Invalid preview archive/);
  }
  for (const name of ['dist/200.html','dist/499.html','dist/505.html','REVISION', 'dist/_astro/APP.js', 'dist/../server/bad.mjs', 'dist/img/.secret.webp',
    '/dist/img/icon.webp', 'dist/img/a\\b.webp', 'dist/img/node_modules/icon.webp', 'dist/img/con.jpg',
    'ops/hosted/run.mjs', 'admin/app.js', 'state/admin.sqlite', 'dist/api/index.html', 'dist/img/code.js']) {
    assert.throws(() => unpackArchive(header(name)), /Invalid preview archive/);
  }
  for (const type of ['1', '2', '3', '4', '5', '6', 'x', 'g', 'L']) {
    assert.throws(() => unpackArchive(header('dist/img/picture.webp', type)));
  }
  assert.throws(() => unpackArchive(header('dist/img/picture.webp', '0', '0004644')));
  assert.throws(() => unpackArchive(gzipSync(tar.subarray(0, 1024))));
  assert.throws(() => unpackArchive(gzipSync(Buffer.concat([tar, Buffer.alloc(512, 1)]))));
  assert.throws(() => unpack(archive, 'b'.repeat(40), origin));
  assert.throws(() => unpack(archive, sha, 'https://other.example.org'));
  tar[100] ^= 1;
  assert.throws(() => unpackArchive(gzipSync(tar)));
});

test('forced command stages one upload, activates only the pinned runtime and rejects replay', t => {
  const {cwd, run, read, archive} = fixture(t);
  const check = run('check');
  assert.equal(check.status, 0, check.stderr);
  assert.equal(check.stdout.trim(), 'MAGNUM restricted deploy ready');
  assert.equal(run('other').status, 1);
  assert.equal(run(action('activate')).status, 1);
  assert.equal(run(action('upload'), 'invalid').status, 1);
  assert(!existsSync(join(cwd, 'guard/last-upload.json')));
  const uploaded = run(action('upload'), archive);
  assert.equal(uploaded.status, 0, uploaded.stderr);
  assert.deepEqual(readdirSync(join(cwd, 'releases')), []);
  assert.equal(run(action('upload'), archive).status, 1);
  assert.equal(run(action('activate').replace('123', '124')).status, 1);
  const activated = run(action('activate'), 'confirm\n');
  assert.equal(activated.status, 0, activated.stderr);
  const dir = 'releases/auto-' + sha + '-123-1';
  assert.deepEqual(JSON.parse(activated.stdout), [dir, origin, 'confirm\n']);
  assert.equal(read(dir + '/ops/hosted/run.mjs'), 'pinned runner');
  assert.equal(read(dir + '/server/site.mjs'), 'pinned site');
  assert.equal(read(dir + '/admin/app.js'), 'pinned admin');
  assert.equal(read(dir + '/dist/ro/index.html'), read('dist/ro/index.html'));
  assert.equal(run(action('activate')).status, 1);
  assert.equal(run(action('upload').replace('123', '122'), archive).status, 1);
  assert.equal(read('state/preserve'), 'protected');
  assert(!existsSync(join(cwd, 'guard/pending.tar.gz')));
  assert(!existsSync(join(cwd, 'guard/receiver.lock')));
});

test('a change to the trusted JavaScript baseline blocks activation before installation', t => {
  const {cwd, run, write, archive} = fixture(t);
  assert.equal(run(action('upload'), archive).status, 0);
  write('guard/baseline/dist/_astro/app.js', 'another script');
  const result = run(action('activate'));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /unreviewed JS or SVG/);
  assert.deepEqual(readdirSync(join(cwd, 'releases')), []);
});

test('ordinary text edits pass while page loss, product loss and changed redirects fail closed', t => {
  const {cwd, write, archive} = fixture(t);
  const base = join(cwd, 'guard/baseline/dist');
  const site = unpackArchive(archive);
  const page = 'dist/ro/index.html';
  const manifest = JSON.parse(site.get('dist/.release.json'));
  site.set(page, Buffer.from('Pagina principală actualizată<script>void 0</script>'));
  verifySite(site, base);
  const incomplete = new Map(site);
  incomplete.set(page, Buffer.from('empty'));
  assert.throws(() => verifySite(incomplete, base), /truncated/);
  incomplete.delete(page);
  assert.throws(() => verifySite(incomplete, base), /page metadata/);
  const changed = structuredClone(manifest);
  changed.redirects['/ro/contact/'] = '/ro/';
  site.set('dist/.release.json', Buffer.from(JSON.stringify(changed)));
  assert.throws(() => verifySite(site, base), /redirects/);
  site.set('dist/.release.json', Buffer.from(JSON.stringify(manifest)));
  manifest.local.products.push({slug: 'previous-model', name: 'Previous model'});
  write('guard/baseline/dist/.release.json', JSON.stringify(manifest));
  assert.throws(() => verifySite(site, base), /missing products/);
});

test('an archive cannot approve its own inline code or override the pinned SVG', t => {
  const {cwd, write, archive} = fixture(t);
  const base = join(cwd, 'guard/baseline/dist');
  const site = unpackArchive(archive);
  const changed = new Map(site);
  const hash = "'sha256-" + createHash('sha256').update('void 1').digest('base64') + "'";
  const manifest = JSON.parse(site.get('dist/.release.json'));
  manifest.hashes['/ro/index.html'] = [hash];
  changed.set('dist/ro/index.html', Buffer.from('Romanian homepage<script>void 1</script>'));
  changed.set('dist/.release.json', Buffer.from(JSON.stringify(manifest)));
  assert.throws(() => verifySite(changed, base), /inline script/);
  write('guard/baseline/dist/favicon.svg', '<svg/>\n');
  site.set('dist/favicon.svg', Buffer.from('<svg/>\r\n'));
  assert.throws(() => verifySite(site, base), /unreviewed JS or SVG/);
  site.set('dist/favicon.svg', Buffer.from('<svg/>\n'));
  verifySite(site, base);
});

test('stale or superseded candidates and concurrent calls cannot activate', t => {
  const {cwd, run, read, write, archive} = fixture(t);
  assert.equal(run(action('upload'), archive).status, 0);
  const record = JSON.parse(read('guard/last-upload.json'));
  write('guard/last-upload.json', JSON.stringify({...record, time: Date.now() - 301000}));
  assert.equal(run(action('activate')).status, 1);
  const retry = action('upload').replace('123 1', '123 2');
  assert.equal(run(retry, archive).status, 0);
  assert.equal(run(action('activate')).status, 1);
  write('guard/receiver.lock', 'ongoing');
  assert.equal(run(retry.replace('upload', 'activate')).status, 1);
  assert.equal(read('guard/receiver.lock'), 'ongoing');
  assert.deepEqual(readdirSync(join(cwd, 'releases')), []);
});
