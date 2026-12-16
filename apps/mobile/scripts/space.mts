// Holds Sprig's spacing to its tokens. `npm test` runs it with --check.
//
//   node apps/mobile/scripts/space.mts           # how often each token is used
//   node apps/mobile/scripts/space.mts --check   # fail on a spacing written as a bare number
//
// Every padding, margin and gap in src/, the iPhone widgets (targets/widget) and the website's CSS is a token from src/ui/space.ts (multiples of 4, named for how closely the
// two things belong together; the ui skill §4 says which to use), or 0. A few drawings lay out their own marks (the
// sides bar, a tiny bar chart): such a line has a `/* drawn: … */` comment and is left alone.
import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { dark } from '../src/ui/palette.ts';
import { SPACE } from '../src/ui/space.ts';

const ROOT = join(import.meta.dirname, '..');
const SRC = join(ROOT, 'src');
const check = process.argv.includes('--check');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}
const sources = files(SRC).map((p) => ({ path: relative(ROOT, p), text: readFileSync(p, 'utf8') }));

const problems: string[] = [];

for (const [name, v] of Object.entries(SPACE))
  if (v <= 0 || v % 4 !== 0) problems.push(`SPACE.${name} is ${v}: every step is a multiple of 4`);

// A style's spacing: the value up to the next comma or brace. A number in it that stands alone, is added, or is a
// branch of a ternary is a hand-picked space (`gap: 6`, `insets.bottom + 32`, `on ? 12 : 8`); a number inside a
// call or product (`SPACE.inset * Math.min(1, on * 5)`) is arithmetic and passes.
const STYLE =
  /\b(padding|margin)(Top|Bottom|Left|Right|Horizontal|Vertical|Start|End)?\s*:\s*([^,}\n]+)|\b(gap|rowGap|columnGap)\s*:\s*([^,}\n]+)/g;
const BARE = /(^|[?:+-])\s*(\d+(?:\.\d+)?)\b/g;
// An empty view that only holds space apart: `<View style={{ height: 18 }} />`.
const SPACER = /<(View|FlexWidget) style=\{\{ (height|width): (\d+) \}\} \/>/;
// The PDF report's CSS.
const CSS = /\b(margin|padding|gap)(-\w+)?\s*:[^;]*?(?<!\$\{[^}]*)\b([1-9]\d*)px/;

for (const f of sources) {
  f.text.split('\n').forEach((line, i) => {
    if (/(\/\*|\/\/)\s*drawn\b/.test(line)) return;
    const at = `${f.path}:${i + 1}`;
    for (const m of line.matchAll(STYLE)) {
      const value = (m[3] ?? m[5]).trim();
      for (const n of value.matchAll(BARE))
        if (Number(n[2]) !== 0)
          problems.push(`${at}: ${m[1] ?? m[4]}${m[2] ?? ''} ${n[2]} is a bare number; use SPACE`);
    }
    const s = line.match(SPACER);
    if (s && Number(s[3]) !== 44) problems.push(`${at}: a ${s[3]} pt spacer; use SPACE`);
    if (f.path.endsWith('report.ts')) {
      const c = line.match(CSS);
      if (c) problems.push(`${at}: CSS ${c[1]} ${c[3]}px; use \${SPACE.…}px`);
    }
  });
}

// The iPhone widgets and Live Activity (SwiftUI) keep a copy of the scale in Theme.swift's `Space`, the Apple Watch
// app and its complications one in WatchShared.swift; the website keeps one in site.css's `--space-*`. All must
// match, and use it. (A file linked into another target is checked once, where it lives.)
const swift = ['targets/widget', 'targets/watch', 'targets/watch-widget'].flatMap((d) =>
  readdirSync(join(ROOT, d))
    .filter((f) => f.endsWith('.swift') && !lstatSync(join(ROOT, d, f)).isSymbolicLink())
    .map((f) => ({ path: `${d}/${f}`, text: readFileSync(join(ROOT, d, f), 'utf8') })),
);
const theme = swift.find((f) => f.path.endsWith('Theme.swift'))?.text ?? '';
const watch = swift.find((f) => f.path.endsWith('WatchShared.swift'))?.text ?? '';
for (const [name, v] of Object.entries(SPACE)) {
  const w = watch.match(new RegExp(`static let ${name}: CGFloat = (\\d+)`));
  if (!w || Number(w[1]) !== v)
    problems.push(`targets/watch/WatchShared.swift: Space.${name} must be ${v}, as in space.ts`);
}
// The watch is always dark: its colors are palette.ts's `dark` ones.
for (const m of watch.matchAll(/static let (\w+) = Color\(hex: 0x([0-9A-F]{6})\)/g)) {
  const want = (dark as Record<string, unknown>)[m[1]];
  if (typeof want === 'string' && want.toUpperCase() !== `#${m[2]}`)
    problems.push(`targets/watch/WatchShared.swift: Theme.${m[1]} must be ${want}, palette.ts's dark one`);
}
const css = { path: '../web/public/site.css', text: readFileSync(join(ROOT, '../web/public/site.css'), 'utf8') };
for (const [name, v] of Object.entries(SPACE)) {
  const sw = theme.match(new RegExp(`static let ${name}: CGFloat = (\\d+)`));
  if (!sw || Number(sw[1]) !== v)
    problems.push(`targets/widget/Theme.swift: Space.${name} must be ${v}, as in space.ts`);
  const cv = css.text.match(new RegExp(`--space-${name}: (\\d+)px`));
  if (!cv || Number(cv[1]) !== v) problems.push(`${css.path}: --space-${name} must be ${v}px, as in space.ts`);
}
const SWIFT = /(spacing: |\.padding\((?:\.\w+, )?|minLength: )(\d+(?:\.\d+)?)\b/g;
for (const f of swift)
  f.text.split('\n').forEach((line, i) => {
    if (/(\/\*|\/\/)\s*drawn\b/.test(line)) return;
    for (const m of line.matchAll(SWIFT))
      if (Number(m[2]) !== 0) problems.push(`${f.path}:${i + 1}: ${m[1].trim()} ${m[2]} is a bare number; use Space`);
  });
css.text.split('\n').forEach((line, i) => {
  if (/\/\*\s*drawn\b/.test(line) || /^\s*--space-/.test(line)) return;
  const m = line.match(/^\s*(margin|padding|gap|row-gap|column-gap)(-[a-z]+)?\s*:[^;]*?\b([1-9]\d*)px/);
  if (m) problems.push(`${css.path}:${i + 1}: ${m[1]}${m[2] ?? ''} ${m[3]}px; use var(--space-…)`);
});

if (!check) {
  for (const name of Object.keys(SPACE)) {
    const uses = sources.reduce((n, f) => n + (f.text.match(new RegExp(`SPACE\\.${name}\\b`, 'g'))?.length ?? 0), 0);
    console.log(`${name.padEnd(8)} ${String(SPACE[name as keyof typeof SPACE]).padStart(3)}  ${uses}`);
  }
  console.log();
}
if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'));
  process.exit(1);
}
console.log(
  `Spacing: ${Object.keys(SPACE).length} tokens, all multiples of 4, and every style on them (app, widgets, report, website).`,
);
