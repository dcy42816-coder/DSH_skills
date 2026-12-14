#!/usr/bin/env node
/**
 * Drop image content blocks from a session log and delete the attachments that
 * nothing references any more.
 *
 * Why this exists: DSH keeps attachments content-addressed under
 * DSH_HOME/attachments/v1 and every session log keeps pointing at them by
 * sha256. Delete an object that a log still references and every later turn of
 * that session dies with ATTACHMENT_NOT_FOUND, because the request builder
 * tries to re-read the image. Cleaning images therefore has to edit the log
 * first, then remove the bytes.
 *
 * A session log is a concatenation of zstd frames, so one plain decompress only
 * yields the first frame. Everything here decodes frame by frame.
 *
 * Usage:
 *   node prune-images.mjs --session <id|path>            dry run, prints the plan
 *   node prune-images.mjs --session <id|path> --apply    rewrite the log
 *   node prune-images.mjs --session <id|path> --apply --all
 *        drop every image block instead of only the ones whose object is gone
 *   node prune-images.mjs --session <id|path> --apply --gc
 *        also delete attachment objects no session log references any more
 *
 * The rewrite keeps the header record byte-for-byte, keeps every other record's
 * order, and replaces a user message left with no content by a text note.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, unlinkSync, renameSync, copyFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, basename, dirname } from 'node:path'
import { zstdDecompressSync, zstdCompressSync, constants } from 'node:zlib'

const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
const HOME = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const SESSIONS = join(HOME, 'sessions')
const ATT = join(HOME, 'attachments', 'v1')

const argv = process.argv.slice(2)
const apply = argv.includes('--apply')
const dropAll = argv.includes('--all')
const gc = argv.includes('--gc')
const sessionArg = argv[argv.indexOf('--session') + 1]

if (!sessionArg || sessionArg.startsWith('--')) {
  console.error('usage: prune-images.mjs --session <id|path> [--apply] [--all] [--gc]')
  process.exit(2)
}

/** Every session log on disk: sessions/<project>/<session>/session.v4.jsonl.zstd. */
function allLogs() {
  const found = []
  const walk = (dir, depth) => {
    if (depth > 3) return
    let entries
    try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full, depth + 1)
      } else if (entry.name === 'session.v4.jsonl.zstd') {
        found.push(full)
      }
    }
  }
  walk(SESSIONS, 0)
  return found
}

function locateSession(arg) {
  const asPath = arg.endsWith('.zstd') ? arg : join(arg, 'session.v4.jsonl.zstd')
  if (existsSync(asPath)) return asPath
  if (existsSync(arg) && statSync(arg).isFile()) return arg
  return allLogs().find((file) => basename(dirname(file)).includes(arg))
}

const logPath = locateSession(sessionArg)
if (logPath === undefined) {
  console.error(`session not found: ${sessionArg}`)
  process.exit(1)
}

/** Decode every zstd frame, then the JSONL lines they contain. */
function readLog(path) {
  const buf = readFileSync(path)
  const offsets = []
  let cursor = 0
  for (;;) {
    const index = buf.indexOf(MAGIC, cursor)
    if (index === -1) break
    offsets.push(index)
    cursor = index + 4
  }
  if (offsets.length === 0) throw new Error('no zstd frames found')
  const parts = []
  for (let k = 0; k < offsets.length; k++) {
    const start = offsets[k]
    const end = k + 1 < offsets.length ? offsets[k + 1] : buf.length
    parts.push(zstdDecompressSync(buf.subarray(start, end)))
  }
  const text = Buffer.concat(parts).toString('utf8')
  const lines = text.split('\n').filter(Boolean)
  return { header: lines[0], records: lines.slice(1), frames: offsets.length }
}

function objectPath(id) {
  return join(ATT, 'objects', id.slice(0, 2), id)
}

function collectImageBlocks(record) {
  const found = []
  const walk = (node, trail) => {
    if (node === null || typeof node !== 'object') return
    if (Array.isArray(node)) {
      node.forEach((value, index) => walk(value, `${trail}[${index}]`))
      return
    }
    if (node.type === 'image' && typeof node.attachment?.attachmentId === 'string') {
      found.push({ trail, id: node.attachment.attachmentId.replace('sha256:', '') })
    }
    for (const [key, value] of Object.entries(node)) walk(value, `${trail}.${key}`)
  }
  walk(record, '')
  return found
}

