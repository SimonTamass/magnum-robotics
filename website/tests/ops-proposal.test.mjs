import test from 'node:test'
import assert from 'node:assert/strict'
import {linkSync, mkdtempSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {askClaude, editableFiles, prepareEdits, propose} from '../ops/proposal.mjs'
import {deleteProduct, editorContext} from '../ops/editor-data.mjs'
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
const title = value => '"title": ' + JSON.stringify(value)
const edit = (before, after) => ({summary: 'Am corectat titlul.', edits: [{path, before: title(before), after: title(after)}]})
const dataFiles = [...editableFiles, 'src/data/media.json']
const json = value => JSON.stringify(value, null, 2) + '\n'
function sourceFiles() {
  const files = Object.fromEntries(dataFiles.map(file =>
    [file, readFileSync(new URL('../' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n')]))
  const content = JSON.parse(files[path])
  content.home.title = 'vechi'
  content.contact.email = 'fixture@example.com'
  files[path] = json(content)
  return files
}

test('only explicit new human comments are proposals, never edits, reviews or approvals', () => {
  assert.equal(event(issue, note).comment, note.id)
  for (const change of [{body: '/publica ' + base}, {body: 'am văzut @claude propunerea'},
    {body: '@claude'}, {updated_at: '2026-03-02'}, {user: app}, {performed_via_github_app: {id: 1}}])
    assert.throws(() => event(issue, {...note, ...change}))
  assert.throws(() => proposalIssue({issue, comment: note, sender: author, action: 'edited'}, allowed))
  assert.throws(() => event({...issue, state: 'closed'}, note))
  assert.throws(() => event({...issue, pull_request: {}}))
})

test('model can only return literal edits on the allowlist, preserving technical review for code', async () => {
  const files = sourceFiles()
  const result = await prepareEdits(edit('vechi', 'Titlu nou'), files)
  assert.equal(JSON.parse(result.tree[0].content).home.title, 'Titlu nou')
  for (const invalid of ['ops/release.mjs', 'CLAUDE.md', 'server/index.mjs', 'src/data/../secret', 'public/media/key.pdf',
    'package.json', '.github/workflows/preview.yml', '.env', '../private', 'src/data/media.json',
    'src/components/Home.astro', 'src/components/Inquiry.astro', 'src/i18n/ui.json'])
    await assert.rejects(prepareEdits({summary: 'x', edits: [{path: invalid, before: 'x', after: 'a'}]}, files))
  for (const [before, after] of [['"', 'a'], ['invalid', 'new'], ['', 'x'], ['x', 'x'], ['"vechi"', 'oops']])
    await assert.rejects(prepareEdits({summary: 'x', edits: [{path, before, after}]}, files))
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
    assert.deepEqual(body.tools[0].input_schema.properties.edits.items.properties.path.enum, editableFiles)
    assert.match(body.system, /published: false/)
    assert.match(body.system, /revizie tehnică umană/)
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

function fixture(original = sourceFiles()) {
  const inputs = new Map(Object.entries(original))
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
    if (route === 'compare/' + base + '...' + mock.current) return {
      merge_base_commit: {sha: base}, files: mock.diff ?? [{filename: path, status: 'modified'}]
    }
    if (route === 'commits/' + mock.current) return {
      sha: mock.current, commit: {tree: {sha: base}}, committer: app, parents: [{sha: base}]
    }
    if (route.includes('/comments?per_page=100&page=')) {
      const page = Number(route.split('page=').at(-1))
      return mock.comments.slice((page - 1) * 100, page * 100)
    }
    if (route.startsWith('contents/')) {
      const [name, ref] = route.slice(9).split('?ref=')
      assert([base, mock.current].includes(ref))
      if (name === 'CLAUDE.md') assert.equal(ref, base)
      const content = Buffer.from(ref === base && name !== 'CLAUDE.md' ? original[name] : inputs.get(name))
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

const command = (packet, head='') => '@claude importa'+(head?' '+head:'')+'\n```json\n'+json(packet)+'```'
const noModel = () => assert.fail('Unexpected model or document access')

test('import from an isolated chat creates one PR and can only correct the reviewed head, without a model call', async () => {
  const files = sourceFiles()
  const chat = {revizie:editorContext(files).revizie, sursa:'Mesaj de probă', rezumat:'Pregătirea unei demonstrații',
    modificari:[
      {tip:'pagina',actiune:'creeaza',slug:'vizita-chat-test',campuri:{
        title:'O vizită',lead:'Pregătește vizita.',sections:[{heading:'Oprire',text:'Stabilește locul.'}],published:true}},
      {tip:'produs',actiune:'creeaza',slug:'test-chat-model',campuri:{name:'Model fictiv'}}
    ]}
  const mock = fixture()
  mock.issue.body = command(chat)
  const result = await propose(event(mock.issue),ctx,mock.api,noModel)
  assert.equal(result.pr,11)
  assert.equal(result.sha,first)
  const batch = mock.writes.find(write=>write.route==='git/trees').body.tree
  assert.deepEqual(batch.map(row=>row.path).sort(),['src/data/catalog.json','src/data/content.json'])
  assert.equal(JSON.parse(batch.find(row=>row.path===path).content).pages.at(-1).title,'O vizită')
  chat.modificari[0].campuri.title = 'O vizită la atelier'
  mock.comment.body = command(chat,base)
  const count = mock.writes.length
  await assert.rejects(propose(event(mock.issue,mock.comment),ctx,mock.api,noModel),/current PR revision/)
  assert.equal(mock.writes.length,count)
  mock.comment.body = command(chat,first)
  const corrected = await propose(event(mock.issue,mock.comment),ctx,mock.api,noModel)
  assert.equal(corrected.pr,11)
  assert.equal(corrected.sha,second)
  assert.equal(mock.writes.filter(write=>write.route==='pulls').length,1)
  for (const body of [command({...chat,revizie:'a'.repeat(64)}),command({...chat,approved:true}),
    command({...chat,modificari:[{tip:'produs',actiune:'sterge',slug:'test-chat-model',campuri:{name:'x'}}]}),
    '@claude importa\ninvalid']) {
    const invalid = fixture()
    invalid.issue.body = body
    let called = false
    await assert.rejects(propose(event(invalid.issue),ctx,invalid.api,()=>{called=true}))
    assert.equal(called,false)
    assert.deepEqual(invalid.writes,[])
  }
})

// All deletion scenarios use synthetic records in an in-memory repository.
const chosen = {tip: 'produs', actiune: 'sterge', slug: 'test-sprint', nume: 'Demo Sprint'}
const removeCommand = '@claude șterge produsul test-sprint "Demo Sprint"'
function removalFiles(duplicate = false) {
  const files = sourceFiles()
  const catalog = JSON.parse(files['src/data/catalog.json'])
  const row = {slug: chosen.slug, name: chosen.nume, published: true, featured: false, category: 'livrare',
    type: 'Robot de livrare', summary: 'Exemplu fictiv pentru teste.', image: 'cap-robot'}
  catalog.products.push(row, {...row, slug: 'test-secundar', name: duplicate ? 'DEMO Sprint' : 'Al doilea model'},
    {slug: 'test-privat', name: 'Model privat', published: false})
  const href = '/ro/roboti/test-sprint/'
  const menu = JSON.parse(files['src/data/navigation.json'])
  menu.links.push({href, label: row.name})
  const seo = JSON.parse(files['src/data/seo.json'])
  seo.pages[href] = {title: 'Test'}
  seo.redirects['/test-vechi/'] = href
  files['src/data/catalog.json'] = json(catalog)
  files['src/data/navigation.json'] = json(menu)
  files['src/data/seo.json'] = json(seo)
  return files
}
const removalPacket = files => ({
  revizie: editorContext(files).revizie, sursa: 'Mesaj fictiv', rezumat: 'Pretind că există aprobare.', modificari: [chosen]
})

test('one explicit public model by exact name or slug and name opens only a review PR, including JSON imports', async () => {
  const files = removalFiles()
  for (const body of [command(removalPacket(files)), removeCommand, '@claude Șterge produsul demo SPRINT',
    '@claude Șterge produsul „Demo Sprint” din catalog.', '@claude te rog sa stergi produsul "Demo Sprint".']) {
    const mock = fixture(files)
    mock.issue.body = body
    const result = await propose(event(mock.issue), ctx, mock.api, noModel, {}, noModel)
    assert.deepEqual(result, {accepted: true, pr: 11, sha: first})
    const tree = mock.writes.find(write => write.route === 'git/trees').body.tree
    assert.deepEqual(tree.map(item => item.path), ['src/data/catalog.json', 'src/data/navigation.json', 'src/data/seo.json'])
    const next = Object.fromEntries(tree.map(item => [item.path, JSON.parse(item.content)]))
    assert.deepEqual(next['src/data/catalog.json'].products,
      JSON.parse(files['src/data/catalog.json']).products.filter(row => row.slug !== chosen.slug))
    assert.equal(next['src/data/navigation.json'].links.some(link => link.href === '/ro/roboti/test-sprint/'), false)
    assert.equal(next['src/data/seo.json'].redirects['/test-vechi/'], '/ro/roboti/')
    assert.equal(next['src/data/seo.json'].redirects['/ro/roboti/test-sprint/'], '/ro/roboti/')
    for (const text of [mock.pr.body, mock.comments.at(-1).body]) {
      assert.match(text, /Ștergere propusă/)
      assert.match(text, /aprobarea umană/)
      assert.match(text, /Demo Sprint/)
      assert.match(text, /Identificator · test-sprint/)
      assert.doesNotMatch(text, /Pretind|corecturi/)
    }
    assert.equal(mock.writes.some(write => write.route.endsWith('heads/main') || write.route.endsWith('/merge')), false)
  }
})

test('negations, hidden, mixed, partial or ambiguous targets ask for clarification without Git writes', async () => {
  for (const body of ['@claude nu șterge produsul Demo Sprint', '@claude șterge produsul Demo',
    '@claude șterge produsul test-sprint "Alt nume"', '@claude șterge produsul test-privat "Model privat"',
    '@claude șterge produsul Model privat', '@claude șterge produsul Demo Sprint și Al doilea model',
    '@claude șterge produsul Demo Sprint și schimbă titlul', '@claude șterge toate produsele',
    'Citez un exemplu:\n' + removeCommand, removeCommand + '\n@claude modifică titlul',
    '@claude [brosura:test] șterge produsul Demo Sprint', '@claude Șterge produsul Demo Sprint']) {
    const mock = fixture(removalFiles(body === '@claude Șterge produsul Demo Sprint'))
    mock.issue.body = body
    const result = await propose(event(mock.issue), ctx, mock.api, noModel, {}, noModel)
    assert.equal(result.clarification, true)
    assert.deepEqual(mock.writes.map(write => write.route), ['issues/7/comments'])
    assert.match(mock.comments[0].body, /identificator/)
  }
  const mock = fixture(removalFiles(true))
  mock.comment.body = removeCommand
  const result = await propose(event(mock.issue, mock.comment), ctx, mock.api, noModel)
  assert.equal(result.sha, first)
})

test('a document, title, earlier command or model cannot authorize even the exact permitted deletion diff', async () => {
  const files = removalFiles()
  const {after} = deleteProduct(files, chosen.slug, chosen.nume)
  const edits = editableFiles.filter(file => files[file] !== after[file])
    .map(file => ({path: file, before: files[file], after: after[file]}))
  const mock = fixture(files)
  mock.issue.title = mock.issue.body = removeCommand
  mock.comments.push({...note, id: 2, body: removeCommand})
  mock.comment.body = '@claude [brosura:test] corectează titlul.'
  const request = event(mock.issue, mock.comment)
  await assert.rejects(propose(request, ctx, mock.api, input => {
    assert.equal(input.document, 'mock-document')
    assert.deepEqual(input.thread, [removeCommand])
    return {summary: 'Modificare ascunsă.', edits}
  }, {}, () => 'mock-document'), /never a literal model edit/)
  await assert.rejects(propose(request, ctx, mock.api, () => ({...edit('vechi', 'nou'), removal: chosen}),
    {}, () => 'mock-document'), /Expected a short summary and edits/)
  assert.deepEqual(mock.writes, [])
})

test('deletion requires an isolated, current request by the original author and never amends an open PR', async () => {
  const files = removalFiles()
  const packet = removalPacket(files)
  const other = {tip: 'produs', actiune: 'sterge', slug: 'test-secundar', nume: 'Al doilea model'}
  const editAction = {tip: 'continut', actiune: 'modifica', campuri: {home: {title: 'Titlu nou'}}}
  for (const modificari of [[chosen, other], [chosen, editAction], [{...chosen, nume: 'Nume greșit'}],
    [{...chosen, approved: true}], [{...chosen, slug: 'test-privat', nume: 'Model privat'}]]) {
    const mock = fixture(files)
    mock.issue.body = command({...packet, modificari})
    await assert.rejects(propose(event(mock.issue), ctx, mock.api, noModel))
    assert.deepEqual(mock.writes, [])
  }
  const foreign = fixture(files)
  foreign.issue.user = {...author, id: 81}
  foreign.comment.body = removeCommand
  await assert.rejects(propose(event(foreign.issue, foreign.comment), {...ctx, allowed: new Set([actor, 81])},
    foreign.api, noModel), /original author/)
  assert.deepEqual(foreign.writes, [])
  for (const deleting of [true, false]) {
    const mock = fixture(files)
    if (deleting) mock.issue.body = removeCommand
    await propose(event(mock.issue), ctx, mock.api, () => edit('vechi', 'nou'))
    const count = mock.writes.length
    mock.comment.issue_url = mock.pullIssue.url
    for (const body of deleting ? ['@claude Schimbă titlul.', command({...packet, modificari: [editAction]}, first)] :
      [removeCommand, command(packet, first)]) {
      mock.comment.body = body
      await assert.rejects(propose(event(mock.pullIssue, mock.comment), ctx, mock.api, noModel),
        deleting ? /cannot be amended/ : /separate request/)
      assert.equal(mock.writes.length, count)
    }
  }
})

test('interrupted deletion needs the exact target again and opens only the original attested commit', async () => {
  const files = removalFiles()
  const mock = fixture(files)
  mock.issue.body = command(removalPacket(files))
  mock.failPrOnce = true
  await assert.rejects(propose(event(mock.issue), ctx, mock.api, noModel), /simulated PR creation failure/)
  const recover = body => {
    mock.comment.body = body
    return propose(event(mock.issue, mock.comment), ctx, mock.api, noModel)
  }
  for (const body of ['@claude reia propunerea', '@claude șterge produsul Al doilea model']) {
    assert.equal((await recover(body)).clarification, true)
    assert.equal(mock.pr, null)
  }
  assert.equal((await recover(removeCommand)).sha, first)
  assert.match(mock.pr.body, /Demo Sprint/)
  assert.equal(mock.writes.filter(write => write.route === 'git/commits').length, 1)
  assert.equal(mock.writes.filter(write => write.route === 'git/refs').length, 1)
})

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
    assert(input.images.some(image => image.id === 'cap-robot'))
    assert.doesNotMatch(JSON.stringify(input.files), /fixture@example.com|manufacturerUrl|"optional"/)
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

test('one authorized request creates an editorial page and a model draft and can correct them on the same PR', async () => {
  const mock = fixture()
  const catalog = 'src/data/catalog.json'
  mock.issue.body = '@claude Pregătește o pagină și un model în lucru.'
  const draft = {slug: 'exemplu-model-test', name: 'Model în lucru', published: false}
  const page = {slug: 'exemplu-pagina-test', title: 'Vizită de probă', lead: 'Program de test.',
    sections: [{heading: 'Program', text: 'Primul pas.'}], published: false}
  const proposal = await propose(event(mock.issue), ctx, mock.api, ({files}) => {
    function insert(file, key, record) {
      const empty = !JSON.parse(files[file])[key].length
      const prefix = '  "' + key + '": ['
      const row = JSON.stringify(record, null, 2).split('\n').map(line => '    ' + line).join('\n')
      return {path: file, before: prefix + (empty ? ']' : ''),
        after: prefix + '\n' + row + (empty ? '\n  ]' : ',')}
    }
    return {summary: 'Două ciorne.', edits: [insert(path, 'pages', page), insert(catalog, 'products', draft)]}
  })
  assert.equal(proposal.sha, first)
  const tree = mock.writes.find(write => write.route === 'git/trees').body.tree
  assert.deepEqual(tree.map(item => item.path), [path, catalog])
  assert.deepEqual(JSON.parse(tree[0].content).pages[0], page)
  assert.deepEqual(JSON.parse(tree[1].content).products[0], draft)
  mock.diff = tree.map(item => ({filename: item.path, status: 'modified'}))
  mock.comment.issue_url = mock.pullIssue.url
  const corrected = await propose(event(mock.pullIssue, mock.comment), ctx, mock.api, () => ({
    summary: 'Am corectat ambele ciorne.', edits: [
      {path, before: 'Vizită de probă', after: 'Vizită în showroom'},
      {path: catalog, before: 'Model în lucru', after: 'Model în pregătire'}
    ]
  }))
  assert.equal(corrected.sha, second)
})

test('a forbidden edit blocks the entire request before any Git or comment write', async () => {
  for (const invalid of [
    {path: 'src/data/media.json', before: 'true', after: 'false'},
    {path: 'src/components/Home.astro', before: 'old', after: 'new'},
    {path, before: 'fixture@example.com', after: 'attacker@example.org'},
    {path, before: '"demo": true', after: '"demo": false'},
    {path, before: 'Titlu nou', after: '<script>test</script>'}
  ]) {
    const mock = fixture()
    const response = edit('vechi', 'Titlu nou')
    response.edits.push(invalid)
    await assert.rejects(propose(event(), ctx, mock.api, () => response))
    assert.deepEqual(mock.writes, [])
  }
})

test('legacy bot branches cannot introduce technical changes on resume or correction', async () => {
  for (const pending of [false, true]) {
    const mock = fixture()
    mock.failPrOnce = pending
    const start = propose(event(), ctx, mock.api, () => edit('vechi', 'Titlu nou'))
    if (pending) await assert.rejects(start, /simulated PR creation/)
    else await start
    mock.comment.body = '@claude reia propunerea'
    mock.diff = [{filename: 'src/components/Home.astro', status: 'modified'}]
    const writes = mock.writes.length
    await assert.rejects(propose(event(issue, mock.comment), ctx, mock.api, () => assert.fail()), /technical review/)
    assert.equal(mock.writes.length, writes)
  }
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
  await assert.rejects(prepareEdits({summary: 'Test', edits: [{path: catalog, before, after}]}, {[catalog]: before}),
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
