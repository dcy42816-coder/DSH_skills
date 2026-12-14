/**
 * Read every frame of an append-only zstd session log.
 *
 * A session log is written incrementally, so the file is a concatenation of
 * independent zstd frames. Node's own decompressor stops after the first one,
 * which silently hides every later event — including attachment references.
 */
import { zstdDecompressSync } from 'node:zlib'

const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])

/**
 * Decompress a concatenated multi-frame zstd buffer.
 *
 * Candidate boundaries come from the frame magic, and each candidate is kept
 * only when it decompresses on its own; a magic-shaped byte run inside
 * compressed data therefore merges back into its real frame instead of
 * corrupting the split.
 * @param buffer - the whole stored file.
 * @returns the concatenated plain text of every frame.
 */
export function decompressFrames(buffer) {
  const offsets = []
  for (let at = buffer.indexOf(MAGIC); at >= 0; at = buffer.indexOf(MAGIC, at + MAGIC.length)) {
    offsets.push(at)
  }
  if (offsets.length === 0) return ''
  if (offsets[0] !== 0) offsets.unshift(0)

  const parts = []
  let start = 0
  let cursor = 1
  while (cursor <= offsets.length) {
    const end = cursor === offsets.length ? buffer.length : offsets[cursor]
    const slice = buffer.subarray(start, end)
    try {
      parts.push(zstdDecompressSync(slice))
      start = end
      cursor++
    } catch {
      // Not a real boundary: swallow this candidate into the current frame.
      cursor++
    }
  }
  if (start < buffer.length) {
    // The tail could not be split cleanly; decode it whole as a last resort.
    try {
      parts.push(zstdDecompressSync(buffer.subarray(start)))
    } catch {
      // A truncated tail is expected when a write is mid-flight.
    }
  }
  return Buffer.concat(parts).toString('utf8')
}
