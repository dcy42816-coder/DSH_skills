/**
 * Scan every session log for the attachment ids it still references.
 *
 * The store is content-addressed and append-only, so an attachment is safe to
 * drop exactly when no session log mentions its id.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { decompressFrames } from './zstd-frames.mjs'

const ID = /[0-9a-f]{64}/g

/** Every file below a directory, recursively. */
function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) walk(path, out)
    else out.push(path)
  }
  return out
}

/**
 * Collect attachment ids referenced by every session log.
 * @param sessionsRoot - absolute DSH sessions directory.
 * @returns the referenced ids and the logs that were unreadable.
 */
export function referencedAttachmentIds(sessionsRoot) {
  const ids = new Set()
  const unreadable = []
  let logs = 0
  for (const file of walk(sessionsRoot)) {
    if (!file.endsWith('.zstd')) continue
    logs++
    let text
    try {
      text = decompressFrames(readFileSync(file))
    } catch {
      unreadable.push(file)
      continue
    }
    for (const match of text.matchAll(ID)) ids.add(match[0])
  }
  return { ids, unreadable, logs }
}

/**
 * List stored attachment objects with the ids that nothing references any more.
 * @param attachmentsRoot - absolute `attachments/v1` directory.
 * @param referenced - ids still referenced by a session log.
 * @returns the orphans, each with its path and byte size.
 */
export function orphanAttachments(attachmentsRoot, referenced) {
  const orphans = []
  for (const bucket of ['objects', 'file-objects', 'files']) {
    const dir = join(attachmentsRoot, bucket)
    let entries
    try {
      entries = walk(dir)
    } catch {
      continue
    }
    for (const file of entries) {
      const id = file.split(/[\\/]/).pop()
      if (id === undefined || !/^[0-9a-f]{64}$/.test(id)) continue
      if (referenced.has(id)) continue
      let bytes = 0
      try {
        bytes = statSync(file).size
      } catch {
        continue
      }
      orphans.push({ path: file, bucket, id, bytes })
    }
  }
  return orphans
}
