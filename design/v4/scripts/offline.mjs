import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const source = join(project, 'dist');
const output = join(project, 'elozetes');
const manifestName = '.magnum-offline.json';
const manifest = join(output, manifestName);

async function statIfPresent(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

// Keep the manifest portable between Windows and Unix. Never follow a link
// into a different directory while copying or removing generated files.
async function listFiles(root) {
  const files = new Set();
  const directory = await statIfPresent(root);
  if (!directory) return files;
  if (!directory.isDirectory()) throw new Error(`Expected directory: ${root}`);
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    const path = join(entry.parentPath, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Unexpected link: ${path}`);
    if (entry.isFile()) files.add(relative(root, path).split(sep).join('/'));
  }
  return files;
}

const files = await listFiles(source);
if (!files.has('index.html')) throw new Error('Run astro build before creating the offline preview.');
if (files.has(manifestName)) throw new Error(`Reserved file name: ${manifestName}`);

function localLink(url, from) {
  if (!url || /^(?:[a-z][a-z0-9+.-]*:|\/\/|[?#])/i.test(url)) return url;
  const [, pathname, suffix] = url.match(/^([^?#]*)(.*)$/);
  const base = posix.dirname(from);
  const target = posix.resolve('/', base, decodeURIComponent(pathname)).slice(1);
  const file = files.has(target) ? target : posix.join(target, 'index.html');
  if (!files.has(file)) throw new Error(`Broken internal link in ${from}: ${url}`);
  return posix.relative(base, file).split('/').map(encodeURIComponent).join('/') + suffix;
}

function rewrite(text, from) {
  if (from.endsWith('.html')) {
    text = text.replace(
      /(\s(?:href|src|data-image|poster|action|formaction)\s*=\s*)(["'])(.*?)\2/gi,
      (_, name, quote, url) => name + quote + localLink(url, from) + quote
    );
    // Only the page chooser uses absolute URLs. Other options hold product IDs.
    text = text.replace(
      /(<option\b[^>]*?\svalue\s*=\s*)(["'])(\/.*?)\2/gi,
      (_, name, quote, url) => name + quote + localLink(url, from) + quote
    );
    text = text.replace(
      /(\ssrcset\s*=\s*)(["'])(.*?)\2/gi,
      (_, name, quote, candidates) => {
        const links = candidates.replace(/(^|,\s*)(\/(?!\/)[^\s,]+)/g,
          (_, separator, url) => separator + localLink(url, from));
        return name + quote + links + quote;
      }
    );
  }
  return text.replace(/url\(\s*(["']?)(\/(?!\/)[^"')]+)\1\s*\)/gi,
    (_, quote, url) => 'url(' + quote + localLink(url.trim(), from) + quote + ')');
}

const existing = await listFiles(output);
const previous = existing.has(manifestName) ? JSON.parse(await readFile(manifest, 'utf8')) : {};
const next = {};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const pages = new Map();

// Check every destination before changing an existing offline preview.
for (const file of files) {
  if (/\.(html|css)$/i.test(file)) {
    pages.set(file, rewrite(await readFile(join(source, file), 'utf8'), file));
  }
  if (existing.has(file)) {
    const current = digest(await readFile(join(output, file)));
    if (current !== previous[file]) throw new Error(`Refusing to overwrite an untracked or edited file: ${file}`);
  }
}

for (const file of files) {
  const destination = join(output, file);
  await mkdir(dirname(destination), { recursive: true });
  const data = pages.get(file) ?? await readFile(join(source, file));
  await writeFile(destination, data);
  next[file] = digest(data);
}

// Only paths enumerated inside elozetes/ are candidates for removal.
for (const file of existing) {
  if (file === manifestName || files.has(file) || !Object.hasOwn(previous, file)) continue;
  const path = join(output, file);
  if (digest(await readFile(path)) === previous[file]) await unlink(path);
}
await writeFile(manifest, JSON.stringify(next, null, 2) + '\n');
console.log(`Offline preview ready: elozetes/index.html (${files.size} files)`);
