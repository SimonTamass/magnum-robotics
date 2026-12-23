import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { brotliCompressSync } from 'node:zlib';

const digest = value => createHash('sha256').update(value).digest('hex');
const escapeText = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const homepage = '/ro/index.html';

export function archive(db, compressible, initial) {
  function manifest(build) {
    const row = db.prepare('SELECT manifest FROM builds WHERE digest=?').get(build);
    if (!row || digest(row.manifest) !== build) throw new Error('Invalid site manifest');
    return JSON.parse(row.manifest);
  }

  function capture({release, files}) {
    const insert = db.prepare('INSERT OR IGNORE INTO assets VALUES (?,?)');
    const entries = {};
    for (const url of [...files.keys()].sort()) {
      const bytes = readFileSync(files.get(url).disk);
      entries[url] = digest(bytes);
      insert.run(entries[url], bytes);
    }
    const json = JSON.stringify({release, entries});
    const build = digest(json);
    db.prepare('INSERT OR IGNORE INTO builds VALUES (?,?)').run(build, json);
    return {
      build, intro: release.local.intro?.text ?? null,
      pages: Object.keys(entries).filter(path => /^\/(ro|hu|en)\/.*index\.html$/.test(path)).length,
      products: release.local.products.length
    };
  }

  function changes(before, after) {
    if (!before) return null;
    if (before.build === after.build) return ['/ro/'];
    const a = manifest(before.build).entries;
    const b = manifest(after.build).entries;
    const paths = new Set([...Object.keys(a), ...Object.keys(b)]);
    const changed = [...paths].filter(path => a[path] !== b[path]);
    if (before.intro !== after.intro && !changed.includes(homepage)) changed.push(homepage);
    return changed.map(path => path.replace(/index\.html$/, ''));
  }

  function load({build, intro}, previous) {
    const {release, entries} = manifest(build);
    if (release.mode !== initial.mode || release.origin !== initial.origin || !release.local ||
        !entries[homepage] || !entries['/404.html']) throw new Error('Invalid site build');
    const sameBuild = previous?.build === build;
    const files = new Map(sameBuild ? previous.files : []);
    const read = db.prepare('SELECT bytes FROM assets WHERE digest=?');
    for (const [url, hash] of Object.entries(entries)) {
      if (sameBuild && url !== homepage) continue;
      let bytes = Buffer.from(read.get(hash).bytes);
      if (digest(bytes) !== hash) throw new Error('Invalid site asset');
      const slot = release.local.intro;
      if (url === homepage && slot && intro !== slot.text) {
        const html = bytes.toString('utf8');
        bytes = Buffer.from(html.slice(0,slot.startOffset) + escapeText(intro) + html.slice(slot.endOffset));
      }
      const size = bytes.length;
      const compressed = compressible(url,size) ? brotliCompressSync(bytes,{params:{1:4}}) : null;
      files.set(url, {bytes,size,compressed});
    }
    const {products, applications} = release.local;
    const entry = item => [item.slug, item.name];
    const catalog = {product: new Map(products.map(entry)), application: new Map(applications.map(entry))};
    const models = products.map(({slug,name,type,image}) => {
      const src = '/img/' + image + '-320.webp';
      return {slug,name,type,image: files.has(src) ? src : null};
    });
    return {build,files,release,catalog,models};
  }

  return {capture, changes, load};
}
