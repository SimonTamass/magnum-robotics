// Installed by the operator outside every release. This is the only command
// allowed by the preview SSH key. The hosting jail strips SSH command metadata.
import {cpSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync,
  unlinkSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {verifySite} from './verify-site.mjs';

const MiB = 1024 ** 2;
const limit = 32 * MiB;
const record = 'guard/last-upload.json';
const staged = 'guard/pending.tar.gz';
const lock = 'guard/receiver.lock';
const ensure = (ok, reason = 'Invalid preview archive') => {
  if (!ok) throw Error(reason);
};

export function command(value) {
  if (value === 'check') return {action: 'check'};
  const match = /^(upload|activate) ([a-f0-9]{40}) ([1-9]\d{0,15}) ([1-9]\d{0,5})$/.exec(value);
  ensure(match && Number.isSafeInteger(Number(match[3])), 'Unsupported operation');
  const [, action, sha, run, attempt] = match;
  return {action, sha, run: Number(run), attempt: Number(attempt)};
}

// Read precisely through the first LF. Binary data already buffered on the
// same SSH stream belongs to the archive or to the activation handshake.
export function readHeader(input, timeout = 10000) {
  return new Promise((resolve, reject) => {
    let line = '';
    const timer = setTimeout(fail, timeout);
    function cleanup() {
      clearTimeout(timer);
      input.off('readable', read);
      input.off('end', fail);
      input.off('close', fail);
      input.off('error', fail);
    }
    function fail() {
      cleanup();
      input.destroy();
      reject(Error('Unsupported operation'));
    }
    function read() {
      let byte;
      while ((byte = input.read(1)) !== null) {
        if (byte[0] === 10 && line.length) {
          cleanup();
          return resolve(line);
        }
        if (byte[0] < 32 || byte[0] > 126 || line.length >= 99) return fail();
        line += String.fromCharCode(byte[0]);
      }
    }
    input.once('end', fail);
    input.once('close', fail);
    input.once('error', fail);
    input.on('readable', read);
  });
}

function pathAllowed(name, directory) {
  if (['dist/.release.json', 'REVISION', 'src/data/catalog.json'].includes(name)) return !directory;
  const parts = name.split('/');
  if (name.length > 240 || parts.length > 16 || parts[0] !== 'dist') return false;
  if (!parts.every(part => /^[a-zA-Z0-9_-][a-zA-Z0-9_.~-]{0,99}$/.test(part)
    && !part.endsWith('.') && part.toLowerCase() !== 'node_modules'
    && !/^(?:con|prn|aux|nul|com\d|lpt\d)$/i.test(part.split('.')[0]))) return false;
  if (name === 'dist') return directory;
  if (!['ro', 'hu', 'en', '_astro', 'fonts', 'img'].includes(parts[1])) {
    // This standalone guard is installed separately from the site's runtime.
    return !directory && /^dist\/(?:(?:index|400|401|403|404|405|408|410|413|414|429|500|502|503|504)\.html|robots\.txt|sitemap\.xml|favicon\.svg)$/.test(name);
  }
  if (directory) return true;
  if (parts.length < 3) return false;
  if (parts[1] === '_astro') return /\.(?:js|css|woff2|webp|svg)$/.test(name);
  if (['ro', 'hu', 'en'].includes(parts[1])) return parts.at(-1) === 'index.html';
  return /\.(?:txt|woff2|webp|png|jpe?g|avif|svg|pdf|mp4|vtt)$/.test(name);
}

const zeros = bytes => bytes.every(byte => byte === 0);
function field(bytes) {
  const text = bytes.toString('latin1');
  const end = text.indexOf('\0');
  if (end === -1) return text;
  ensure(zeros(bytes.subarray(end)));
  return text.slice(0, end);
}
function octal(bytes) {
  const match = /^ *([0-7]+)[\0 ]*$/.exec(bytes.toString('latin1'));
  ensure(match);
  return Number.parseInt(match[1], 8);
}

// Read the narrow USTAR format produced by CI. Archive paths, modes, links,
// owners and timestamps are never passed to a shell or system extractor.
export function unpack(input, sha, origin) {
  ensure(input.length <= limit);
  const tar = gunzipSync(input, {maxOutputLength: 48 * MiB});
  ensure(tar.length % 512 === 0);
  const files = new Map(), seen = new Set();
  let pos = 0;
  while (pos + 1024 <= tar.length && !zeros(tar.subarray(pos, pos + 512))) {
    const header = tar.subarray(pos, pos + 512);
    pos += 512;
    ensure(header.toString('latin1', 257, 265) === 'ustar\x0000');
    const checksum = header.reduce((sum, byte, i) => sum + (i >= 148 && i < 156 ? 32 : byte), 0);
    ensure(octal(header.subarray(148, 156)) === checksum);
    const directory = header[156] === 53;
    ensure((directory || header[156] === 48) && zeros(header.subarray(157, 257)));
    ensure(!(octal(header.subarray(100, 108)) & 0o7000));
    const prefix = field(header.subarray(345, 500));
    const base = field(header.subarray(0, 100));
    ensure(base && !base.startsWith('/'));
    const name = (prefix ? prefix + '/' : '') + (directory ? base.replace(/\/$/, '') : base);
    ensure(pathAllowed(name, directory) && seen.size < 2000 && !seen.has(name.toLowerCase()));
    seen.add(name.toLowerCase());
    const size = octal(header.subarray(124, 136));
    ensure(directory ? size === 0 : size > 0 && size <= 8 * MiB);
    const end = pos + Math.ceil(size / 512) * 512;
    ensure(end <= tar.length && zeros(tar.subarray(pos + size, end)));
    if (!directory) files.set(name, tar.subarray(pos, pos + size));
    pos = end;
  }
  ensure(tar.length - pos >= 1024 && zeros(tar.subarray(pos)));
  const read = name => files.get(name)?.toString('utf8');
  ensure([sha, sha + '\n'].includes(read('REVISION')) && read('dist/robots.txt') === 'User-agent: *\nDisallow: /\n');
  ensure(files.has('dist/ro/index.html') && files.has('dist/404.html') && files.has('dist/index.html'));
  const manifest = JSON.parse(read('dist/.release.json'));
  const catalog = JSON.parse(read('src/data/catalog.json'));
  ensure(manifest.mode === 'preview' && manifest.origin === origin && manifest.analytics === false);
  for (const key of ['products', 'applications']) {
    ensure(Array.isArray(manifest.local?.[key]) && Array.isArray(catalog[key]));
    ensure(manifest.local[key].every(item => typeof item.name === 'string' && /^[a-z0-9-]+$/.test(item.slug)));
  }
  for (const path of files.keys()) {
    if (!path.endsWith('.html')) continue;
    const hashes = manifest.hashes[path.slice(4)];
    ensure(Array.isArray(hashes) && hashes.every(hash => /^'sha256-[a-zA-Z0-9+/]{43}='$/.test(hash)));
  }
  for (const destination of Object.values(manifest.redirects)) {
    ensure(typeof destination === 'string' && /^\/(?:[A-Za-z0-9_-]+\/)*$/.test(destination));
  }
  return files;
}

async function receive() {
  const timer = setTimeout(() => process.stdin.destroy(Error('Upload timed out')), 90000);
  try {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of process.stdin) {
      bytes += chunk.length;
      ensure(bytes <= limit, 'Upload too large');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, bytes);
  } finally {
    clearTimeout(timer);
  }
}

