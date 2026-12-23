import { createHash, timingSafeEqual } from 'node:crypto';
import { open, realpath, stat, unlink } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from './storage.mjs';

const columns = [
  'id', 'created', 'tip', 'name', 'email', 'company', 'product', 'productName',
  'application', 'applicationName', 'quantity', 'place', 'period', 'subject', 'message'
];

function cell(value) {
  let text = String(value ?? '');
  // Keep the entire value in one quoted column. Neutralize formula prefixes,
  // including whitespace, direction marks and full-width variants.
  if (/^[\p{C}\s]*[=+\-@]/u.test(text.normalize('NFKC')) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

function line(values) {
  return values.map(cell).join(',') + '\r\n';
}

export async function exportInquiries({ root, env, target }) {
  const { INQUIRY_EXPORT_TOKEN: token, INQUIRY_EXPORT_KEY_SHA256: digest } = env;
  if (!['local', 'production'].includes(env.SITE_MODE) || !token || token.length < 32
      || !/^[a-f0-9]{64}$/i.test(digest || '')
      || !timingSafeEqual(createHash('sha256').update(token).digest(), Buffer.from(digest, 'hex'))) {
    throw new Error('Export denied');
  }
  if (!target || !target.toLowerCase().endsWith('.csv')) throw new Error('A new .csv file is required');
  const folder = await realpath(dirname(target));
  const path = relative(await realpath(root), folder);
  if (['dist', 'public', 'src'].includes(path.toLowerCase().split(sep)[0])) throw new Error('Private export directory required');
  if (env.SITE_MODE === 'production') {
    if (!isAbsolute(env.INQUIRY_EXPORT_DIR || '') || await realpath(env.INQUIRY_EXPORT_DIR) !== folder ||
        (!isAbsolute(path) && !path.startsWith('..' + sep)) ||
        (process.platform !== 'win32' && ((await stat(folder)).mode & 0o077)))
      throw new Error('Private export directory required');
  }
  const destination = join(folder, basename(target));
  const db = await openStore(root, env, true);
  let file;
  try {
    file = await open(destination, 'wx', 0o600);
    await file.writeFile('\uFEFF' + line(columns));
    await db.eachRecord(row => file.writeFile(line(columns.map(field => row[field]))));
    await file.sync();
  } catch (error) {
    if (file) {
      await file.close();
      file = undefined;
      await unlink(destination);
    }
    throw error;
  } finally {
    await file?.close();
    await db.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  try {
    await exportInquiries({ root, env: process.env, target: process.argv[2] });
    console.log('Export finalizat.');
  } catch {
    console.error('Export refuzat sau indisponibil. Verifică accesul, baza de date și fișierul de destinație.');
    process.exitCode = 1;
  }
}
