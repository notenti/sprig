// Draws Google Play's feature graphic (1024 × 500): the sprig from the app icon, the name and the
// one-line pitch, in the app's own colors and font, on paper.
//
//     node apps/mobile/scripts/feature-graphic.mts
//
// Writes docs/img/store/feature-graphic.png. The words come from the store listing
// (docs/store-listing.md); change them there and here together.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const FONTS = join(ROOT, 'apps/mobile/assets/fonts');
const FONT = join(FONTS, 'AlloVariable.ttf');

// sharp lays text out with Pango, which finds fonts through fontconfig; give it a config that
// knows the app's font folder (macOS has none of its own), before sharp loads.
const conf = join(mkdtempSync(join(tmpdir(), 'sprig-fonts-')), 'fonts.conf');
writeFileSync(
  conf,
  `<?xml version="1.0"?><fontconfig><dir>${FONTS}</dir><cachedir>${dirname(conf)}</cachedir></fontconfig>`,
);
process.env.FONTCONFIG_FILE = conf;
const { default: sharp } = await import('sharp');
const OUT = join(ROOT, 'docs/img/store/feature-graphic.png');

// palette.ts, light.
const PAPER = '#FFFFFF';
const INK = '#15181C';
const SECONDARY = '#5E656D';

const W = 1024;
const H = 500;

// The sprig alone: the icon master without its paper.
const mark = readFileSync(join(ROOT, 'apps/mobile/assets/source/icon.svg'), 'utf8')
  .replace(/<!--[\s\S]*?-->\s*/, '')
  .replace(/<rect id="background"[^>]*\/>/, '');
const MARK = 420;
const markPng = await sharp(Buffer.from(mark)).resize(MARK, MARK).png().toBuffer();

const text = (markup: string) =>
  sharp({ text: { text: markup, fontfile: FONT, font: 'Allo Variable', rgba: true, dpi: 72 } })
    .png()
    .toBuffer({ resolveWithObject: true });

const name = await text(`<span foreground="${INK}" size="132pt" weight="bold" letter_spacing="-3000">Sprig</span>`);
const pitch = await text(`<span foreground="${SECONDARY}" size="44pt" weight="500">A simple baby tracker</span>`);

const left = 36;
const textLeft = left + MARK - 24;
const block = name.info.height + 8 + pitch.info.height;
const top = Math.round((H - block) / 2);

await sharp({ create: { width: W, height: H, channels: 4, background: PAPER } })
  .composite([
    { input: markPng, left, top: Math.round((H - MARK) / 2) },
    { input: name.data, left: textLeft, top },
    { input: pitch.data, left: textLeft + 6, top: top + name.info.height + 8 },
  ])
  .flatten({ background: PAPER })
  .removeAlpha() // Play wants the feature graphic without an alpha channel
  .png()
  .toFile(OUT);

console.log(`wrote ${OUT}`);
