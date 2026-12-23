import {mkdirSync, mkdtempSync, rmSync} from 'node:fs'
import {join, sep} from 'node:path'
import {tmpdir} from 'node:os'
import {git, inspect, positiveId, requireThat, revision} from './policy.mjs'

export function scratch() {
  const path = mkdtempSync(join(tmpdir(), 'magnum-'))
  process.once('exit', () => rmSync(path, {recursive: true, force: true}))
  return path
}

// No persisted token or credential in command arguments, Git config or process output.
export function credentials(token) {
  requireThat(token, 'Missing installation token')
  const header = Buffer.from('x-access-token:' + token).toString('base64')
  return {
    ...process.env, GIT_TERMINAL_PROMPT: '0',
    GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
    GIT_CONFIG_VALUE_0: 'AUTHORIZATION: basic ' + header
  }
}

export function remote(repo) {
  requireThat(/^[a-zA-Z0-9-]+\/magnum-website-(?:dev|prod)$/.test(repo), 'Invalid GitHub repository')
  return 'https://github.com/' + repo + '.git'
}

export function transfer(command, repo, refs, token) {
  requireThat(command === 'push' || command === 'fetch', 'Unsupported operation')
  git([command, ...(command === 'push' ? ['--atomic'] : ['--no-tags']), remote(repo), ...refs],
    {env: credentials(token)})
  if (command === 'fetch') return revision(git(['rev-parse', 'FETCH_HEAD']).trim())
}

export function acquire({number, base, head, repository}, token) {
  const fetched = transfer('fetch', repository, ['refs/pull/' + positiveId(number) + '/head'], token)
  requireThat(fetched === revision(head), 'PR changed during fetch')
  git(['merge-base', '--is-ancestor', revision(base), head])
  const diff = inspect(base, head)
  requireThat(diff.count > 0, 'Empty diff')
  return diff
}

export function materialize(sha, folder, cwd) {
  const dir = join(folder, 'source')
  mkdirSync(dir)
  const env = {...process.env, GIT_INDEX_FILE: join(folder, 'snapshot-index')}
  git(['read-tree', revision(sha)], {cwd, env})
  git(['checkout-index', '--all', '--prefix=' + dir + sep], {cwd, env})
  return dir
}

export function snapshot(sha, parent, metadata, cwd) {
  const tree = git(['rev-parse', revision(sha) + '^{tree}'], {cwd}).trim()
  // Only approved files reach prod. No intermediate commits from proposal branches.
  return revision(git(['-c', 'user.name=MAGNUM Release', '-c', 'user.email=release@users.noreply.github.com',
    'commit-tree', tree, '-p', revision(parent), '-m', JSON.stringify(metadata)], {cwd}).trim())
}
