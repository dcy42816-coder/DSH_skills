// Embeds the artwork data URIs into src/client.template.js and writes the
// shipped client.js. Re-run after any template or asset change.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const plugin = join(here, '..');

const uri = (file, mime) => {
  const bytes = readFileSync(join(plugin, 'assets', file));
  return 'data:' + mime + ';base64,' + bytes.toString('base64');
};

let out = readFileSync(join(plugin, 'src', 'client.template.js'), 'utf8');
const replacements = [
  ["'__ASSET_OFF__'", JSON.stringify(uri('off.webp', 'image/webp'))],
  ["'__ASSET_PEAK__'", JSON.stringify(uri('peak.webp', 'image/webp'))],
  ["'__ASSET_FACE__'", JSON.stringify(uri('face.png', 'image/png'))],
];
for (const [needle, value] of replacements) {
  if (!out.includes(needle)) throw new Error('placeholder not found: ' + needle);
  out = out.replace(needle, value);
}
if (/__ASSET_[A-Z]+__/.test(out)) throw new Error('unreplaced placeholder left in output');

writeFileSync(join(plugin, 'client.js'), out);
console.log('client.js written: ' + bytes(out) + ' bytes');
console.log('  off.webp  ' + bytes(readFileSync(join(plugin, 'assets', 'off.webp'))) + ' B -> ' + uri('off.webp', 'image/webp').length + ' chars');
console.log('  peak.webp ' + bytes(readFileSync(join(plugin, 'assets', 'peak.webp'))) + ' B -> ' + uri('peak.webp', 'image/webp').length + ' chars');
console.log('  face.png  ' + bytes(readFileSync(join(plugin, 'assets', 'face.png'))) + ' B -> ' + uri('face.png', 'image/png').length + ' chars');

function bytes(input) {
  return Buffer.byteLength(input);
}