const { header, records, frames } = readLog(logPath)
const kept = []
const plan = []
let strippedBlocks = 0
let rewrittenRecords = 0

for (const line of records) {
  let record
  try { record = JSON.parse(line) } catch { kept.push(line); continue }
  if (record.type !== 'message' && record.type !== undefined && !Array.isArray(record.content) && record.content === undefined) {
    // not a message-shaped record; still scan for image blocks below
  }
  const blocks = collectImageBlocks(record)
  const targets = blocks.filter((block) => dropAll || !existsSync(objectPath(block.id)))
  if (targets.length === 0) {
    kept.push(line)
    continue
  }
  for (const block of targets) plan.push({ id: block.id, trail: block.trail, type: record.type })
  strippedBlocks += targets.length
  rewrittenRecords++

  const removeFrom = (node) => {
    if (node === null || typeof node !== 'object') return node
    if (Array.isArray(node)) {
      const next = node
        .filter((child) => !(child?.type === 'image' && targets.some((t) => t.id === child?.attachment?.attachmentId?.replace('sha256:', ''))))
        .map(removeFrom)
      return next
    }
    const out = {}
    for (const [key, value] of Object.entries(node)) out[key] = removeFrom(value)
    return out
  }
  const next = removeFrom(record)

  // A message left with no content would break the next request: leave a note.
  const patch = (node) => {
    if (node === null || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(patch); return }
    if (Array.isArray(node.content) && node.content.length === 0) {
      node.content = [{ type: 'text', text: '[图片已清理]' }]
    }
    for (const value of Object.values(node)) patch(value)
  }
  patch(next)
  kept.push(JSON.stringify(next))
}

console.log(`log:            ${logPath}`)
console.log(`frames:         ${frames}`)
console.log(`records:        ${records.length}`)
console.log(`image blocks:   kept ${records.length - rewrittenRecords} record(s) untouched, ${strippedBlocks} block(s) targeted`)
for (const item of plan) console.log(`  ${item.id.slice(0, 16)}…  ${item.type}  ${item.trail}`)

if (!apply) {
  console.log('\ndry run — pass --apply to rewrite the log')
  process.exit(0)
}

const zstd = (buffer) => zstdCompressSync(buffer, { params: { [constants.ZSTD_c_checksumFlag]: 1 } })
const framesOut = [zstd(Buffer.from(`${header}\n`))]
// Keep many small frames rather than one giant one: a crash mid-append then only
// tears the last frame instead of invalidating the whole history.
const CHUNK = 100
for (let start = 0; start < kept.length; start += CHUNK) {
  const slice = kept.slice(start, start + CHUNK)
  framesOut.push(zstd(Buffer.from(`${slice.join('\n')}\n`)))
}
const staged = `${logPath}.prune.tmp`
writeFileSync(staged, Buffer.concat(framesOut))

// Verify before replacing: the staged file must decode to the header plus every kept record.
const verify = readLog(staged)
if (verify.header !== header || verify.records.length !== kept.length) {
  console.error(`verification failed: header match=${verify.header === header}, records ${verify.records.length} != ${kept.length}`)
  process.exit(1)
}

copyFileSync(logPath, `${logPath}.bak-imageprune-${new Date().toISOString().replace(/[:.]/g, '-')}`)
renameSync(staged, logPath)
console.log(`\nrewritten:      ${logPath} (backup kept beside it)`)

if (gc) {
  const referenced = new Set()
  for (const file of allLogs()) {
    let text
    try { text = readLog(file).records.join('\n') } catch { continue }
    for (const match of text.matchAll(/sha256:([a-f0-9]{64})/g)) referenced.add(match[1])
  }
  let deleted = 0
  let freed = 0
  for (const bucket of readdirSync(ATT)) {
    const bucketPath = join(ATT, bucket)
    if (!statSync(bucketPath).isDirectory()) continue
    for (const name of readdirSync(bucketPath)) {
      if (!/^[a-f0-9]{64}$/.test(name)) continue
      if (referenced.has(name)) continue
      const file = join(bucketPath, name)
      const size = statSync(file).size
      try {
        unlinkSync(file)
        deleted++
        freed += size
      } catch (error) {
        console.error(`failed: ${file}: ${String(error?.message ?? error)}`)
      }
    }
  }
  console.log(`gc:             ${deleted} object(s) removed, ${(freed / 1024 / 1024).toFixed(2)} MB`)
  console.log(`referenced:     ${referenced.size} id(s) still in use`)
}
