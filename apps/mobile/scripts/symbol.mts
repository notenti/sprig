// A Sprig glyph as a custom SF Symbol (an Xcode .symbolset), for the system surfaces that draw only
// symbol images: the iPhone's Control Center controls. Used by glyphs.mts.
//
// A symbol is filled outlines, not strokes, so each line is outlined here: the glyph's paths are
// sampled into polylines, and each polyline drawn as filled pieces (a quad per segment, a circle at
// every end and corner, a wedge at every gentle bend), all wound the same way. Under SVG's nonzero
// fill rule overlapping pieces paint as one shape, so no boolean union is needed. Parts that are
// always solid (play, pause) also fill their own outline. The line is the regular one, strokeFor(24).
import { glyphParts, strokeFor, type Glyph } from '../src/ui/glyphs.ts';

type Pt = [number, number];

/** How finely curves are sampled, in grid units: a hair at Control Center's size. */
const STEP = 0.4;

/** Points along an SVG path, one polyline per subpath, with whether it closes. */
export function flatten(d: string): { points: Pt[]; closed: boolean }[] {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
  const out: { points: Pt[]; closed: boolean }[] = [];
  let i = 0;
  let cmd = '';
  let cur: Pt = [0, 0];
  let start: Pt = [0, 0];
  let lastCtrl: Pt | null = null;
  let points: Pt[] = [];
  const num = () => parseFloat(tokens[i++]);
  // Arc flags must be separated ("0 0 1"), as every path in glyphs.ts writes them.
  const flag = () => num() !== 0;
  const push = (p: Pt) => points.push(p);
  const end = (closed: boolean) => {
    if (points.length > 1) out.push({ points, closed });
    points = [];
  };
  const cubic = (p0: Pt, p1: Pt, p2: Pt, p3: Pt) => {
    const len =
      Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) +
      Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) +
      Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
    const n = Math.max(2, Math.ceil(len / STEP));
    for (let k = 1; k <= n; k++) {
      const t = k / n,
        u = 1 - t;
      push([
        u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
      ]);
    }
  };
  const line = (p: Pt) => {
    const n = Math.max(1, Math.ceil(Math.hypot(p[0] - cur[0], p[1] - cur[1]) / 4));
    for (let k = 1; k <= n; k++) push([cur[0] + ((p[0] - cur[0]) * k) / n, cur[1] + ((p[1] - cur[1]) * k) / n]);
  };
  // SVG arc, endpoint form to center form (SVG 1.1 implementation notes, F.6.5), then sampled.
  const arc = (rx: number, ry: number, phiDeg: number, large: boolean, sweep: boolean, p: Pt) => {
    if (rx === 0 || ry === 0) return line(p);
    const phi = (phiDeg * Math.PI) / 180,
      cos = Math.cos(phi),
      sin = Math.sin(phi);
    const dx = (cur[0] - p[0]) / 2,
      dy = (cur[1] - p[1]) / 2;
    const x1 = cos * dx + sin * dy,
      y1 = -sin * dx + cos * dy;
    rx = Math.abs(rx);
    ry = Math.abs(ry);
    const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
    if (lambda > 1) {
      rx *= Math.sqrt(lambda);
      ry *= Math.sqrt(lambda);
    }
    const num2 = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
    const co = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num2 / (rx * rx * y1 * y1 + ry * ry * x1 * x1)));
    const cx1 = (co * rx * y1) / ry,
      cy1 = (-co * ry * x1) / rx;
    const cx = cos * cx1 - sin * cy1 + (cur[0] + p[0]) / 2,
      cy = sin * cx1 + cos * cy1 + (cur[1] + p[1]) / 2;
    const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const t1 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
    let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
    if (!sweep && dt > 0) dt -= 2 * Math.PI;
    if (sweep && dt < 0) dt += 2 * Math.PI;
    const n = Math.max(2, Math.ceil((Math.abs(dt) * Math.max(rx, ry)) / STEP));
    for (let k = 1; k <= n; k++) {
      const t = t1 + (dt * k) / n;
      const ex = rx * Math.cos(t),
        ey = ry * Math.sin(t);
      push(k === n ? p : [cos * ex - sin * ey + cx, sin * ex + cos * ey + cy]);
    }
  };

  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    const at = (x: number, y: number): Pt => (rel ? [cur[0] + x, cur[1] + y] : [x, y]);
    switch (cmd.toUpperCase()) {
      case 'M': {
        end(false);
        cur = start = at(num(), num());
        push(cur);
        cmd = rel ? 'l' : 'L'; // further pairs are lines
        lastCtrl = null;
        break;
      }
      case 'L': {
        const p = at(num(), num());
        line(p);
        cur = p;
        lastCtrl = null;
        break;
      }
      case 'H': {
        const x = num();
        const p: Pt = [rel ? cur[0] + x : x, cur[1]];
        line(p);
        cur = p;
        lastCtrl = null;
        break;
      }
      case 'V': {
        const y = num();
        const p: Pt = [cur[0], rel ? cur[1] + y : y];
        line(p);
        cur = p;
        lastCtrl = null;
        break;
      }
      case 'C': {
        const c1 = at(num(), num()),
          c2 = at(num(), num()),
          p = at(num(), num());
        cubic(cur, c1, c2, p);
        lastCtrl = c2;
        cur = p;
        break;
      }
      case 'S': {
        const c1: Pt = lastCtrl ? [2 * cur[0] - lastCtrl[0], 2 * cur[1] - lastCtrl[1]] : cur;
        const c2 = at(num(), num()),
          p = at(num(), num());
        cubic(cur, c1, c2, p);
        lastCtrl = c2;
        cur = p;
        break;
      }
      case 'Q': {
        const q = at(num(), num()),
          p = at(num(), num());
        cubic(
          cur,
          [cur[0] + (2 / 3) * (q[0] - cur[0]), cur[1] + (2 / 3) * (q[1] - cur[1])],
          [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])],
          p,
        );
        lastCtrl = null;
        cur = p;
        break;
      }
      case 'A': {
        const rx = num(),
          ry = num(),
          phi = num(),
          large = flag(),
          sweep = flag(),
          p = at(num(), num());
        arc(rx, ry, phi, large, sweep, p);
        cur = p;
        lastCtrl = null;
        break;
      }
      case 'Z': {
        if (Math.hypot(cur[0] - start[0], cur[1] - start[1]) > 1e-6) line(start);
        cur = start;
        end(true);
        push(cur); // a path may continue from the closed point
        lastCtrl = null;
        break;
      }
      default:
        throw new Error(`symbol.mts: unsupported path command ${cmd} in ${d}`);
    }
  }
  end(false);
  return out;
}

