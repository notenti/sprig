// The two sides drawn as the nursing glyph's two cups, as an SVG string, so the app (SvgXml) and the
// Android widget (SvgWidget) draw the same thing: left cup on the left, right cup on the right, each
// filled from the bottom by its share of the feed (the longer side is full). A side with no time is
// a pale outline. Drawn on the glyphs' 24-point grid from the `nursing` glyph in glyphs.ts.
import type { Side } from '../data/schema';
import { GLYPH_PATHS, strokeFor } from './glyphs';

const [leftCup, rightCup, leftStrap, rightStrap] = GLYPH_PATHS.nursing;
const CUP: Record<Side, string> = { left: leftCup.d, right: rightCup.d };
const STRAP: Record<Side, string> = { left: leftStrap.d, right: rightStrap.d };
/** A cup's top and bottom, for filling it from the bottom. */
const TOP = 9.6;
const BOTTOM = 19.4;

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
    const cup = CUP[side];
    const color = tint ?? colors[side];
    const empty = value <= 0;
    if (!empty) {
      const fillTop = BOTTOM - (BOTTOM - TOP) * (value / most);
      parts.push(
        `<clipPath id="h${side}"><path d="${cup}"/></clipPath>`,
        `<path d="${cup}" fill="${color}" fill-opacity="0.22"/>`,
        `<rect x="0" y="${fillTop.toFixed(2)}" width="24" height="${(24 - fillTop).toFixed(2)}" fill="${color}" fill-opacity="${strong}" clip-path="url(#h${side})"/>`,
      );
    }
    const line = `fill="none" stroke="${color}" stroke-opacity="${empty ? 0.45 : strong}" stroke-width="${strokeFor(size)}" stroke-linecap="round" stroke-linejoin="round"`;
    parts.push(`<path d="${cup}" ${line}/>`, `<path d="${STRAP[side]}" ${line}/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">${parts.join('')}</svg>`;
}

/** One side, as in "start on this side". */
export const sideHeartSvg = (side: Side, colors: { left: string; right: string }, tint?: string, size = 16) =>
  heartSvg(side === 'left' ? 1 : 0, side === 'right' ? 1 : 0, colors, tint, size);
