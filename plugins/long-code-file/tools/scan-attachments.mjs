/**
 * Report unused attachment objects. Read-only: prints what a purge would free.
 * Usage: node tools/scan-attachments.mjs [--json]
 */
import { homedir } from 'node:os'
import { join } from 'node:path'
import { orphanAttachments, referencedAttachmentIds } from '../lib/attachment-scan.mjs'

const home = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const sessionsRoot = join(home, 'sessions')
const attachmentsRoot = join(home, 'attachments', 'v1')

const { ids, unreadable } = referencedAttachmentIds(sessionsRoot)
const orphans = orphanAttachments(attachmentsRoot, ids)
const bytes = orphans.reduce((sum, item) => sum + item.bytes, 0)

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ referenced: ids.size, unreadable: unreadable.length, orphans, bytes }, null, 2))
} else {
  console.log(`referenced attachment ids: ${ids.size}`)
  if (unreadable.length > 0) console.log(`unreadable session logs:    ${unreadable.length}`)
  console.log(`unused objects:             ${orphans.length}`)
  console.log(`reclaimable:                ${(bytes / 1024 / 1024).toFixed(2)} MB`)
  for (const item of orphans.sort((a, b) => b.bytes - a.bytes).slice(0, 20)) {
    console.log(`  ${(item.bytes / 1024 / 1024).toFixed(2)} MB  ${item.bucket}/${item.id.slice(0, 12)}…`)
  }
}
