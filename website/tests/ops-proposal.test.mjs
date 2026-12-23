import test from 'node:test'
import assert from 'node:assert/strict'
import {linkSync, mkdtempSync, rmSync, symlinkSync, truncateSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {askClaude, editableFiles, prepareEdits, propose} from '../ops/proposal.mjs'
import {classify, proposalIssue} from '../ops/policy.mjs'
import {dispatch, githubClient} from '../ops/gateway.mjs'
import {brochure, checkEntry} from '../ops/brochure.mjs'

const actor = 8
const bot = 18
const repository = 'example/magnum-website-dev'
const base = '1'.repeat(40)
const first = '2'.repeat(40)
const second = '3'.repeat(40)
const author = {type: 'User', login: 'requester', id: actor}
const app = {type: 'Bot', login: 'proposals[bot]', id: bot}
const issue = {number: 7, user: author, state: 'open', body: '### Site\n\n@claude Corectează titlul.',
  title: 'Modificare', url: 'https://api.github.com/repos/' + repository + '/issues/7'}
const note = {id: 42, user: author, body: '@claude Folosește titlul din mesajul anterior.',
  issue_url: issue.url, created_at: '2026-03-01T10:00:00Z', updated_at: '2026-03-01T10:00:00Z'}
const allowed = new Set([actor])
const ctx = {repository, actor, base, run: 55, bot, allowed}
const event = (thread = issue, comment) => proposalIssue({issue: thread, comment, sender: author}, allowed)
const path = 'src/data/content.json'
const edit = (before, after) => ({summary: 'Am corectat titlul.', edits: [{path, before, after}]})

test('only explicit new human comments are proposals, never edits, reviews or approvals', () => {
  assert.equal(event(issue, note).comment, note.id)
  for (const change of [{body: '/publica ' + base}, {body: 'am văzut @claude propunerea'},
    {body: '@claude'}, {updated_at: '2026-03-02'}, {user: app}, {performed_via_github_app: {id: 1}}])
    assert.throws(() => event(issue, {...note, ...change}))
  assert.throws(() => proposalIssue({issue, comment: note, sender: author, action: 'edited'}, allowed))
  assert.throws(() => event({...issue, state: 'closed'}, note))
  assert.throws(() => event({...issue, pull_request: {}}))
})

test('model can only return literal edits on the allowlist, preserving technical review for code', () => {
  const files = Object.fromEntries(editableFiles.map(name => [name, '{"title":"x","old":"y"}']))
  const result = prepareEdits(edit('"x"', '"y"'), files)
  assert.equal(result.tree[0].content, '{"title":"y","old":"y"}')
  for (const invalid of ['ops/release.mjs', 'CLAUDE.md', 'server/index.mjs', 'src/data/../secret', 'public/media/key.pdf',
    'package.json', '.github/workflows/preview.yml', '.env', '../private'])
    assert.throws(() => prepareEdits({summary: 'x', edits: [{path: invalid, before: 'x', after: 'a'}]}, files))
  for (const [before, after] of [['"', ''], ['invalid', 'new'], ['', 'x'], ['x', 'x'], ['"x"', 'oops']])
    assert.throws(() => prepareEdits(edit(before, after), files))
  for (const file of editableFiles) {
    const diff = classify(':100644 100644 aaaaaa bbbbbb M\0' + file + '\0')
    assert.equal(Boolean(diff.technical.length), !file.startsWith('src/data/'))
  }
})

test('Claude client requires authenticated, complete, single structured output', async () => {
  const prompt = {rules: 'CLAUDE.md', files: {[path]: '{}'}, request: 'Schimbă numele.', thread: []}
  const choice = {type: 'tool_use', name: 'proposal', input: {summary: 'Care nume?', edits: []}}
  let answer = {stop_reason: 'tool_use', content: [choice]}
  const client = async (target, options) => {
    assert.equal(target, 'https://api.anthropic.com/v1/messages')
    assert.equal(options.headers['x-api-key'], 'fixture')
    assert.equal(options.redirect, 'error')
    const body = JSON.parse(options.body)
    assert.equal(body.tools.length, 1)
    assert.equal(body.tool_choice.name, 'proposal')
    assert.match(body.system, /CLAUDE\.md/)
    assert.doesNotMatch(options.body, /fixture/)
    return Response.json(answer)
  }
  const ask = () => askClaude(prompt, {model: 'claude-test', key: 'fixture'}, client)
  assert.deepEqual(await ask(), choice.input)
  answer = {stop_reason: 'max_tokens', content: [choice]}
  await assert.rejects(ask())
  answer = {stop_reason: 'tool_use', content: [choice, choice]}
  await assert.rejects(ask())
})

function fixture() {
  const inputs = new Map(editableFiles.map(name => [name, '{"title":"vechi"}']))
  inputs.set('CLAUDE.md', 'Nu publica.')
  const mock = {comments: [], writes: [], issue: {...issue}, comment: {...note}, current: base, pr: null}
  const repo = {full_name: repository}
  mock.api = async (route, method = 'GET', body) => {
    if (method !== 'GET') mock.writes.push({route, method, body})
    if (route === 'issues/7') return {...mock.issue}
    if (route === 'issues/11') return {...mock.pullIssue}
    if (route === 'issues/comments/' + mock.comment.id) return {...mock.comment}
    if (route.startsWith('pulls?')) return mock.pr ? [mock.pr] : []
    if (route === 'pulls/11') return mock.pr
    if (route === 'compare/' + base + '...' + mock.current) return {merge_base_commit: {sha: base}}
    if (route === 'commits/' + mock.current) return {
      sha: mock.current, commit: {tree: {sha: base}}, committer: app, parents: [{sha: base}]
    }
    if (route.includes('/comments?per_page=100&page=')) {
      const page = Number(route.split('page=').at(-1))
      return mock.comments.slice((page - 1) * 100, page * 100)
    }
    if (route.startsWith('contents/')) {
      const [name, ref] = route.slice(9).split('?ref=')
      assert.equal(ref, name === 'CLAUDE.md' ? base : mock.current)
      const content = Buffer.from(inputs.get(name))
      return {type: 'file', encoding: 'base64', path: name, content: content.toString('base64'), size: content.length}
    }
    if (route === 'git/ref/heads/main') return {object: {sha: base}}
    if (route === 'git/matching-refs/heads/claude/issue-7') {
      return mock.branch ? [{ref: 'refs/heads/claude/issue-7', object: {type: 'commit', sha: mock.current}}] : []
    }
    if (route === 'git/ref/heads/claude/issue-7') {
      assert.equal(mock.branch, true)
      return {ref: 'refs/heads/claude/issue-7', object: {type: 'commit', sha: mock.current}}
    }
    if (route === 'git/trees') {
      assert.equal(body.base_tree, base)
      for (const file of body.tree) inputs.set(file.path, file.content)
      return {sha: base}
    }
    if (route === 'git/commits') {
      assert.deepEqual(body.parents, [mock.current])
      return {sha: mock.current === base ? first : second}
    }
    if (route === 'git/refs') {
      assert.equal(body.ref, 'refs/heads/claude/issue-7')
      assert.ok(!mock.branch, 'must not recreate an existing branch')
      mock.branch = true
      mock.current = body.sha
      return {}
    }
    if (route === 'pulls') {
      assert.equal(body.head, 'claude/issue-7')
      assert.equal(body.base, 'main')
      if (mock.failPrOnce) {
        mock.failPrOnce = false
        throw new Error('simulated PR creation failure')
      }
      mock.pullIssue = {state: 'open', number: 11, user: app, title: body.title, body: body.body,
        url: issue.url.slice(0, -1) + '11', pull_request: {}}
      mock.pr = {...mock.pullIssue, head: {repo, ref: body.head, sha: mock.current}, base: {repo, ref: 'main', sha: base}}
      return mock.pr
    }
    if (route === 'git/refs/heads/claude/issue-7') {
      assert.equal(method, 'PATCH')
      assert.equal(body.force, false)
      mock.current = mock.pr.head.sha = body.sha
      return {}
    }
    if (route === 'issues/7/comments' || route === 'issues/11/comments') {
      mock.comments.push({user: app, body: body.body, id: mock.comments.length + 1,
        created_at: note.created_at, updated_at: note.created_at})
      return {}
    }
    throw new Error('Unexpected API request ' + route)
  }
  return mock
}

test('authorized issue → clarification → reply → PR → correction on the same PR and a new SHA', async t => {
  const mock = fixture()
  const temp = mkdtempSync(join(tmpdir(), 'proposal-test-'))
  t.after(() => rmSync(temp, {recursive: true, force: true}))
  const token = join(temp, 'installation')
  writeFileSync(token, 'DUMMY-APP', {mode: 0o600})
  const http = async (target, options) => {
    const url = new URL(target)
    assert.equal(url.origin, 'https://api.github.com')
    assert.ok(url.pathname.startsWith('/repos/' + repository + '/'))
    assert.equal(options.headers.authorization, 'Bearer DUMMY-APP')
    assert.equal(options.redirect, 'error')
    const route = url.pathname.slice(('/repos/' + repository + '/').length) + url.search
    const result = await mock.api(route, options.method, options.body && JSON.parse(options.body))
    return Response.json(result)
  }
  const api = githubClient(repository, token, http)
  const send = async (request, generate) => dispatch('proposal', request,
    {...ctx, event: request.comment ? 'issue_comment' : 'issues'}, {
      config: {MAGNUM_REQUESTER_IDS: String(actor), PROPOSAL_BOT_ID: String(bot)}, api,
      generate: prompt => askClaude(prompt, {model: 'claude-test', key: 'DUMMY-MODEL'}, async (url, options) => {
        assert.equal(url, 'https://api.anthropic.com/v1/messages')
        assert.doesNotMatch(options.body, /DUMMY-APP|DUMMY-MODEL/)
        const body = JSON.parse(options.body)
        const response = await generate({...JSON.parse(body.messages[0].content), rules: body.system.split('\n').at(-1)})
        return Response.json({stop_reason: 'tool_use', content: [{type: 'tool_use', name: 'proposal', input: response}]})
      })
    })
  const question = await send(event(), async () => ({summary: 'Care este titlul?', edits: []}))
  assert.equal(question.clarification, true)
  assert.equal(mock.pr, null)
  const draft = await send(event(issue, mock.comment), async input => {
    assert.match(input.thread[0], /Care este titlul/)
    assert.equal(input.rules, 'Nu publica.')
    assert.deepEqual(Object.keys(input.files), editableFiles)
    return edit('vechi', 'nou')
  })
  assert.deepEqual(draft, {accepted: true, pr: 11, sha: first})
  mock.comment.issue_url = mock.pullIssue.url
  mock.comment.body = '@claude Folosește un titlu mai scurt.'
  const corrected = await send(event(mock.pullIssue, mock.comment), async input => {
    assert.match(input.request, /titlu mai scurt/)
    return edit('nou', 'scurt')
  })
  assert.deepEqual(corrected, {accepted: true, pr: 11, sha: second})
  assert.equal(mock.writes.filter(w => w.route === 'pulls').length, 1)
  assert.equal(mock.writes.filter(w => w.route.endsWith('heads/main')).length, 0)
})

test('PR creation failure can resume the same bot-attested commit from a new issue comment', async () => {
  const mock = fixture()
  mock.failPrOnce = true
  await assert.rejects(propose(event(), ctx, mock.api, () => edit('vechi', 'nou')), /simulated PR creation/)
  assert.equal(mock.pr, null)
  assert.equal(mock.current, first)
  assert.equal(mock.branch, true)
  assert.equal((await propose(event(issue, mock.comment), ctx, mock.api, () => assert.fail())).clarification, true)
  mock.comment.body = '@claude reia propunerea'
  const resume = () => propose(event(issue, mock.comment), {...ctx, run: 56}, mock.api, () => assert.fail())
  assert.deepEqual(await resume(), {accepted: true, pr: 11, sha: first})
  assert.match(mock.pr.body, /Am corectat titlul/)
  assert.deepEqual(await resume(), {accepted: true, pr: 11, sha: first})
  assert.equal(mock.writes.filter(w => w.route === 'git/refs').length, 1)
  assert.equal(mock.writes.filter(w => w.route === 'git/commits').length, 1)
  assert.equal(mock.writes.filter(w => w.route === 'pulls').length, 2)
  assert.equal(mock.writes.some(w => w.method === 'PATCH'), false)
})

test('recovery rejects an otherwise valid commit if the matching issue record is untrusted', async () => {
  for (const change of [{user: author}, {user: {...app, id: 144}}, {updated_at: 'later'}]) {
    const mock = fixture()
    mock.failPrOnce = true
    await assert.rejects(propose(event(), ctx, mock.api, () => edit('vechi', 'nou')), /simulated PR creation/)
    Object.assign(mock.comments[0], change)
    mock.comment.body = '@claude reia propunerea'
    const writes = mock.writes.length
    await assert.rejects(propose(event(issue, mock.comment), ctx, mock.api, () => assert.fail()),
      /no matching bot record/)
    assert.equal(mock.writes.length, writes)
    assert.equal(mock.pr, null)
  }
})

test('recovery rejects a changed branch before PR creation', async () => {
  const mock = fixture()
  mock.failPrOnce = true
  await assert.rejects(propose(event(), ctx, mock.api, () => edit('vechi', 'nou')), /simulated PR creation/)
  mock.comment.body = '@claude reia propunerea'
  const writes = mock.writes.length
  const api = async (route, ...args) => {
    if (route === 'git/ref/heads/claude/issue-7') {
      return {ref: 'refs/heads/claude/issue-7', object: {type: 'commit', sha: second}}
    }
    return mock.api(route, ...args)
  }
  await assert.rejects(propose(event(issue, mock.comment), ctx, api, () => assert.fail()),
    /branch changed before opening/)
  assert.equal(mock.writes.length, writes)
  assert.equal(mock.pr, null)
})

test('conversation uses the last ten authorized messages across pages, never later or edited comments', async () => {
  const mock = fixture()
  mock.comments = Array.from({length: 103}, (_, i) => ({...note, id: i + 1, body: '@claude Pasul ' + (i + 1)}))
  mock.comments.push({...note, id: 104, user: {...author, id: 144}}, {...note, id: 105, updated_at: 'later'},
    {...note, id: 107, body: '@claude Următoarea cerere'})
  mock.comment.id = 106
  await propose(event(issue, mock.comment), ctx, mock.api, input => {
    assert.deepEqual(input.thread, Array.from({length: 10}, (_, i) => '@claude Pasul ' + (94 + i)))
    return {summary: 'Ce produs?', edits: []}
  })
})

test('no commits on edited messages, foreign branches, cross-thread comments or attachments', async () => {
  const mock = fixture()
  const change = () => edit('vechi', 'nou')
  await assert.rejects(propose(event(), ctx, mock.api, () => {
    mock.issue.body += ' După ce am trimis'
    return change()
  }), /Edited request/)
  mock.issue = {...issue, body: '@claude Vezi https://github.com/user-attachments/files/123/file.pdf'}
  assert.equal((await propose(event(mock.issue), ctx, mock.api, () => assert.fail())).clarification, true)
  mock.issue = issue
  mock.comment.issue_url = 'different'
  await assert.rejects(propose(event(issue, note), ctx, mock.api, change), /thread/)
  assert.equal(mock.current, base)
  await propose(event(), ctx, mock.api, change)
  mock.pr.user = author
  mock.comment.issue_url = mock.pullIssue.url
  await assert.rejects(propose(event(mock.pullIssue, mock.comment), ctx, mock.api, change), /another author/)
  await assert.rejects(propose(event(), {...ctx, actor: 99}, mock.api, change), /Changed/)
})

function brochureFixture(t) {
  const temp = mkdtempSync(join(tmpdir(), 'brochures-'))
  t.after(() => rmSync(temp, {recursive: true, force: true}))
  const folder = mkdtempSync(join(temp, 'docs-'))
  const file = join(folder, 'robot-01.pdf')
  const body = '@claude [brosura:robot-01] Extrage capacitatea.'
  const stream = 'BT /F1 14 Tf 50 400 Td (Capacitate 25 kg) Tj ET\n'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 500] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream'
  ]
  let pdf = '%PDF-1.4\n'
  let xref = 'xref\n0 6\n0000000000 65535 f \n'
  for (const [i, obj] of objects.entries()) {
    xref += String(pdf.length).padStart(10, '0') + ' 00000 n \n'
    pdf += (i + 1) + ' 0 obj\n' + obj + '\nendobj\n'
  }
  pdf += xref + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + pdf.length + '\n%%EOF\n'
  writeFileSync(file, pdf)
  const config = (bytes = pdf, change = {}) => ({BROCHURE_DIRECTORY: folder,
    BROCHURE_APPROVALS_JSON: JSON.stringify({'robot-01': {
      sha256: createHash('sha256').update(bytes).digest('hex'), expires: '2099-01-01T00:00:00Z', requesters: [actor], ...change
    }})})
  return {temp, file, folder, pdf, body, config}
}

