// Print format and pixel dimensions of the extracted artwork candidates.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('./out/', import.meta.url));

function pngSize(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

function webpSize(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const w = 1 + buf.readUIntLE(24, 3);
    const h = 1 + buf.readUIntLE(27, 3);
    return { w, h };
  }
  if (chunk === 'VP8 ') {
    const w = buf.readUInt16LE(26) & 0x3fff;
    const h = buf.readUInt16LE(28) & 0x3fff;
    return { w, h };
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;
}

const rows = [];
for (const name of readdirSync(dir).filter((n) => /\.(png|webp)$/.test(n))) {
  const buf = readFileSync(join(dir, name));
  const size = name.endsWith('.png') ? pngSize(buf) : webpSize(buf);
  const ext = name.split('.').pop();
  rows.push({ name, ext, bytes: buf.length, ...(size || { w: 0, h: 0 }) });
}
rows.sort((a, b) => b.w * b.h - a.w * a.h);
for (const r of rows) {
  const ratio = (r.w / r.h).toFixed(2);
  console.log(`${r.name.padEnd(24)} ${String(r.w).padStart(5)}x${String(r.h).padStart(5)} ratio=${ratio}  ${(r.bytes / 1024).toFixed(0)} KiB`);
}
