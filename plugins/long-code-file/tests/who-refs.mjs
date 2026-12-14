/**
 * Show the events in one session that reference an attachment id.
 * Usage: node tests/who-refs.mjs <id> --verbose
 */
import { readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { decompressFrames } from '../lib/zstd-frames.mjs'

const [target, flag] = process.argv.slice(2)
if (!target || !/^[0-9a-f]{64}$/.test(target)) {
  console.error('usage: node tests/who-refs.mjs <64-hex attachment id> [--verbose]')
  process.exit(2)
}

const home = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const root = join(home, 'sessions')

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) walk(path, out)
    else out.push(path)
  }
  return out
}

for (const file of walk(root)) {
  if (!file.endsWith('.zstd')) continue
  let text
  try { text = decompressFrames(readFileSync(file)) } catch { continue }
  if (!text.includes(target)) continue
  const dir = file.slice(0, file.lastIndexOf('\\'))
  console.log(`\n${dir}`)
  for (const line of text.split('\n').filter((row) => row.includes(target))) {
    let event
    try { event = JSON.parse(line) } catch { continue }
    const type = event.type ?? '?'
    // Locate where the id sits so the report names the owning field.
    const where = []
    if (JSON.stringify(event.data?.source ?? '').includes(target)) where.push('source')
    if (JSON.stringify(event.data?.content ?? '').includes(target)) where.push('content')
    if (JSON.stringify(event.data ?? '').includes(target) && where.length === 0) where.push('data')
    console.log(`  ${type}  [${where.join(',') || 'elsewhere'}]  seq=${event.seq ?? '?'}`)
    if (flag === '--verbose') {
      const idx = line.indexOf(target)
      console.log(`    …${line.slice(Math.max(0, idx - 160), idx + 80)}…`)
    }
  }
}