const area = (poly: Pt[]) =>
  poly.reduce((a, p, k) => {
    const q = poly[(k + 1) % poly.length];
    return a + p[0] * q[1] - q[0] * p[1];
  }, 0) / 2;
/** One winding for every piece, so overlaps add up under nonzero instead of cancelling. */
const wound = (poly: Pt[]) => (area(poly) < 0 ? [...poly].reverse() : poly);

/** A circle as a 24-gon: within a hundredth of its radius of round. */
const circle = ([x, y]: Pt, r: number): Pt[] =>
  Array.from(
    { length: 24 },
    (_, k) => [x + r * Math.cos((k * Math.PI) / 12), y + r * Math.sin((k * Math.PI) / 12)] as Pt,
  );

/** A polyline outlined at width `w`, round caps and joins, as filled pieces. */
function outline(points: Pt[], closed: boolean, w: number): Pt[][] {
  const r = w / 2;
  const pts = points.filter((p, k) => k === 0 || Math.hypot(p[0] - points[k - 1][0], p[1] - points[k - 1][1]) > 1e-4);
  if (closed && pts.length > 2 && Math.hypot(pts[0][0] - pts.at(-1)![0], pts[0][1] - pts.at(-1)![1]) < 1e-4) pts.pop();
  const n = pts.length;
  const segs = closed ? n : n - 1;
  const pieces: Pt[][] = [];
  const normal = (a: Pt, b: Pt): Pt => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [((a[1] - b[1]) / l) * r, ((b[0] - a[0]) / l) * r];
  };
  for (let k = 0; k < segs; k++) {
    const a = pts[k],
      b = pts[(k + 1) % n],
      m = normal(a, b);
    pieces.push([
      [a[0] + m[0], a[1] + m[1]],
      [b[0] + m[0], b[1] + m[1]],
      [b[0] - m[0], b[1] - m[1]],
      [a[0] - m[0], a[1] - m[1]],
    ]);
  }
  for (let k = 0; k < n; k++) {
    const p = pts[k];
    const isEnd = !closed && (k === 0 || k === n - 1);
    if (isEnd) {
      pieces.push(circle(p, r));
      continue;
    }
    const prev = pts[(k - 1 + n) % n],
      next = pts[(k + 1) % n];
    const m1 = normal(prev, p),
      m2 = normal(p, next);
    const turn = Math.abs(Math.atan2(m1[0] * m2[1] - m1[1] * m2[0], m1[0] * m2[0] + m1[1] * m2[1]));
    if (turn > Math.PI / 9) pieces.push(circle(p, r));
    else if (turn > 1e-6) {
      // A gentle bend: the two wedges between the segments' ends, either side of the line.
      pieces.push([p, [p[0] + m1[0], p[1] + m1[1]], [p[0] + m2[0], p[1] + m2[1]]]);
      pieces.push([p, [p[0] - m1[0], p[1] - m1[1]], [p[0] - m2[0], p[1] - m2[1]]]);
    }
  }
  return pieces;
}

