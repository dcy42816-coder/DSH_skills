/**
 * Print one real user/message event that carries a file attachment block, so
 * the reference shape can be read from real data rather than guessed.
 * Usage: node tests/probe-event.mjs
 */
import { readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { decompressFrames } from '../lib/zstd-frames.mjs'

const home = process.env.DSH_HOME ?? join(homedir(), '.dsh')

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) walk(path, out)
    else out.push(path)
  }
  return out
}

let shown = 0
for (const file of walk(join(home, 'sessions'))) {
  if (!file.endsWith('.zstd')) continue
  let text
  try { text = decompressFrames(readFileSync(file)) } catch { continue }
  for (const line of text.split('\n')) {
    if (!line.includes('"type":"file"')) continue
    let event
    try { event = JSON.parse(line) } catch { continue }
    if (event.type !== 'user/message') continue
    const content = event.data?.content
    if (!Array.isArray(content)) continue
    const fileBlock = content.find((block) => block?.type === 'file')
    if (fileBlock === undefined) continue
    console.log(`session: ${file.split(/[\\/]/).slice(-2)[0]}`)
    console.log('file block:')
    console.log(JSON.stringify(fileBlock, null, 2))
    shown++
    if (shown >= 2) process.exit(0)
  }
}
if (shown === 0) console.log('no user/message with a file block found')