function replace(path, bytes) {
  const temp = path + '.new';
  writeFileSync(temp, bytes, {flag: 'wx', mode: 0o600});
  renameSync(temp, path);
}

function install(files, target) {
  ensure(lstatSync('releases').isDirectory() && lstatSync('guard/runtime').isDirectory());
  ensure(!lstatSync(target, {throwIfNoEntry: false}), 'Release already exists');
  ensure(readdirSync('releases').filter(name => /^auto-|^\.incoming-/.test(name)).length < 10,
    'Inspect abandoned releases before continuing');
  const folder = mkdtempSync('releases/.incoming-');
  try {
    for (const [path, bytes] of files) {
      mkdirSync(dirname(folder + '/' + path), {recursive: true, mode: 0o700});
      writeFileSync(folder + '/' + path, bytes, {flag: 'wx', mode: 0o600});
    }
    // The operator owns all code executed by Node and the admin UI. In
    // particular, run.mjs must be copied so its real path points at this build.
    for (const name of ['admin', 'server', 'ops', 'node_modules']) {
      const source = 'guard/runtime/' + name;
      ensure(lstatSync(source).isDirectory(), 'Missing pinned runtime');
      cpSync(source, folder + '/' + name, {recursive: true, filter: path => {
        const stat = lstatSync(path);
        ensure(stat.isDirectory() || stat.isFile(), 'Invalid runtime file');
        return true;
      }});
    }
    renameSync(folder, target);
  } catch (error) {
    rmSync(folder, {recursive: true, force: true});
    throw error;
  }
}

