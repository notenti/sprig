// Writes Sprig's glyphs (src/ui/glyphs.ts) out as native assets, so the iPhone widget and Live
// Activity draw the same glyphs as the app:
//
//   node apps/mobile/scripts/glyphs.mts           # regenerate
//   node apps/mobile/scripts/glyphs.mts --check   # fail if the assets are out of date (npm test)
//
// - targets/widget/Assets.xcassets: every glyph as a template SVG image, `Image("glyph.pee")`, and
//   its small version (heavier line, no inner detail) for 14 pt and under, `Image("glyph.pee.small")`.
//   A two-color glyph (pee and poop) is two template images, one per color, layered in Swift:
//   `glyph.peeAndPoop` and `glyph.peeAndPoop.second`, each with its small version.
// - targets/widget/Assets.xcassets: the glyphs in SYMBOLS as custom SF Symbols, `symbol.pee`, for
//   Control Center's controls, which draw only symbol images (scripts/symbol.mts outlines the lines).
// - targets/watch/Glyphs.xcassets and targets/watch-widget/Glyphs.xcassets: the glyphs in WATCH, the same way, for the
//   Apple Watch app and its complications.
// - modules/feed-notification: the glyphs in NOTIFICATION_ICONS as the Android ongoing notification's small icons, white
//   vector drawables (the status bar and the notification draw it as a mask), with the small line.
import fs from 'node:fs';
import path from 'node:path';
import { GLYPH_NAMES, SMALL, glyphSvg, hasSecond, strokeFor, type Glyph } from '../src/ui/glyphs.ts';
import { symbolSvg } from './symbol.mts';

const ROOT = path.resolve(import.meta.dirname, '..');
/** The glyphs Control Center's controls show: Log Pee, Log Poop, Log Pee + Poop, Start Nursing. */
const SYMBOLS: Glyph[] = ['pee', 'poop', 'peeAndPoop', 'nursing'];
const NOTIFICATION = 'modules/feed-notification/android/src/main/res/drawable';
/** The ongoing notification's small icons, by glyph, and their drawable names (FeedNotificationModule.kt). */
const NOTIFICATION_ICONS: [Glyph, string][] = [
  ['nursing', 'sprig_feed_notification'],
  ['sleep', 'sprig_notification_sleep'],
  ['tummyTime', 'sprig_notification_tummy_time'],
  ['bottle', 'sprig_notification_bottle'],
  ['pump', 'sprig_notification_pump'],
  ['feed', 'sprig_notification_feed'],
];
/** The glyphs the Apple Watch app and its complications draw. */
const WATCH: Glyph[] = ['nursing', 'play', 'pause', 'check', 'pee', 'poop', 'peeAndPoop', 'sleep', 'bottle'];
const WATCH_CATALOGS = ['targets/watch/Glyphs.xcassets', 'targets/watch-widget/Glyphs.xcassets'];

const json = (v: unknown) => JSON.stringify(v, null, 2) + '\n';
const imageset = (file: string) =>
  json({
    images: [{ filename: file, idiom: 'universal' }],
    info: { author: 'xcode', version: 1 },
    properties: {
      'preserves-vector-representation': true,
      'template-rendering-intent': 'template',
    },
  });