test('approved private PDF → Messages document → reviewed text proposal without a public attachment', async t => {
  const {pdf, body, config} = brochureFixture(t)
  const mock = fixture()
  mock.issue.body = body
  const generate = prompt => askClaude(prompt, {model: 'claude-test', key: 'dummy'}, async (_url, options) => {
    const [document, text] = JSON.parse(options.body).messages[0].content
    assert.equal(document.type, 'document')
    assert.equal(document.source.media_type, 'application/pdf')
    assert.equal(Buffer.from(document.source.data, 'base64').toString('utf8'), pdf)
    assert.equal(text.type, 'text')
    assert.doesNotMatch(text.text, /BROCHURE|brochures-/)
    return Response.json({stop_reason: 'tool_use', content: [
      {type: 'tool_use', name: 'proposal', input: edit('vechi', 'Capacitate 25 kg')}
    ]})
  })
  // The host fixture is writable for cleanup. Only the mount permission probe is simulated.
  const read = (message, actor, settings) => brochure(message, actor, settings, () => false)
  const response = await propose(event(mock.issue), ctx, mock.api, generate, config(), read)
  assert.equal(response.sha, first)
  assert.match(JSON.stringify(mock.writes), /Capacitate 25 kg/)
  assert.doesNotMatch(JSON.stringify(mock.writes), /%PDF|application\/pdf|JVBER|brochures-/)
  const catalog = 'src/data/catalog.json'
  const before = '{"products":[{"slug":"x"}]}'
  const after = '{"products":[{"slug":"x","pdf":{"src":"/media/x.pdf","reviewed":true}}]}'
  assert.throws(() => prepareEdits({summary: 'Test', edits: [{path: catalog, before, after}]}, {[catalog]: before}),
    /separate human review/)
})

