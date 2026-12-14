/**
 * Offline test for the attachment scanner and the multi-frame log reader.
 * Builds a temp store with referenced and orphaned objects and checks the plan.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { orphanAttachments, referencedAttachmentIds } from '../lib/attachment-scan.mjs'
import { decompressFrames } from '../lib/zstd-frames.mjs'

const root = mkdtempSync(join(tmpdir(), 'lcf-scan-'))
try {
  const sessions = join(root, 'sessions', 'ws', 'sess-1')
  const store = join(root, 'attachments', 'v1')
  mkdirSync(sessions, { recursive: true })
  mkdirSync(join(store, 'objects', 'aa'), { recursive: true })
  mkdirSync(join(store, 'files', 'bb'), { recursive: true })

  const kept = 'aa'.padEnd(64, '0')
  const dropped = 'bb'.padEnd(64, '1')

  // A session log written as several frames, like the real append-only file.
  const log = [
    JSON.stringify({ type: 'session', id: 'sess-1' }),
    JSON.stringify({ type: 'user/message', data: { attachment: { attachmentId: kept } } }),
  ].map(line => zstdCompressSync(Buffer.from(line + '\n', 'utf8')))
  writeFileSync(join(sessions, 'session.v4.jsonl.zstd'), Buffer.concat(log))

  writeFileSync(join(store, 'objects', 'aa', kept), 'kept')
  writeFileSync(join(store, 'files', 'bb', dropped), 'dropped')

  const text = decompressFrames(Buffer.concat(log))
  assert.match(text, /attachmentId/, 'every frame must be decoded')

  const { ids, unreadable, logs } = referencedAttachmentIds(join(root, 'sessions'))
  assert.equal(logs, 1)
  assert.equal(unreadable.length, 0)
  assert.ok(ids.has(kept), 'the referenced id must be collected')
  assert.ok(!ids.has(dropped))

  const orphans = orphanAttachments(store, ids)
  assert.equal(orphans.length, 1, 'exactly one object is unreferenced')
  assert.equal(orphans[0].id, dropped)
  assert.equal(orphans[0].bytes, 7)

  // A trailing partial frame must not break the read.
  const partial = Buffer.concat([Buffer.concat(log), zstdCompressSync(Buffer.from('{"type":"x"}\n')).subarray(0, 6)])
  assert.match(decompressFrames(partial), /attachmentId/)

  console.log('SCAN OK')
} finally {
  rmSync(root, { recursive: true, force: true })
}
