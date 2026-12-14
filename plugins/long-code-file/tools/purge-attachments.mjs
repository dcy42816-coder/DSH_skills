/**
 * Reclaim attachment objects no session references any more.
 *
 * Usage:
 *   node tools/purge-attachments.mjs            dry run, prints the plan
 *   node tools/purge-attachments.mjs --apply    delete the unreferenced objects
 *
 * Only `objects/`, `file-objects/`, and `files/` are considered, and only for
 * names shaped exactly like a sha256 attachment id. Everything else is left
 * alone. A dry run is the default on purpose: this deletes real bytes.
 */
import { homedir } from 'node:os'
import { join } from 'node:path'
import { unlinkSync } from 'node:fs'
import { orphanAttachments, referencedAttachmentIds } from '../lib/attachment-scan.mjs'

const home = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const sessionsRoot = join(home, 'sessions')
const attachmentsRoot = join(home, 'attachments', 'v1')
const apply = process.argv.includes('--apply')

const { ids, unreadable, logs } = referencedAttachmentIds(sessionsRoot)

// A log this tool cannot read might reference anything: refuse to delete then.
if (unreadable.length > 0) {
  console.error(`refusing to purge: ${unreadable.length} session log(s) could not be read`)
  for (const file of unreadable.slice(0, 5)) console.error(`  ${file}`)
  process.exit(1)
}

const orphans = orphanAttachments(attachmentsRoot, ids)
const bytes = orphans.reduce((sum, item) => sum + item.bytes, 0)

console.log(`session logs read:  ${logs}`)
console.log(`referenced ids:     ${ids.size}`)
console.log(`unused objects:     ${orphans.length}`)
console.log(`reclaimable:        ${(bytes / 1024 / 1024).toFixed(2)} MB`)

if (!apply) {
  console.log('\ndry run — pass --apply to delete these')
  process.exit(0)
}

let deleted = 0
let freed = 0
const failed = []
for (const item of orphans) {
  try {
    unlinkSync(item.path)
    deleted++
    freed += item.bytes
  } catch (error) {
    failed.push({ path: item.path, reason: String(error?.message ?? error) })
  }
}

console.log(`\ndeleted:            ${deleted}`)
console.log(`freed:              ${(freed / 1024 / 1024).toFixed(2)} MB`)
if (failed.length > 0) {
  console.log(`failed:             ${failed.length}`)
  for (const item of failed.slice(0, 5)) console.log(`  ${item.reason}`)
  process.exit(1)
}
