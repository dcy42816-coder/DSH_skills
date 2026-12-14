#!/usr/bin/env node
/**
 * Minimal MCP stdio client for the local winctl-mcp server.
 *
 * Desktop control stays behind an explicitly invoked skill instead of ambient
 * always-on tools. Screenshots never enter the DSH attachment store: image
 * blocks are written to WINCTL_SHOTS_DIR and the path is printed, so the bytes
 * are plain files that can be listed and deleted on demand.
 *
 * Usage:
 *   node winctl.mjs list                    # tool names + one-line descriptions
 *   node winctl.mjs schema <tool>           # full input schema of one tool
 *   node winctl.mjs call <tool> '<json>'    # invoke a tool, print its text result
 *   node winctl.mjs call <tool> @args.json  # same, args read from a file
 *
 * Exit code is 1 on any protocol or tool error.
 */
import { spawn } from 'node:child_process'
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const EXE_CANDIDATES = [
  process.env.WINCTL_MCP_EXE,
  join(homedir(), '.local', 'bin', 'winctl-mcp.exe'),
].filter(Boolean)

const CALL_TIMEOUT_MS = Number(process.env.WINCTL_TIMEOUT_MS ?? 180_000)
export const SHOTS_DIR = process.env.WINCTL_SHOTS_DIR ?? join(homedir(), '.dsh', 'winctl-shots')

function resolveExe() {
  for (const candidate of EXE_CANDIDATES) {
    if (existsSync(candidate)) return candidate
  }
  return EXE_CANDIDATES[EXE_CANDIDATES.length - 1]
}

class StdioClient {
  constructor(command, args = []) {
    this.child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    this.buffer = ''
    this.nextId = 1
    this.pending = new Map()
    this.stderr = ''
    this.child.stdout.setEncoding('utf8')
    this.child.stdout.on('data', (chunk) => this.onData(chunk))
    this.child.stderr.setEncoding('utf8')
    this.child.stderr.on('data', (chunk) => { this.stderr += chunk })
    this.child.on('exit', (code) => {
      for (const [, entry] of this.pending) {
        entry.reject(new Error(`server exited (code ${code})${this.stderr ? `: ${this.stderr.trim().slice(0, 400)}` : ''}`))
      }
      this.pending.clear()
    })
  }

  onData(chunk) {
    this.buffer += chunk
    let index
    while ((index = this.buffer.indexOf('\n')) !== -1) {
      const line = this.buffer.slice(0, index).trim()
      this.buffer = this.buffer.slice(index + 1)
      if (line === '') continue
      let message
      try { message = JSON.parse(line) } catch { continue }
      if (message.id === undefined) continue
      const entry = this.pending.get(message.id)
      if (entry === undefined) continue
      this.pending.delete(message.id)
      if (message.error !== undefined) {
        entry.reject(new Error(`${message.error.code ?? ''} ${message.error.message ?? 'rpc error'}`.trim()))
      } else {
        entry.resolve(message.result)
      }
    }
  }

  send(method, params) {
    const id = this.nextId++
    const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params })
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.child.stdin.write(`${payload}\n`)
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id)
          reject(new Error(`timeout waiting for ${method}${this.stderr ? `: ${this.stderr.trim().slice(0, 300)}` : ''}`))
        }
      }, CALL_TIMEOUT_MS)
    })
  }

  notify(method, params) {
    this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`)
  }

  async init() {
    const result = await this.send('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'dsh-winctl-skill', version: '1.0.0' },
    })
    this.notify('notifications/initialized', {})
    return result
  }

  async toolList() {
    const result = await this.send('tools/list', {})
    return result?.tools ?? []
  }

  async call(name, args) {
    return await this.send('tools/call', { name, arguments: args })
  }

  close() {
    try { this.child.stdin.end() } catch { /* ignore */ }
    try { this.child.kill() } catch { /* ignore */ }
  }
}

const IMAGE_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }

/** Turn an MCP tool result into printable lines, spilling image blocks to disk. */
function emit(result) {
  const lines = []
  for (const block of result?.content ?? []) {
    if (block.type === 'text') {
      lines.push(block.text)
    } else if (block.type === 'image' && typeof block.data === 'string') {
      mkdirSync(SHOTS_DIR, { recursive: true })
      const ext = IMAGE_EXT[block.mimeType] ?? 'bin'
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
      const target = join(SHOTS_DIR, `shot-${stamp}-${Math.random().toString(36).slice(2, 7)}.${ext}`)
      writeFileSync(target, Buffer.from(block.data, 'base64'))
      lines.push(`[image] ${target}`)
    } else {
      lines.push(`[${block.type}]`)
    }
  }
  console.log(lines.join('\n'))
  if (result?.isError) process.exit(1)
}

async function main() {
  const [verb, ...rest] = process.argv.slice(2)
  if (verb === undefined) {
    console.error('usage: winctl.mjs list | schema <tool> | call <tool> [json|@file]')
    process.exit(2)
  }
  const client = new StdioClient(resolveExe())
  try {
    await client.init()
    if (verb === 'list') {
      for (const tool of await client.toolList()) {
        const firstLine = String(tool.description ?? '').split('\n')[0].trim()
        console.log(`${tool.name}\t${firstLine}`)
      }
      return
    }
    if (verb === 'schema') {
      const tool = (await client.toolList()).find((item) => item.name === rest[0])
      if (tool === undefined) {
        console.error(`unknown tool: ${rest[0]}`)
        process.exit(1)
      }
      console.log(JSON.stringify(tool.inputSchema ?? {}, null, 2))
      return
    }
    if (verb === 'call') {
      const rawArgs = rest[1]
      let args = {}
      if (rawArgs !== undefined) {
        args = JSON.parse(rawArgs.startsWith('@') ? readFileSync(rawArgs.slice(1), 'utf8') : rawArgs)
      }
      emit(await client.call(rest[0], args))
      return
    }
    console.error(`unknown verb: ${verb}`)
    process.exit(2)
  } finally {
    client.close()
  }
}

main().catch((error) => {
  console.error(String(error?.message ?? error))
  process.exit(1)
})
