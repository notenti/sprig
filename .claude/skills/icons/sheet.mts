// A contact sheet of Sprig's glyphs, for looking at them before they ship:
//
//   node .claude/skills/icons/sheet.mts [out.html] [glyph ...]
//
// Every glyph (or only the ones named) at 13, 16, 24 and 32 pt, outline and filled, on light and
// dark, in a row with its neighbours. The page measures each glyph's ink in the browser and flags
// any that sit off center or spill out of the 20-point live area.
import fs from 'node:fs';
import path from 'node:path';
import { GLYPH_NAMES, glyphSvg, type Glyph } from '../../../apps/mobile/src/ui/glyphs.ts';

const [out = 'glyph-sheet.html', ...only] = process.argv.slice(2);
const names = only.length ? (only as Glyph[]) : GLYPH_NAMES;
const unknown = names.filter((n) => !GLYPH_NAMES.includes(n));
if (unknown.length) {
  console.error(`Not glyphs: ${unknown.join(', ')}`);
  process.exit(1);
}

// palette.ts ink and paper, light and dark.
const LIGHT = { ink: '#2F2D29', paper: '#FFFFFF' };
const DARK = { ink: '#ECE9E1', paper: '#151515' };
const SIZES = [13, 16, 24, 32];

const cell = (name: Glyph, size: number, dark: boolean, filled = false) =>
  glyphSvg(name, dark ? DARK.ink : LIGHT.ink, { size, dark, filled });

const rows = names
  .map(
    (n) => `<tr data-glyph="${n}">
  <th>${n}<small class="flag"></small></th>
  ${SIZES.map((s) => `<td>${cell(n, s, false)}</td>`).join('')}
  <td>${cell(n, 24, false, true)}</td>
  <td class="dark">${SIZES.map((s) => cell(n, s, true)).join('')}</td>
  <td class="measure">${cell(n, 240, false)}</td>
</tr>`,
  )
  .join('\n');

const strip = names.map((n) => cell(n, 20, false)).join('');

const html = `<!doctype html><meta charset="utf-8"><title>Sprig glyphs</title>
<style>
body{font:14px system-ui;margin:24px;color:${LIGHT.ink}}
table{border-collapse:collapse}
th{text-align:left;font-weight:500;padding:8px 16px 8px 0;white-space:nowrap}
th small{display:block;font-weight:400;color:#B3261E}
td{padding:8px 12px;border-top:1px solid #eee;vertical-align:middle}
td svg{display:inline-block;vertical-align:middle;margin-right:10px}
td.dark{background:${DARK.paper}}
td.measure{display:none}
.strip{display:flex;flex-wrap:wrap;gap:14px;padding:12px 0 24px}
</style>
<h1>Sprig glyphs</h1>
<p>All together at 20 pt: they should read as one family.</p>
<div class="strip">${strip}</div>
<table><tr><th></th>${SIZES.map((s) => `<th>${s}</th>`).join('')}<th>filled</th><th>dark, ${SIZES.join(' / ')}</th></tr>
${rows}</table>
<script>
// Ink measured on the 24 grid: the center should be (12, 12) within half a point, and the ink inside
// the 20 circle (round shapes) or the 18 square (boxy ones), plus half a line.
for (const tr of document.querySelectorAll('tr[data-glyph]')) {
  const svg = tr.querySelector('td.measure svg');
  tr.querySelector('td.measure').style.display = 'block';
  const b = svg.getBBox();
  tr.querySelector('td.measure').style.display = '';
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2, notes = [];
  if (Math.abs(cx - 12) > 0.5 || Math.abs(cy - 12) > 0.5) notes.push('off center by ' + (cx - 12).toFixed(2) + ', ' + (cy - 12).toFixed(2));
  if (b.x < 1.9 || b.y < 1.9 || b.x + b.width > 22.1 || b.y + b.height > 22.1) notes.push('outside the live area');
  tr.querySelector('.flag').textContent = notes.join('; ');
}
</script>`;

fs.writeFileSync(out, html);
console.log(`Wrote ${path.resolve(out)} (${names.length} glyphs).`);
