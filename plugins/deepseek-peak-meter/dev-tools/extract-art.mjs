// One-off extraction of embedded artwork from the locally installed skin
// packages, so we can inspect and reuse it (with its CC BY-NC-SA notice).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = join(fileURLToPath(new URL('./out/', import.meta.url)));
mkdirSync(outDir, { recursive: true });

const skins = ['maid-atelier', 'orca-link'];
for (const skin of skins) {
  const dir = `C:\\Users\\1\\.dsh\\skins\\${skin}\\lib\\client.js`;
  const text = readFileSync(dir, 'utf8');
  const re = /data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)/g;
  let m;
  let i = 0;
  const seen = new Set();
  while ((m = re.exec(text)) !== null) {
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
    const data = Buffer.from(m[2], 'base64');
    const key = data.length + ':' + data.subarray(0, 24).toString('hex');
    if (seen.has(key)) continue;
    seen.add(key);
    const name = `${skin}-${String(i).padStart(2, '0')}.${ext}`;
    writeFileSync(join(outDir, name), data);
    console.log(`${name}  ${(data.length / 1024).toFixed(1)} KiB`);
    i += 1;
  }
  console.log(`-- ${skin}: ${i} unique images`);
}