test('PDF is disabled by default, bound to approver digest and actor, never fetched by URL', async t => {
  const {config, body, file, pdf, folder, temp} = brochureFixture(t)
  const read = (text = body, settings = config(), id = actor) => brochure(text, id, settings, () => false)
  assert.equal(read('@claude https://example.invalid/robot.pdf'), undefined)
  assert.throws(() => read(body, {}), /disabled/)
  assert.throws(() => brochure(body, actor, config()), /read-only/)
  assert.throws(() => read(body, config(), 35), /Unapproved/)
  assert.throws(() => read(body, config(pdf, {expires: '2020-01-01'})), /Unapproved/)
  assert.throws(() => read(body, config('other')), /digest/)
  for (const id of ['../robot', 'x.pdf', '/', 'https://site.invalid/a', 'a'.repeat(65), 'x] [brosura:robot-01'])
    assert.throws(() => read('@claude [brosura:' + id + '] Verifică.'))
  const alias = join(temp, 'linked')
  assert.throws(() => checkEntry({isDirectory: () => true, isSymbolicLink: () => true}, true), /directory/)
  assert.throws(() => checkEntry({isFile: () => true, isSymbolicLink: () => false, nlink: 2, size: 20}), /file/)
  const canCreate = make => {
    try { make(); return true } catch (error) {
      if (process.platform !== 'win32' || error.code !== 'EPERM') throw error
      t.diagnostic('Windows blocked ' + error.syscall + ' creation. Rejection checked using file metadata.')
      return false
    }
  }
  if (canCreate(() => symlinkSync(folder, alias, 'junction')))
    assert.throws(() => read(body, {...config(), BROCHURE_DIRECTORY: alias}), /directory/)
  if (canCreate(() => linkSync(file, join(temp, 'copy.pdf')))) {
    assert.throws(() => read(), /Invalid brochure file/)
    rmSync(join(temp, 'copy.pdf'))
  }
  for (const invalid of ['%PDF-1.7\n/JavaScript\n%%EOF', '<html>not a PDF</html>', '%PDF-1.4\nno trailer']) {
    writeFileSync(file, invalid)
    assert.throws(() => read(body, config(invalid)), /Unsupported PDF/)
  }
  writeFileSync(file, pdf)
  truncateSync(file, 8 * 1024 * 1024 + 1)
  assert.throws(() => read(), /Invalid brochure file/)
  const mock = fixture()
  mock.issue.body = body
  const rejected = await propose(event(mock.issue), ctx, mock.api, () => assert.fail('No model call on rejection'))
  assert.equal(rejected.clarification, true)
  assert.equal(mock.current, base)
})
