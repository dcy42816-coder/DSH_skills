// Copies the chosen artwork + license files into the plugin, extracts the
// selected images from the locally installed maid-atelier skin package
// (source: Small-tailqwq/dsh-deep-whale, artwork CC BY-NC-SA 4.0) and writes
// them under assets/. Run once before build-client.mjs.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const plugin = join(here, '..');
const out = join(here, 'out');
const assets = join(plugin, 'assets');
const skin = 'C:\\Users\\1\\.dsh\\skins\\maid-atelier';

const picks = [
  ['maid-atelier-22.webp', 'off.webp'], // off-peak: elegant, resting
  ['maid-atelier-23.webp', 'peak.webp'], // peak: hugging the ledger
  ['maid-atelier-26.png', 'face.png'], // chibi head for the badge and the plugin icon
];

for (const [from, to] of picks) {
  const src = join(out, from);
  if (!existsSync(src)) throw new Error('missing extracted asset: ' + src);
  copyFileSync(src, join(assets, to));
  console.log('asset   ' + to + '  ' + readFileSync(join(assets, to)).length + ' bytes');
}

copyFileSync(join(skin, 'NOTICE'), join(plugin, 'NOTICE-ARTWORK.md'));
copyFileSync(join(skin, 'LICENSE-ARTWORK'), join(plugin, 'LICENSE-ARTWORK'));
copyFileSync(join(assets, 'face.png'), join(plugin, 'icon.png'));
console.log('license NOTICE-ARTWORK.md + LICENSE-ARTWORK + icon.png copied');

// The chosen images are byte-identical to the skin's embedded copies; record
// that fact so the provenance is checkable later.
const provenance = {
  source: 'https://github.com/Small-tailqwq/dsh-deep-whale',
  package: 'maid-atelier (installed at ~/.dsh/skins/maid-atelier)',
  artworkLicense: 'CC BY-NC-SA 4.0',
  files: picks.map(([from, to]) => ({
    pluginFile: 'assets/' + to,
    embeddedName: from,
    bytes: readFileSync(join(assets, to)).length,
  })),
};
writeFileSync(join(plugin, 'ARTWORK-PROVENANCE.json'), JSON.stringify(provenance, null, 2) + '\n');
console.log('wrote ARTWORK-PROVENANCE.json');
