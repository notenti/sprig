// Makes every icon from the two vector masters in apps/mobile/assets/source: icon.svg, the icon,
// and notification.svg, the sprig redrawn small for Android's status bar.
//
//     node apps/mobile/scripts/icons.mts
// Two sets come out, both checked in:
// - The app's own files in apps/mobile/assets (what app.json points at): the iPhone icon in light,
//   dark and tinted, Android's adaptive layers and themed icon, the splash images, the web favicon.
// - The icon kit in docs/brand/icon (for the stores, the README, slides, anything outside the app):
//   SVGs of every variant and PNGs at the sizes people ask for. docs/brand/icon/README.md says what
//   each is for.
//
// Every variant is the master with its colors swapped or its background taken off, so the drawing
// itself only ever changes in icon.svg.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const ASSETS = join(ROOT, 'apps/mobile/assets');
const KIT = join(ROOT, 'docs/brand/icon');

// The master's colors. Pine and the dark-mode pine are the palette's (src/ui/palette.ts).
const PINE = '#007A5E';
const BERRY = '#C2412F';
const PAPER = '#FFFFFF';
const DARK_PINE = '#2FC79B';
const DARK_BERRY = '#E8634F';
const INK = '#15181C';

const master = readFileSync(join(ASSETS, 'source/icon.svg'), 'utf8');
const notification = readFileSync(join(ASSETS, 'source/notification.svg'), 'utf8');
const BACKGROUND = /<rect id="background"[^>]*\/>/;
if (!BACKGROUND.test(master) || !master.includes(PINE) || !master.includes(BERRY)) {
  throw new Error(`icon.svg needs <rect id="background" …/> and the colors ${PINE} and ${BERRY}`);
}

type Look = { stem: string; berry: string; background?: string };
/** The master in other colors; no `background` means transparent. */
function variant({ stem, berry, background }: Look) {
  let svg = master.replaceAll(PINE, stem).replaceAll(BERRY, berry);
  svg = background
    ? svg.replace(BACKGROUND, `<rect id="background" width="1024" height="1024" fill="${background}"/>`)
    : svg.replace(BACKGROUND, '');
  return svg.replace(/<!--[\s\S]*?-->\s*/, ''); // the master's notes are about the master
}

const LOOKS = {
  icon: { stem: PINE, berry: BERRY, background: PAPER },
  // iPhone dark mode: no background (the system draws its own dark one), colors lifted to read on it.
  'icon-dark': { stem: DARK_PINE, berry: DARK_BERRY },
  // iPhone tinted mode: grayscale the system recolors, brightest where it should stand out.
  'icon-tinted': { stem: '#A6A6A6', berry: '#FFFFFF' },
  // The sprig alone, to put on something else.
  mark: { stem: PINE, berry: BERRY },
  'mark-on-dark': { stem: DARK_PINE, berry: DARK_BERRY },
  'mark-ink': { stem: INK, berry: INK },
  'mark-white': { stem: '#FFFFFF', berry: '#FFFFFF' },
} satisfies Record<string, Look>;
type Name = keyof typeof LOOKS;
const svgs = Object.fromEntries(Object.entries(LOOKS).map(([k, look]) => [k, variant(look)])) as Record<Name, string>;

/** `svg` at `size` px; `grid` is its own width (1024 for the icon, 24 for the notification sprig). */
const render = (svg: string, size: number, grid = 1024) =>
  sharp(Buffer.from(svg), { density: (72 * size) / grid }).resize(size, size);
/** An opaque PNG (the stores refuse an icon with transparency). */
const opaque = (svg: string, size: number, file: string) =>
  render(svg, size).flatten({ background: PAPER }).removeAlpha().png().toFile(file);
const clear = (svg: string, size: number, file: string) => render(svg, size).png().toFile(file);

/** `svg` at `inner` px in the middle of a transparent `canvas` px square. */
async function centered(svg: string, canvas: number, inner: number, file: string) {
  const art = await render(svg, inner).png().toBuffer();
  const pad = Math.floor((canvas - inner) / 2);
  await sharp({
    create: {
      width: canvas,
      height: canvas,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: art, left: pad, top: pad }])
    .png()
    .toFile(file);
}

/** The icon with the corners a phone gives it, for pictures of the icon (README, slides). */
const rounded = (svg: string) =>
  svg
    .replace('<defs>', '<defs><clipPath id="corners"><rect width="1024" height="1024" rx="229"/></clipPath>')
    .replace(/(<rect id="background")/, '<g clip-path="url(#corners)">$1')
    .replace(/<\/svg>\s*$/, '</g></svg>\n');

// The app's files.
await opaque(svgs.icon, 1024, join(ASSETS, 'icon.png'));
await clear(svgs['icon-dark'], 1024, join(ASSETS, 'icon-dark.png'));
await clear(svgs['icon-tinted'], 1024, join(ASSETS, 'icon-tinted.png'));
await opaque(svgs.icon, 48, join(ASSETS, 'favicon.png'));
await clear(svgs.mark, 1024, join(ASSETS, 'splash-icon.png'));
await clear(svgs['mark-on-dark'], 1024, join(ASSETS, 'splash-icon-dark.png'));
// Adaptive icons: 108 dp layers, of which the middle 72 dp show. The whole iPhone icon maps onto those
// 72 dp, so the sprig sits as it does on iPhone.
await sharp({ create: { width: 512, height: 512, channels: 3, background: PAPER } })
  .png()
  .toFile(join(ASSETS, 'android-icon-background.png'));
await centered(svgs.mark, 512, Math.round((512 * 72) / 108), join(ASSETS, 'android-icon-foreground.png'));
// Android's notification icon (expo-notifications makes each density from 96 px).
await render(notification, 96, 24).png().toFile(join(ASSETS, 'notification-icon.png'));
await centered(svgs['mark-white'], 432, Math.round((432 * 72) / 108), join(ASSETS, 'android-icon-monochrome.png'));

// The kit. Cleared first so a variant dropped here doesn't linger there.
for (const dir of ['svg', 'png']) rmSync(join(KIT, dir), { recursive: true, force: true });
mkdirSync(join(KIT, 'svg'), { recursive: true });
mkdirSync(join(KIT, 'png'), { recursive: true });
for (const [name, svg] of Object.entries(svgs)) writeFileSync(join(KIT, 'svg', `${name}.svg`), svg);
writeFileSync(join(KIT, 'svg', 'icon-rounded.svg'), rounded(svgs.icon));
writeFileSync(join(KIT, 'svg', 'notification.svg'), notification.replace(/<!--[\s\S]*?-->\s*/, ''));
for (const size of [96, 48, 24])
  await render(notification, size, 24)
    .png()
    .toFile(join(KIT, 'png', `notification-${size}.png`));

// App Store 1024, Google Play 512, then the sizes a web page, a doc or a slide tends to want.
for (const size of [1024, 512, 256, 180, 128, 64, 32, 16])
  await opaque(svgs.icon, size, join(KIT, 'png', `icon-${size}.png`));
for (const size of [1024, 512, 256])
  await clear(rounded(svgs.icon), size, join(KIT, 'png', `icon-rounded-${size}.png`));
await clear(svgs['icon-dark'], 1024, join(KIT, 'png', 'icon-dark-1024.png'));
await clear(svgs['icon-tinted'], 1024, join(KIT, 'png', 'icon-tinted-1024.png'));
for (const name of ['mark', 'mark-on-dark', 'mark-ink', 'mark-white'] as const) {
  for (const size of [1024, 256]) await clear(svgs[name], size, join(KIT, 'png', `${name}-${size}.png`));
}
