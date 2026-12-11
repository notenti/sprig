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
import fs from 'node:fs';
import path from 'node:path';
import { GLYPH_NAMES, SMALL, glyphSvg, hasSecond } from '../src/ui/glyphs.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

const json = (v: unknown) => JSON.stringify(v, null, 2) + '\n';
const imageset = (file: string) =>
  json({
    images: [{ filename: file, idiom: 'universal' }],
    info: { author: 'xcode', version: 1 },
    properties: { 'preserves-vector-representation': true, 'template-rendering-intent': 'template' },
  });

/** Every generated file, by path relative to apps/mobile. */
function files(): Map<string, string> {
  const out = new Map<string, string>();
  const catalogInfo = json({ info: { author: 'xcode', version: 1 } });

  const widget = 'targets/widget/Assets.xcassets';
  out.set(`${widget}/Contents.json`, catalogInfo);
  for (const glyph of GLYPH_NAMES) {
    const layers = hasSecond(glyph) ? (['first', 'second'] as const) : ([undefined] as const);
    for (const only of layers) {
      const name = only === 'second' ? `${glyph}.second` : glyph;
      out.set(`${widget}/glyph.${name}.imageset/${name}.svg`, glyphSvg(glyph, '#000000', { only }) + '\n');
      out.set(`${widget}/glyph.${name}.imageset/Contents.json`, imageset(`${name}.svg`));
      out.set(`${widget}/glyph.${name}.small.imageset/${name}.small.svg`, glyphSvg(glyph, '#000000', { size: SMALL, only }) + '\n');
      out.set(`${widget}/glyph.${name}.small.imageset/Contents.json`, imageset(`${name}.small.svg`));
    }
  }

  return out;
}

const generated = files();
const dirs = ['targets/widget/Assets.xcassets'];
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
