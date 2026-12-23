// Read Git objects only. Never materialize or execute the applicant's tree.
import {execFileSync} from 'node:child_process';
import {requireThat, revision} from './policy.mjs';

const content = 'website/src/data/content.json';
const catalog = 'website/src/data/catalog.json';
const files = new Set([content, catalog]);
const limit = 256 * 1024;
const allowed = [
  [/^content\/home\/title$/, 100],
  [/^content\/home\/(directions|domains|featured)$/, 120],
  [/^content\/(home\/lead|applications|services|about\/lead|contact\/lead)$/, 500],
  [/^content\/about\/body$/, 1200],
  [/^content\/about\/photoAlt$/, 250],
  [/^content\/serviceQuestions\/[a-z0-9-]+\/\d+$/, 180],
  [/^catalog\/categories\/\d+\/description$/, 500],
  [/^catalog\/(products|applications|services)\/\d+\/summary$/, 500],
  [/^catalog\/applications\/\d+\/problem$/, 500],
  [/^catalog\/products\/\d+\/description$/, 1200]
];

function checkText(path, before, after) {
  const max = allowed.find(([pattern]) => pattern.test(path))?.[1];
  requireThat(max && typeof before === 'string' && typeof after === 'string',
    'Protected field or type change. Separate technical review required.');
  const lines = after.split('\n');
  requireThat(after.length <= max && after.length >= Math.max(3, Math.ceil(before.length / 3)) &&
    after.normalize('NFC') === after && lines.length <= (path === 'content/home/title' ? 3 : 1) &&
    lines.every(line => line.trim() === line && /\p{Script=Latin}/u.test(line) &&
      /^[\p{Script=Latin}0-9 ,.?!%+()…–—’'"„“”«»-]+$/u.test(line)) &&
    !/[\p{Script=Latin}0-9]\.[\p{Script=Latin}0-9]|\p{Script=Latin}\(/u.test(after),
    'Expected a bounded plain-text replacement without links, markup or code.');
}

function compare(before, after, path, changes) {
  if (Object.is(before, after)) return;
  if (before && typeof before === 'object') {
    // Recurse only into the trusted shape, preserving record positions and key order.
    const keys = Object.keys(before);
    requireThat(after && typeof after === 'object' && Array.isArray(before) === Array.isArray(after) &&
      JSON.stringify(keys) === JSON.stringify(Object.keys(after)),
      'Adding, deleting, reordering or replacing records is outside client scope.');
    if (path.startsWith('content/serviceQuestions/')) {
      requireThat(new Set(after).size === after.length &&
        after.every((value, i) => value === before[i] || !before.includes(value)),
        'Keep service questions distinct and in their original positions.');
    }
    for (const key of keys) compare(before[key], after[key], path + '/' + key, changes);
    return;
  }
  checkText(path, before, after);
  changes.push(path);
  requireThat(changes.length <= 8, 'At most eight text fields may change in a proposal.');
}

export function reviewClientDiff(raw, readBlob) {
  const records = raw.split('\0');
  requireThat(records.pop() === '' && [2, 4].includes(records.length),
    'Only one or two existing JSON files may change.');
  const changes = [];
  const seen = new Set();
  for (let i = 0; i < records.length; i += 2) {
    const header = /^:100644 100644 ([a-f0-9]{40}) ([a-f0-9]{40}) M$/.exec(records[i]);
    const file = records[i + 1];
    requireThat(header && files.has(file) && !seen.has(file),
      'Protected path or file operation. Separate technical review required.');
    seen.add(file);
    const before = JSON.parse(readBlob(header[1]));
    const source = readBlob(header[2]);
    const after = JSON.parse(source);
    const count = changes.length;
    compare(before, after, file === content ? 'content' : 'catalog', changes);
    requireThat(changes.length > count && source === JSON.stringify(after, null, 2) + '\n',
      'Use the existing two-space JSON format with one trailing newline and unique keys.');
  }
  return changes;
}

export function reviewClientProposal(base, head) {
  revision(base);
  revision(head);
  const git = (...args) => new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(
    execFileSync('git', ['--no-replace-objects', ...args], {maxBuffer: limit, stdio: ['ignore', 'pipe', 'pipe']})
  );
  git('merge-base', '--is-ancestor', base, head);
  const raw = git('diff-tree', '--no-commit-id', '-r', '-z', '--raw', '--no-renames',
    '--no-ext-diff', '--no-textconv', '--abbrev=40', base, head, '--');
  return reviewClientDiff(raw, id => {
    requireThat(Number(git('cat-file', '-s', id)) <= limit, 'File exceeds the client size limit.');
    return git('cat-file', 'blob', id);
  });
}

if (import.meta.main) {
  try {
    const fields = reviewClientProposal(process.argv[2], process.argv[3]);
    console.log('Content proposal within scope. Independent human review is still required.', fields);
  } catch (error) {
    // Do not echo arbitrary JSON, Git messages or proposal text into the runner logs.
    console.error('Client check failed. Review the change from an up-to-date trusted base.');
    if (error.constructor === Error && !error.code && !error.cmd) console.error(error.message);
    process.exitCode = 1;
  }
}