/** Every generated file, by path relative to apps/mobile. */
function files(): Map<string, string> {
  const out = new Map<string, string>();
  const catalogInfo = json({ info: { author: 'xcode', version: 1 } });

  const widget = 'targets/widget/Assets.xcassets';
  const catalog = (dir: string, glyphs: readonly Glyph[]) => {
    out.set(`${dir}/Contents.json`, catalogInfo);
    for (const glyph of glyphs) {
      const layers = hasSecond(glyph) ? (['first', 'second'] as const) : ([undefined] as const);
      for (const only of layers) {
        const name = only === 'second' ? `${glyph}.second` : glyph;
        out.set(`${dir}/glyph.${name}.imageset/${name}.svg`, glyphSvg(glyph, '#000000', { only }) + '\n');
        out.set(`${dir}/glyph.${name}.imageset/Contents.json`, imageset(`${name}.svg`));
        out.set(
          `${dir}/glyph.${name}.small.imageset/${name}.small.svg`,
          glyphSvg(glyph, '#000000', { size: SMALL, only }) + '\n',
        );
        out.set(`${dir}/glyph.${name}.small.imageset/Contents.json`, imageset(`${name}.small.svg`));
      }
    }
  };
  catalog(widget, GLYPH_NAMES);
  for (const dir of WATCH_CATALOGS) catalog(dir, WATCH);

  for (const glyph of SYMBOLS) {
    out.set(`${widget}/symbol.${glyph}.symbolset/${glyph}.svg`, symbolSvg(glyph));
    out.set(
      `${widget}/symbol.${glyph}.symbolset/Contents.json`,
      json({
        info: { author: 'xcode', version: 1 },
        symbols: [{ filename: `${glyph}.svg`, idiom: 'universal' }],
      }),
    );
  }

  // The status bar draws a notification's small icon at 24 dp, as a mask: white lines, the small weight. One for each
  // thing the ongoing notification can show (src/notifications/feed.ts): nursing keeps the original name.
  for (const [glyph, name] of NOTIFICATION_ICONS) {
    const lines = [...glyphSvg(glyph, '#000000', { size: SMALL }).matchAll(/<path d="([^"]+)" fill="([^"]+)"/g)];
    const vectorPaths = lines.map(
      ([, d, fill]) =>
        `  <path android:pathData="${d}" android:fillColor="${fill === 'none' ? '#00000000' : '#FFFFFFFF'}" android:strokeColor="#FFFFFFFF"\n` +
        `      android:strokeWidth="${strokeFor(SMALL)}" android:strokeLineCap="round" android:strokeLineJoin="round" />`,
    );
    out.set(
      `${NOTIFICATION}/${name}.xml`,
      `<?xml version="1.0" encoding="utf-8"?>\n<!-- Generated by scripts/glyphs.mts from the ${glyph} glyph in src/ui/glyphs.ts. Don't edit. -->\n` +
        '<vector xmlns:android="http://schemas.android.com/apk/res/android"\n    android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">\n' +
        vectorPaths.join('\n') +
        '\n</vector>\n',
    );
  }

  return out;
}

const generated = files();
const dirs = ['targets/widget/Assets.xcassets', ...WATCH_CATALOGS, NOTIFICATION];
const onDisk = (dir: string): string[] =>
  fs.existsSync(path.join(ROOT, dir))
    ? (fs.readdirSync(path.join(ROOT, dir), { recursive: true }) as string[])
        .map((f) => path.join(dir, f))
        .filter((f) => fs.statSync(path.join(ROOT, f)).isFile())
    : [];
const stale = dirs.flatMap(onDisk).filter((f) => !generated.has(f));

if (process.argv.includes('--check')) {
  const wrong = [...generated].filter(([f, body]) => {
    const p = path.join(ROOT, f);
    return !fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== body;
  });
  if (wrong.length || stale.length) {
    for (const [f] of wrong) console.error(`out of date: ${f}`);
    for (const f of stale) console.error(`not generated: ${f}`);
    console.error('Run `node apps/mobile/scripts/glyphs.mts` and commit the result.');
    process.exit(1);
  }
  console.log(`Glyph assets match src/ui/glyphs.ts (${GLYPH_NAMES.length} glyphs).`);
} else {
  for (const f of stale) fs.rmSync(path.join(ROOT, f));
  for (const [f, body] of generated) {
    fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true });
    fs.writeFileSync(path.join(ROOT, f), body);
  }
  console.log(`Wrote ${generated.size} files for ${GLYPH_NAMES.length} glyphs.`);
}