async function main() {
  process.umask(0o077);
  const {action, sha, run, attempt} = command(await readHeader(process.stdin));
  const host = readFileSync('host', 'utf8').trim();
  ensure(/^[a-z0-9.-]+$/.test(host) && lstatSync('guard').isDirectory(), 'Invalid host');
  if (action === 'check') {
    process.stdin.destroy();
    ensure(lstatSync('guard/activate.mjs').isFile() && lstatSync('guard/runtime/ops/hosted/run.mjs').isFile()
      && lstatSync('releases').isDirectory(), 'Missing preview runtime');
    console.log('MAGNUM restricted deploy ready');
    return;
  }
  const origin = 'https://' + host;
  // Serialize before receiving data to limit memory use across SSH connections.
  // The trusted activator prepends its rollback handler so cleanup runs last.
  let installed;
  writeFileSync(lock, String(process.pid), {flag: 'wx'});
  process.once('exit', code => {
    try {
      if (code && installed && lstatSync('current').isSymbolicLink()
        && realpathSync(installed) === resolve(installed) && realpathSync('current') !== resolve(installed)) {
        rmSync(installed, {recursive: true});
      }
    } catch (error) {
      console.error('Retained unconfirmed release:', error.message);
    } finally {
      unlinkSync(lock);
    }
  });
  for (const signal of ['SIGHUP', 'SIGTERM', 'SIGINT']) process.once(signal, () => process.exit(1));
  const last = lstatSync(record, {throwIfNoEntry: false}) && JSON.parse(readFileSync(record, 'utf8'));
  if (action === 'upload') {
    ensure(!last || run > last.run || (run === last.run && sha === last.sha && attempt > last.attempt),
      'Replayed or stale upload');
    const input = await receive();
    unpack(input, sha, origin);
    // Only one candidate can be pending. Superseded uploads cannot fill releases.
    replace(staged, input);
    replace(record, JSON.stringify({sha, run, attempt, time: Date.now(), pending: true}));
    return;
  }
  ensure(last?.pending && last.sha === sha && last.run === run && last.attempt === attempt
    && Date.now() - last.time < 300000, 'No matching fresh upload');
  const target = `releases/auto-${sha}-${run}-${attempt}`;
  const files = unpack(readFileSync(staged), sha, origin);
  verifySite(files, 'guard/baseline/dist');
  replace(record, JSON.stringify({...last, pending: false}));
  unlinkSync(staged);
  install(files, target);
  installed = target;
  // Preserve SSH stdin, stdout and hangup signals. Never import an uploaded file.
  const script = resolve('guard/activate.mjs');
  ensure(lstatSync(script).isFile(), 'Missing activation program');
  process.argv = [process.execPath, script, target, origin];
  await import(pathToFileURL(script).href);
}

if (import.meta.main) {
  try { await main(); }
  catch (error) {
    process.stdin.destroy();
    console.error('Hosted preview refused:', error.message);
    process.exitCode = 1;
  }
}
