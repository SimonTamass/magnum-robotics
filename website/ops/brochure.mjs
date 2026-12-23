import {accessSync, closeSync, constants, fstatSync, lstatSync, openSync, readSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {dirname, isAbsolute, join, relative, resolve, sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {positiveId, requireThat} from './policy.mjs'

const project = fileURLToPath(new URL('../', import.meta.url))
const limit = 8 * 1024 * 1024

export function checkEntry(stat, directory = false) {
  if (directory) requireThat(!stat.isSymbolicLink() && stat.isDirectory(), 'Unsafe brochure directory')
  else requireThat(stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1 &&
    stat.size >= 16 && stat.size <= limit, 'Invalid brochure file')
}

function writable(path) {
  try {
    accessSync(path, constants.W_OK)
    return true
  } catch (error) {
    if (['EACCES', 'EROFS', 'EPERM'].includes(error.code)) return false
    throw error
  }
}

// Only the current authenticated message can opt into sending a document to the model.
// A file upload, model reply, signed URL or previous message cannot select it.
export function brochure(body, actor, config, canWrite = writable) {
  const tokens = body.match(/\[brosura\b/gi) || []
  if (!tokens.length) return
  const match = /(?:^|\s)\[brosura:([a-z0-9]+(?:-[a-z0-9]+)*)\](?=\s|$)/.exec(body)
  requireThat(tokens.length === 1 && match && match[1].length <= 64, 'Invalid brochure identifier')
  const id = match[1]
  const {BROCHURE_DIRECTORY: directory, BROCHURE_APPROVALS_JSON: permissions} = config
  requireThat(directory && isAbsolute(directory) && permissions, 'Private brochures disabled')
  const approvals = JSON.parse(permissions)
  const entry = Object.hasOwn(approvals, id) && approvals[id]
  requireThat(entry && /^[a-f0-9]{64}$/.test(entry.sha256) && Date.parse(entry.expires) > Date.now() &&
    Array.isArray(entry.requesters) && entry.requesters.includes(positiveId(actor)), 'Unapproved brochure')
  const folder = resolve(directory)
  const location = relative(project, folder)
  requireThat((location.startsWith('..' + sep) || isAbsolute(location)) && dirname(folder) !== folder,
    'Private directory must be outside the repository')
  for (let path = folder; ; path = dirname(path)) {
    checkEntry(lstatSync(path), true)
    if (path === dirname(path)) break
  }
  const file = join(folder, id + '.pdf')
  const before = lstatSync(file)
  checkEntry(before)
  requireThat(!canWrite(folder) && !canWrite(file), 'A read-only mount is required')
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0))
  try {
    const stat = fstatSync(fd)
    requireThat(stat.dev === before.dev && stat.ino === before.ino && stat.size === before.size &&
      stat.isFile() && stat.nlink === 1, 'Brochure changed')
    const bytes = Buffer.alloc(stat.size)
    let offset = 0
    while (offset < stat.size) {
      const n = readSync(fd, bytes, offset, stat.size - offset, offset)
      requireThat(n > 0, 'Truncated brochure')
      offset += n
    }
    requireThat(createHash('sha256').update(bytes).digest('hex') === entry.sha256, 'Unapproved document digest')
    const text = bytes.toString('latin1')
    requireThat(/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(text) && /%%EOF\s*$/.test(text) &&
      !/\/(?:JavaScript|JS|Launch|OpenAction|AA|EmbeddedFile|RichMedia|Encrypt)\b/i.test(text),
    'Unsupported PDF. Manual review required')
    return bytes.toString('base64')
  } finally { closeSync(fd) }
}
