#!/usr/bin/env node
/**
 * Inspect and clean the screenshots the winctl skill wrote to disk.
 *
 * Screenshots are plain files under WINCTL_SHOTS_DIR (default
 * DSH_HOME/winctl-shots). They never enter the DSH attachment store, so
 * deleting them cannot break a session log.
 *
 * Usage:
 *   node shots.mjs list              list files with size and age
 *   node shots.mjs clean             delete every screenshot
 *   node shots.mjs clean --older 24  delete files older than 24 hours
 */
import { readdirSync, statSync, unlinkSync, mkdirSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const dir = process.env.WINCTL_SHOTS_DIR ?? join(homedir(), '.dsh', 'winctl-shots')
const [verb, ...rest] = process.argv.slice(2)

function files() {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .map((name) => {
      const path = join(dir, name)
      const info = statSync(path)
      return { name, path, bytes: info.size, mtime: info.mtimeMs }
    })
    .filter((item) => item.name.startsWith('shot-'))
    .sort((a, b) => b.mtime - a.mtime)
}

if (verb === 'list' || verb === undefined) {
  const items = files()
  if (items.length === 0) {
    console.log(`no screenshots in ${dir}`)
    process.exit(0)
  }
  const total = items.reduce((sum, item) => sum + item.bytes, 0)
  for (const item of items) {
    const ageH = ((Date.now() - item.mtime) / 3_600_000).toFixed(1)
    console.log(`${(item.bytes / 1024).toFixed(0).padStart(6)} KB  ${ageH.padStart(6)}h ago  ${item.name}`)
  }
  console.log(`\n${items.length} file(s), ${(total / 1024 / 1024).toFixed(2)} MB, in ${dir}`)
  process.exit(0)
}

if (verb === 'clean') {
  const olderIndex = rest.indexOf('--older')
  const olderHours = olderIndex === -1 ? 0 : Number(rest[olderIndex + 1])
  if (Number.isNaN(olderHours) || olderHours < 0) {
    console.error('--older needs a number of hours')
    process.exit(2)
  }
  const cutoff = Date.now() - olderHours * 3_600_000
  const targets = files().filter((item) => item.mtime <= cutoff)
  let deleted = 0
  let freed = 0
  for (const item of targets) {
    try {
      unlinkSync(item.path)
      deleted++
      freed += item.bytes
    } catch (error) {
      console.error(`failed: ${item.path}: ${String(error?.message ?? error)}`)
    }
  }
  console.log(`deleted ${deleted} file(s), freed ${(freed / 1024 / 1024).toFixed(2)} MB`)
  console.log(`remaining: ${files().length} file(s) in ${dir}`)
  process.exit(0)
}

if (verb === 'dir') {
  mkdirSync(dir, { recursive: true })
  console.log(dir)
  process.exit(0)
}

console.error('usage: shots.mjs list | clean [--older HOURS] | dir')
process.exit(2)