/** A glyph's filled pieces in grid units (24 × 24), all parts in one color. */
export function glyphPieces(name: Glyph): Pt[][] {
  const w = strokeFor(24);
  return glyphParts(name, 24).flatMap((part) =>
    flatten(part.d).flatMap(({ points, closed }) => [
      ...outline(points, closed, w),
      ...(part.fill === 'always' && closed ? [points] : []),
    ]),
  );
}

// The template, as SF Symbols writes it (v3): an artboard of 3300 × 2200 points at a 100 pt font,
// guides for each scale's baseline and cap line, and the symbol drawn at the small scale in three
// weights, which Xcode interpolates (ours are the same drawing: a glyph has one line weight).
const BASELINE = { S: 696, M: 1126, L: 1556 } as const;
const CAP = 70.459; // SF Pro's cap height at 100 pt
/** Grid units to template points: the glyph's 20-point live area spans 1.2 × the cap height, as SF
 * Symbols' round symbols (circle) do, so it sits beside text and the system's own symbols. */
const SCALE = (1.2 * CAP) / 20;
const COLUMNS = { Ultralight: 559, Regular: 1347, Black: 2135 } as const;

const fmt = (v: number) => (Math.round(v * 100) / 100).toString();

/** The .svg inside a glyph's .symbolset. */
export function symbolSvg(name: Glyph): string {
  const pieces = glyphPieces(name).map(wound);
  const d = pieces
    .map((poly) => 'M' + poly.map(([x, y]) => `${fmt(x * SCALE)} ${fmt((y - 12) * SCALE)}`).join('L') + 'Z')
    .join('');
  const width = 24 * SCALE;
  const mid = BASELINE.S - CAP / 2; // the glyph's center sits on the middle of the cap height
  const guide = (id: string, y: number) =>
    `  <line id="${id}" style="fill:none;stroke:#27AAE1;opacity:1;stroke-width:0.5;" x1="263" x2="3036" y1="${fmt(y)}" y2="${fmt(y)}"/>\n`;
  const margins = Object.entries(COLUMNS)
    .map(
      ([weight, x]) =>
        `  <line id="left-margin-${weight}-S" style="fill:none;stroke:#00AEEF;stroke-width:0.5;opacity:1.0;" x1="${x}" x2="${x}" y1="600.785" y2="720.121"/>\n` +
        `  <line id="right-margin-${weight}-S" style="fill:none;stroke:#00AEEF;stroke-width:0.5;opacity:1.0;" x1="${fmt(x + width)}" x2="${fmt(x + width)}" y1="600.785" y2="720.121"/>\n`,
    )
    .join('');
  const symbols = Object.entries(COLUMNS)
    .map(
      ([weight, x]) =>
        `  <g id="${weight}-S" transform="matrix(1 0 0 1 ${x} ${fmt(mid)})">\n   <path d="${d}"/>\n  </g>\n`,
    )
    .join('');
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n' +
    '<svg version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="3300" height="2200">\n' +
    `<!-- Generated by scripts/glyphs.mts from the ${name} glyph in src/ui/glyphs.ts. Don't edit. -->\n` +
    ' <g id="Notes">\n' +
    '  <rect height="2200" id="artboard" style="fill:white;opacity:1" width="3300" x="0" y="0"/>\n' +
    '  <text id="template-version" style="stroke:none;fill:black;font-family:sans-serif;font-size:13;" transform="matrix(1 0 0 1 3036 1933)">Template v.3.0</text>\n' +
    ' </g>\n' +
    ' <g id="Guides">\n' +
    (['S', 'M', 'L'] as const)
      .map((s) => guide(`Baseline-${s}`, BASELINE[s]) + guide(`Capline-${s}`, BASELINE[s] - CAP))
      .join('') +
    margins +
    ' </g>\n' +
    ' <g id="Symbols">\n' +
    symbols +
    ' </g>\n' +
    '</svg>\n'
  );
}
