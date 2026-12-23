import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {appendFileSync, lstatSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {checkProposal, members, positiveId, previewCatalog, previewUrl, proposalIssue, requireThat, revision} from './policy.mjs'
import {context, gateway, github, previewSmoke, report, required} from './service.mjs'
import {acquire, materialize, scratch} from './source.mjs'

const ctx = context()
const {repository, base, event} = ctx
const operation = process.argv[2]

if (operation === 'proposal') {
  const request = proposalIssue(event, members(required('MAGNUM_REQUESTER_IDS')))
  requireThat(request.requester === ctx.actor && required('GITHUB_RUN_ATTEMPT') === '1', 'Fresh request required')
  const {accepted, pr, sha, clarification} = await gateway('proposal', request, ctx)
  requireThat(accepted === true && (clarification === true || positiveId(pr) && revision(sha)),
    'Proposal was not accepted by the private adapter')
  report({issue: request.issue, requester: request.requester, pr, sha, clarification})
} else {
  const pr = event.pull_request
  const head = revision(pr.head.sha)
  const number = positiveId(pr.number)
  const proposal = {number, base, head, repository}
  checkProposal(pr, proposal, repository)
  const url = previewUrl(head, process.env.PREVIEW_DOMAIN || 'preview.invalid')
  if (operation === 'build' || operation === 'recovery') {
    const diff = acquire(proposal, required('GH_TOKEN'))
    const folder = scratch()
    const source = materialize(head, folder)
    const meta = join(folder, 'meta')
    mkdirSync(join(meta, 'src/data'), {recursive: true})
    const catalog = JSON.parse(readFileSync(join(source, 'src/data/catalog.json'), 'utf8'))
    writeFileSync(join(meta, 'src/data/catalog.json'), JSON.stringify(previewCatalog(catalog)))
    const out = join(required('RUNNER_TEMP'), 'magnum-preview')
    mkdirSync(out)
    // No runner files, Docker socket, Actions env, cache, service accounts or write token in this container.
    const marker = randomUUID()
    console.log('::stop-commands::' + marker)
    try {
      execFileSync('docker', ['run', '--rm', '--security-opt=no-new-privileges', '--pids-limit=1200',
        '--mount', 'type=bind,source=' + source + ',target=/source,readonly',
        '--mount', 'type=bind,source=' + meta + ',target=/meta,readonly',
        '--mount', 'type=bind,source=' + out + ',target=/snapshot',
        '-e', 'CI=true', '-e', 'SITE_MODE=preview', '-e', 'SITE_URL=' + url, '-e', 'RELEASE_SHA=' + head,
        'node:24-bookworm', 'bash', '-euc', (operation === 'recovery' ? [
          'apt-get update -qq',
          'DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends postgresql age openssl git',
          'mkdir /candidate && cd /candidate',
          'cp -a /source/. . && chown -R node:node /candidate',
          'export PATH="$(pg_config --bindir):$PATH"',
          'runuser -u node -- npm ci',
          'runuser -u node -- env PATH="$PATH" INQUIRY_TEST_PG_BIN="$(pg_config --bindir)" INQUIRY_TEST_OPENSSL="$(command -v openssl)" RECOVERY_DRILL=full node --test tests/inquiries-postgres.test.mjs tests/ops-recovery.test.mjs'
        ] : [
          'mkdir /candidate && cd /candidate',
          'cp -a /source/. .',
          'npm ci',
          'npx --no-install playwright install --with-deps chromium',
          'test -x /usr/bin/python3 || (apt-get update -qq && apt-get install -y --no-install-recommends python3)',
          'npm run check',
          'CONSENT_BROWSER=1 npm test',
          'npm run build',
          'tar --format=ustar -cf /snapshot/dist.tar dist server package.json package-lock.json -C /meta src/data/catalog.json',
          'npm run test:browser',
          'npm run test:performance'
        ]).join('\n')], {stdio: 'inherit'})
    } finally {
      console.log('::' + marker + '::')
    }
    if (operation === 'recovery') {
      report({head, base, recovery: 'full'})
    } else {
      const archive = lstatSync(join(out, 'dist.tar'))
      requireThat(archive.isFile() && archive.nlink === 1 && archive.size > 0 && archive.size <= 512 * 1024 ** 2,
        'Expected a regular preview archive under 512 MiB')
      appendFileSync(required('GITHUB_OUTPUT'), 'technical=' + (diff.technical.length > 0) + '\n')
      report({head, base, changed: diff.count, technical: diff.technical.length})
    }
  } else {
    requireThat(operation === 'publish', 'Unknown operation')
    const artifact = positiveId(required('ARTIFACT_ID'))
    const digest = required('ARTIFACT_DIGEST')
    requireThat(/^[a-f0-9]{64}$/.test(digest) && required('PREVIEW_DOMAIN'), 'Preview endpoint or digest missing')
    checkProposal(await github(repository, 'pulls/' + number), proposal, repository)
    const result = await gateway('preview', {pr: number, sha: head, artifact, digest, url}, ctx)
    requireThat(result.url === url && result.sha === head && result.digest === digest, 'Unexpected preview receipt')
    await previewSmoke(url, head)
    checkProposal(await github(repository, 'pulls/' + number), proposal, repository)
    const body = [
      'Previzualizare • ' + url + '/ro/',
      'Verificați modificările și așteptați finalizarea cu succes a [testelor](https://github.com/' +
        repository + '/actions/runs/' + ctx.run + ').',
      required('TECHNICAL') === 'true'
        ? 'Este necesară întâi verificarea dezvoltatorului. Comentariu separat pentru acceptare ↓\n\n    /tehnic ' + head
        : 'Modificare de conținut. La prima lansare sau după o revenire poate fi necesară și verificarea tehnică.',
      'Pentru publicare, aprobatorul MAGNUM adaugă un comentariu nou, exact așa ↓\n\n    /publica ' + head,
      'Pentru corecturi la o propunere Claude, scrieți un comentariu nou începând cu @claude. ' +
      'După fiecare actualizare verificați noul link și folosiți numai comenzile pentru noua versiune.',
      'Puteți retrage propria decizie înainte de lansare printr-un comentariu nou ↓\n\n    /revoca ' + head
    ].join('\n\n')
    await github(repository, 'issues/' + number + '/comments', {body})
    report({url, artifact, digest, head, base})
  }
}
