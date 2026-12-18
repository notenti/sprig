// Sprout, Sprig's character, as SVG layers on one 120 × 140 drawing: the app icon's sprig come to life (a seedling
// body, the icon's leaves and berries on top). `Sprout.tsx` stacks the layers and moves each one on its own (the
// leaves sway, the arms wave, the eyes blink), so every part that moves is its own document. Flat shapes, no outlines.
import { faceTone, light, SPROUT, type Palette } from '../../ui/palette';

/** The drawing's size, in its own units. */
export const ART = { w: 120, h: 140 };

/** Where each moving part turns or scales from, in the drawing's units. */
export const PIVOT = {
  /** The feet: a hop squashes and stretches the body from here. */
  ground: [60, 131],
  armL: [31, 104],
  armR: [89, 104],
  /** Where the stem leaves the head: the whole sprig sways from here. */
  stem: [60, 56],
  leafL: [60, 48],
  leafR: [62, 41],
  berries: [63, 36],
  /** The heel of the right foot, which taps. */
  footR: [63, 129],
  /** The eyes' line: blinks close toward it. */
  eyes: [60, 91],
  /** The middle of the body: a flip in the air turns around it. */
  middle: [60, 92],
  /** Where a sleeper's z's start (by the top of the head), and where they drift to as they fade. */
  zFrom: [80, 58],
  zTo: [104, 18],
} as const;

export type SproutLayers = Record<
  | 'shadow'
  | 'footL'
  | 'footR'
  | 'body'
  | 'armL'
  | 'armR'
  | 'stem'
  | 'leafL'
  | 'leafR'
  | 'berries'
  | 'eyesOpen'
  | 'eyesHappy'
  | 'eyesShut'
  | 'mouthSmile'
  | 'mouthOpen'
  | 'mouthSleep'
  | 'mouthFlat'
  | 'mouthYawn'
  /** A sleeper's z, on its own 10 × 10 drawing (not the whole one): Sprout floats a few up when it's asleep. */
  | 'z',
  string
>;

/** A leaf: a lens from one point to another, `w` wide at its middle. */
const lens = (x0: number, y0: number, x1: number, y1: number, w: number) => {
  const [mx, my, dx, dy] = [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0];
  const l = Math.hypot(dx, dy);
  const [nx, ny] = [(-dy / l) * w, (dx / l) * w];
  const f = (n: number) => +n.toFixed(2);
  return `M${x0} ${y0}Q${f(mx + nx)} ${f(my + ny)} ${x1} ${y1}Q${f(mx - nx)} ${f(my - ny)} ${x0} ${y0}Z`;
};

const doc = (inner: string) => `<svg viewBox="0 0 ${ART.w} ${ART.h}">${inner}</svg>`;

/** Sprout's layers in this palette (light, dark or Midnight, which darkens and warms it all). */
export function sproutLayers(c: Palette): SproutLayers {
  const t = (h: string) => faceTone(c, h);
  const body = t(SPROUT.body);
  const leaf = t(c.paper === light.paper ? SPROUT.leaf.light : SPROUT.leaf.dark);
  const ink = t(SPROUT.ink);
  const cheek = t(SPROUT.cheek);
  const shine = t(SPROUT.shine);
  const eyes = (one: (x: number) => string) => doc([50, 70].map(one).join(''));
  const line = (d: string, w = 2.4) =>
    `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return {
    shadow: doc(`<ellipse cx="60" cy="133" rx="26" ry="3.2" fill="${c.ink}" opacity="0.1"/>`),
    footL: doc(`<ellipse cx="50" cy="129" rx="7" ry="3.6" fill="${leaf}"/>`),
    footR: doc(`<ellipse cx="70" cy="129" rx="7" ry="3.6" fill="${leaf}"/>`),
    body: doc(
      `<path d="M60 54C84 54 92 76 92 98C92 119 78 128 60 128C42 128 28 119 28 98C28 76 36 54 60 54Z" fill="${body}"/>` +
        `<circle cx="43" cy="100" r="4.5" fill="${cheek}" opacity="0.7"/><circle cx="77" cy="100" r="4.5" fill="${cheek}" opacity="0.7"/>`,
    ),
    armL: doc(`<path d="${lens(31, 104, 16, 110, 4.6)}" fill="${leaf}"/>`),
    armR: doc(`<path d="${lens(89, 104, 104, 110, 4.6)}" fill="${leaf}"/>`),
    stem: doc(`<path d="M60 56Q59 44 63 33" fill="none" stroke="${leaf}" stroke-width="3.4" stroke-linecap="round"/>`),
    leafL: doc(`<path d="${lens(60, 48, 40, 38, 6)}" fill="${leaf}"/>`),
    leafR: doc(`<path d="${lens(62, 41, 81, 31, 6)}" fill="${leaf}"/>`),
    berries: doc(
      `<g fill="${t(SPROUT.berry)}"><circle cx="58.5" cy="30" r="5.2"/><circle cx="67.5" cy="29" r="5.2"/><circle cx="63" cy="23" r="5.2"/></g>`,
    ),
    eyesOpen: eyes(
      (x) =>
        `<ellipse cx="${x}" cy="91" rx="3.4" ry="4.4" fill="${ink}"/><circle cx="${x + 1.1}" cy="89.4" r="1.2" fill="${shine}"/>`,
    ),
    eyesHappy: eyes((x) => line(`M${x - 4} 93Q${x} 86 ${x + 4} 93`, 2.6)),
    eyesShut: eyes((x) => line(`M${x - 4} 90Q${x} 94.5 ${x + 4} 90`)),
    mouthSmile: doc(line('M55 100Q60 105 65 100', 2.3)),
    mouthOpen: doc(
      `<path d="M53.5 99Q60 110 66.5 99Z" fill="${ink}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>`,
    ),
    mouthSleep: doc(`<ellipse cx="60" cy="101" rx="2" ry="1.6" fill="${ink}"/>`),
    mouthFlat: doc(line('M56 101Q60 103 64 101', 2.3)),
    z: `<svg viewBox="0 0 10 10"><path d="M2.2 2.4H7.8L2.2 7.6H7.8" fill="none" stroke="${c.ink}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    mouthYawn: doc(
      `<ellipse cx="60" cy="103" rx="4.6" ry="6" fill="${ink}"/><ellipse cx="60" cy="106.5" rx="2.8" ry="2" fill="${cheek}"/>`,
    ),
  };
}
