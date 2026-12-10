// The two sides drawn as a split heart, as an SVG string, so the app (SvgXml) and the Android widget
// (SvgWidget) draw the same thing: left half on the left, right half on the right, each filled from
// the bottom by its share of the feed (the longer side is full). A side with no time is a pale
// outline. Drawn on the glyphs' 24-point grid; the plain heart is the `feed` glyph in glyphs.ts.
import type { Side } from '../data/schema';
import { GLYPH_PATHS, strokeFor } from './glyphs';

const HALF: Record<Side, string> = { left: GLYPH_PATHS.feed[0].d, right: GLYPH_PATHS.feed[1].d };
/** The heart's top and bottom, for filling a half from the bottom. */
const TOP = 4.32;
const BOTTOM = 19.68;

/**
 * @param colors each side's color (hex), or one `tint` for both, for use on a solid button.
 * @param size the size it's drawn at, in points, for the line weight.
 */
export function heartSvg(
  left: number,
  right: number,
  colors: { left: string; right: string },
  tint?: string,
  size = 16,
): string {
  const most = Math.max(left, right, 0.0001);
  const strong = tint ? 0.85 : 1;
  const parts: string[] = [];
  for (const [side, value] of [['left', left], ['right', right]] as const) {
    const half = HALF[side];
    const color = tint ?? colors[side];
    const empty = value <= 0;
    if (!empty) {
      const fillTop = BOTTOM - (BOTTOM - TOP) * (value / most);
      parts.push(
        `<clipPath id="h${side}"><path d="${half}"/></clipPath>`,
        `<path d="${half}" fill="${color}" fill-opacity="0.22"/>`,
        `<rect x="0" y="${fillTop.toFixed(2)}" width="24" height="${(24 - fillTop).toFixed(2)}" fill="${color}" fill-opacity="${strong}" clip-path="url(#h${side})"/>`,
      );
    }
    parts.push(
      `<path d="${half}" fill="none" stroke="${color}" stroke-opacity="${empty ? 0.45 : strong}" stroke-width="${strokeFor(size)}" stroke-linejoin="round"/>`,
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">${parts.join('')}</svg>`;
}

/** One side, as in "start on this side". */
export const sideHeartSvg = (side: Side, colors: { left: string; right: string }, tint?: string, size = 16) =>
  heartSvg(side === 'left' ? 1 : 0, side === 'right' ? 1 : 0, colors, tint, size);
