// Shared by Actions and the independently installed guard. Keep this module
// self-contained. No repository code is loaded from a candidate archive.
const jsonLimit = 48 * 1024 - 8; // Base64url, "meta " and LF must fit in 64 KiB.
const login = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}(?:\[bot\])?$/.test(value);
const controls = /[\p{Cc}\p{Cs}\p{Bidi_Control}\u2028\u2029]/u;
const pathAllowed = value => typeof value === 'string' && value.length <= 512 &&
  !controls.test(value) && !value.includes('\\') && !/^[a-zA-Z]:/.test(value) &&
  value.split('/').every(part => part && part !== '.' && part !== '..');
const validAccount = user => typeof user?.id === 'string' && /^[1-9]\d{0,19}$/.test(user.id) && login(user.login);
const size = value => Buffer.byteLength(JSON.stringify(value));

function check(valid) {
  if (!valid) throw Error('Invalid release metadata');
}

function account(user) {
  check(validAccount(user));
  return {id: user.id, login: user.login};
}

// Project onto a fixed allowlist. Local identity, SHA, run, attempt and backup
// information belong to the server and cannot be supplied by a Git commit.
export function validateReleaseInfo(raw) {
  check(raw && typeof raw === 'object' && !Array.isArray(raw));
  const {repo, summary, files, total, github, authors, triggeredBy, truncated} = raw;
  check(typeof repo === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}\/[a-zA-Z0-9_.-]{1,100}$/.test(repo) && pathAllowed(repo));
  check(typeof summary === 'string' && summary.length > 0 && summary.length <= 320 &&
    summary === summary.trim() && !controls.test(summary));
  check(Array.isArray(files) && files.length <= 300 && files.every(pathAllowed) && new Set(files).size === files.length);
  check(Number.isSafeInteger(total) && total >= files.length && (total === files.length || truncated === true));
  check(truncated === undefined || typeof truncated === 'boolean');
  check(triggeredBy === undefined || login(triggeredBy));
  check(Array.isArray(authors) && authors.length <= 30 && new Set(authors.map(a => a?.id)).size === authors.length);
  const info = {repo, summary, files: [...files], total, github: github === null ? null : account(github),
    authors: authors.map(account)};
  if (triggeredBy) info.triggeredBy = triggeredBy;
  if (truncated) info.truncated = true;
  check(size(info) <= jsonLimit);
  return info;
}

function subject(commits) {
  // GitHub normally ends a comparison with the merge commit. Prefer the
  // actual subject over its generated "Merge pull request..." wrapper.
  for (const row of commits.toReversed()) {
    const message = row?.commit?.message;
    if (typeof message !== 'string') continue;
    const first = message.split(/[\r\n\u2028\u2029]/, 1)[0].replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}]/gu, ' ').trim();
    if (!first || /^Merge pull request #\d+ from /i.test(first)) continue;
    return first.length <= 320 ? first : first.slice(0, 319).replace(/[\uD800-\uDBFF]$/, '').trimEnd() + '…';
  }
  return 'Actualizarea versiunii publicate';
}

// Reuse the comparison that proved the current revision is an ancestor.
// No extra API scope, checkout, or network request is needed for attribution.
export function buildReleaseInfo(comparison, env = process.env) {
  const github = account({id: env.GITHUB_ACTOR_ID, login: env.GITHUB_ACTOR});
  const commits = comparison?.commits ?? [];
  const files = comparison?.files ?? [];
  const info = {
    repo: env.GITHUB_REPOSITORY,
    summary: comparison === null ? 'Republicarea aceleiași versiuni' : subject(commits),
    files: [], total: files.length, github, authors: []
  };
  const trigger = env.GITHUB_TRIGGERING_ACTOR;
  if (trigger && trigger !== github.login) info.triggeredBy = trigger;
  // Compare can return a partial file list at 300 and a partial commit list.
  // Only top-level GitHub accounts are usable. Names, trailers and email
  // addresses embedded in the commit do not establish an account identity.
  if (comparison !== null && (!comparison?.files || files.length >= 300 ||
      commits.length < comparison.total_commits)) info.truncated = true;
  const seen = new Set();
  for (const {author} of commits) {
    if (!author || (typeof author.id === 'number' && !Number.isSafeInteger(author.id))) continue;
    const entry = {id: String(author.id), login: author.login};
    if (!validAccount(entry) || seen.has(entry.id)) continue;
    if (info.authors.length === 30) { info.truncated = true; break; }
    seen.add(entry.id);
    info.authors.push(entry);
  }
  let remaining = jsonLimit - size({...info, truncated: true});
  const paths = new Set();
  for (const {filename} of files) {
    if (!pathAllowed(filename) || paths.has(filename)) continue;
    const cost = size(filename) + 1;
    if (cost > remaining || paths.size === 300) break;
    remaining -= cost;
    paths.add(filename);
  }
  info.files = [...paths];
  if (info.files.length !== info.total) info.truncated = true;
  return validateReleaseInfo(info);
}

export function releaseInfoLine(info) {
  return 'meta ' + Buffer.from(JSON.stringify(validateReleaseInfo(info))).toString('base64url') + '\n';
}
