/**
 * Show how one attachment id actually appears inside a session log, so the
 * reference-shape rule can be derived from real data instead of guessed.
 * Usage: node tests/probe-ref.mjs <64-hex-id>
 */
import { readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { decompressFrames } from '../lib/zstd-frames.mjs'

const target = process.argv[2]
if (!target || !/^[0-9a-f]{64}$/.test(target)) {
  console.error('usage: node tests/probe-ref.mjs <64-hex attachment id>')
  process.exit(2)
}

const home = process.env.DSH_HOME ?? join(homedir(), '.dsh')

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) walk(path, out)
    else out.push(path)
  }
  return out
}

const shapes = new Map()
for (const file of walk(join(home, 'sessions'))) {
  if (!file.endsWith('.zstd')) continue
  let text
  try { text = decompressFrames(readFileSync(file)) } catch { continue }
  if (!text.includes(target)) continue
  for (const line of text.split('\n')) {
    if (!line.includes(target)) continue
    let event
    try { event = JSON.parse(line) } catch { continue }
    if (event.type !== 'user/message' && event.type !== 'assistant/message') continue
    // Walk the event and record the key path that holds the id, with or without
    // the `sha256:` prefix the attachment reference carries.
    const visit = (value, path) => {
      if (value === null || typeof value !== 'object') return
      if (Array.isArray(value)) return value.forEach((item, index) => visit(item, `${path}[${index}]`))
      for (const [key, child] of Object.entries(value)) {
        if (typeof child === 'string' && (child === target || child === `sha256:${target}`)) {
          const shape = `${event.type}: ${path}.${key}`
          shapes.set(shape, (shapes.get(shape) ?? 0) + 1)
          continue
        }
        visit(child, `${path}.${key}`)
      }
    }
    visit(event, '$')
  }
}

if (shapes.size === 0) {
  console.log('no user/assistant message references this id')
} else {
  for (const [shape, count] of [...shapes].sort((a, b) => b[1] - a[1])) {
    console.log(`${String(count).padStart(3)}×  ${shape}`)
  }
}
