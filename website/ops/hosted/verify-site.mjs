// This module and its reference build are installed by a site operator. The
// restricted SSH key cannot write either one. Validate before staging a release.
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';

const check = (condition, reason) => {
  if (!condition) throw Error('Preview refused: ' + reason);
};
const scriptHash = code => "'sha256-" + createHash('sha256').update(code).digest('base64') + "'";

export function verifySite(files, baseline) {
  const reference = JSON.parse(readFileSync(baseline + '/.release.json', 'utf8'));
  const manifest = JSON.parse(files.get('dist/.release.json'));
  const html = [...files.keys()].filter(name => name.endsWith('.html')).map(name => name.slice(4));
  check(html.length === Object.keys(manifest.hashes).length, 'unexpected page metadata');
  for (const page of Object.keys(reference.hashes)) {
    const body = files.get('dist' + page);
    check(body && body.length >= readFileSync(baseline + page).length * 0.6, 'missing or truncated ' + page);
  }
  for (const field of ['products', 'applications']) {
    const current = new Set(manifest.local[field].map(item => item.slug));
    check(reference.local[field].every(item => current.has(item.slug)), 'missing ' + field);
  }
  check(JSON.stringify(reference.redirects) === JSON.stringify(manifest.redirects), 'unreviewed redirects');

  // Only previously approved external JavaScript and SVG may be served. The
  // HTML build can change text (including JSON-LD) without authorizing new code.
  const pinned = new Set(readdirSync(baseline, {recursive: true})
    .filter(name => /\.(?:js|svg)$/i.test(name)).map(name => name.replaceAll('\\', '/')));
  for (const [name, data] of files) {
    if (!/\.(?:js|svg)$/i.test(name)) continue;
    const relative = name.slice(5);
    check(pinned.delete(relative) && data.equals(readFileSync(baseline + '/' + relative)), 'unreviewed JS or SVG');
  }
  check(!pinned.size, 'approved JS or SVG missing');
  const approved = new Set(Object.values(reference.hashes).flat());
  for (const page of html) {
    const body = files.get('dist' + page).toString('utf8');
    const hashes = new Set();
    for (const [, attributes, code] of body.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (!code && /\bsrc=/.test(attributes)) continue;
      const hash = scriptHash(code);
      if (attributes.trim() === 'type="application/ld+json"') {
        const data = JSON.parse(code);
        check(data?.['@context'] === 'https://schema.org' && typeof data['@type'] === 'string', 'invalid JSON-LD');
      } else {
        check(approved.has(hash), 'unreviewed inline script on ' + page);
      }
      hashes.add(hash);
    }
    const declared = manifest.hashes[page];
    check(hashes.size > 0 && hashes.size === declared.length && [...hashes].every(h => declared.includes(h)),
      'invalid script policy on ' + page);
  }
}
