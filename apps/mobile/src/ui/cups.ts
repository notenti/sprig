// The two sides drawn as a bra, as an SVG string, so the app (SvgXml) and the Android widget
// (SvgWidget) draw the same thing. Port of `Cups` in Shared/Theme.swift: left cup on the left,
// right on the right, each filled from the bottom by its share of the feed (the longer side is
// full). A side with no time is a pale outline. Drawn on a 39 × 20 grid.
import type { Side } from '../data/schema';

export const CUPS_ASPECT = 39 / 20;

type P = [number, number];

function cupPath(side: Side) {
  const mirror = side === 'right';
  const q = ([x, y]: P) => `${((mirror ? 20 - x : x) + (mirror ? 19 : 0)).toFixed(2)} ${y}`;
  const cup =
    `M${q([3, 4.5])}` +
    `C${q([8, 6.5])} ${q([14, 9])} ${q([19, 11])}` +
    `C${q([17.5, 16])} ${q([14, 18.5])} ${q([10, 18.5])}` +
    `C${q([5, 18.5])} ${q([1.8, 14.5])} ${q([1.8, 9.5])}` +
    `C${q([1.8, 7.4])} ${q([2.3, 5.8])} ${q([3, 4.5])}Z`;
  const strap = `M${q([3, 4.6])}L${q([3.8, 0.6])}`;
  return { cup, strap };
}

/**
 * @param colors each side's color (hex), or one `tint` for both, for use on a solid button.
 */
export function cupsSvg(
  left: number,
  right: number,
  colors: { left: string; right: string },
  tint?: string,
): string {
  const top = Math.max(left, right, 0.0001);
  const strong = tint ? 0.85 : 1;
  const parts: string[] = [];
  for (const [side, value] of [['left', left], ['right', right]] as const) {
    const { cup, strap } = cupPath(side);
    const color = tint ?? colors[side];
    const empty = value <= 0;
    const edgeOpacity = empty ? 0.45 : strong;
    if (!empty) {
      const fillTop = 18.5 - 14 * (value / top);
      parts.push(
        `<clipPath id="c${side}"><path d="${cup}"/></clipPath>`,
        `<path d="${cup}" fill="${color}" fill-opacity="0.22"/>`,
        `<rect x="0" y="${fillTop.toFixed(2)}" width="39" height="${(20 - fillTop).toFixed(2)}" fill="${color}" fill-opacity="${strong}" clip-path="url(#c${side})"/>`,
      );
    }
    parts.push(
      `<path d="${cup}" fill="none" stroke="${color}" stroke-opacity="${edgeOpacity}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<path d="${strap}" fill="none" stroke="${color}" stroke-opacity="${edgeOpacity}" stroke-width="1.3" stroke-linecap="round"/>`,
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 39 20" width="39" height="20">${parts.join('')}</svg>`;
}

/** One side, as in "start on this side". */
export const sideCupsSvg = (side: Side, colors: { left: string; right: string }, tint?: string) =>
  cupsSvg(side === 'left' ? 1 : 0, side === 'right' ? 1 : 0, colors, tint);
