// Sprig's colors (the iPhone widgets' copy is targets/widget/Theme.swift): Clear sight. Hues from
// Okabe and Ito's set for color blindness, each darkened (or, in dark, lightened) until it also differs
// from the others in lightness. Color goes by family: pine left, amber right, heather
// bottle (and pumping and solids), rain pee, bark poop, iris diaper and potty, dusk sleep, tide care and play
// (tummy time, bath). Health, actions and a running timer are ink, and have no color of their own. Glyphs themselves are ink; the
// color is on what's behind them (a badge, a tile) and on charts.
// The family colors keep their woodland names; everything else is named for what it does.

export type Palette = {
  pine: string;
  amber: string;
  rain: string;
  bark: string;
  heather: string;
  /** Diaper and potty: the act, not what came of it (that's rain and bark). */
  iris: string;
  /** Sleep: a deep true blue (lighter in dark), kept clear of pee's sky blue and iris's violet. */
  dusk: string;
  /** Care and play (tummy time, bath): aqua, lighter than pine and rain so it isn't read as either. */
  tide: string;
  ink: string;
  /** Secondary text: ink at reduced strength, as SwiftUI's .secondary. */
  secondary: string;
  tertiary: string;
  paper: string;
  wash: string;
  hairline: string;
  /** Dims the screen behind the menu drawer. */
  scrim: string;
  /** How strongly a badge's color shows behind its ink glyph (two hex digits of alpha): see `badge`. */
  badgeAlpha: string;
  /** Midnight: no solid color blocks, so nothing lights a dark room (see `solid` in theme.tsx). */
  night: boolean;
};

export const light: Palette = {
  pine: '#007A5E',
  amber: '#B75905',
  rain: '#0066B3',
  bark: '#6E5540',
  heather: '#A8457F',
  iris: '#4E388A',
  dusk: '#1E40B8',
  tide: '#0096B4',
  ink: '#15181C',
  secondary: '#5E656D',
  tertiary: '#A3AAB2',
  paper: '#FFFFFF',
  wash: '#F2F3F4',
  hairline: '#DFE2E5',
  scrim: '#15181C59',
  badgeAlpha: '3D',
  night: false,
};

export const dark: Palette = {
  pine: '#2FC79B',
  amber: '#F59749',
  rain: '#5BB4F0',
  bark: '#C4A182',
  heather: '#EE8FC6',
  iris: '#CFBCFF',
  dusk: '#7088FF',
  tide: '#7FDDE6',
  ink: '#F1F3F5',
  secondary: '#A3AAB2',
  tertiary: '#5E656D',
  paper: '#111316',
  wash: '#1F2328',
  hairline: '#2F343A',
  scrim: '#000000A6',
  badgeAlpha: '59',
  night: false,
};

/**
 * For a dark room at night (Settings › Appearance › Midnight, and during the baby’s night): a black
 * background, so OLED pixels are off; warm text at about half the light of white, with much less blue
 * (white on black glares and halos, and short wavelengths matter most at night); every woodland color
 * dimmed and warmed but still itself, so each keeps its one meaning. The widgets and the Live
 * Activity follow it too.
 */
export const midnight: Palette = {
  pine: '#4FA585',
  amber: '#D88E57',
  rain: '#6F9FCB',
  bark: '#B09378',
  heather: '#C98AB0',
  iris: '#B7ABE0',
  dusk: '#6070B8',
  tide: '#70B0B8',
  ink: '#CDB896',
  secondary: '#968670',
  tertiary: '#6B5F4D',
  paper: '#000000',
  wash: '#16130F',
  hairline: '#2A241C',
  scrim: '#000000B3',
  badgeAlpha: '4D',
  night: true,
};

/** A soft fill in a woodland color, for controls and selected states (Theme.tint). */
export const tint = (hex: string, pressed = false) => hex + (pressed ? '3D' : '21');

/**
 * The circle behind an ink glyph (an entry row, a Shortcut, the + sheet), in its family's color. Stronger than
 * `tint`: with the glyph ink, the circle alone says what a thing is, and a `tint`-strength wash read as grey,
 * above all on a dark page.
 */
export const badge = (c: Palette, hex: string) => hex + c.badgeAlpha;

/** A color at `alpha` laid over `under`, as one opaque color: it looks the same as the see-through one, but hides
 *  what's drawn behind it (a chart's average line behind its quieter bars). */
export function over(hex: string, alpha: number, under: string): string {
  const a = parseInt(hex.slice(1, 7), 16);
  const b = parseInt(under.slice(1, 7), 16);
  const ch = (s: number) => Math.round(((a >> s) & 255) * alpha + ((b >> s) & 255) * (1 - alpha));
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`;
}

/** A color, see-through or not (`#RRGGBB` or `#RRGGBBAA`), as the one opaque color it shows on `under`: two shapes in
 *  it can then overlap where they meet, with no seam of the page between them and no doubled tint. */
export function opaque(hex: string, under: string): string {
  if (hex.length < 9) return hex;
  return over(hex.slice(0, 7), parseInt(hex.slice(7, 9), 16) / 255, under);
}

/**
 * A solid button or tile in a color: its fill, and the ink for what's on it. At Midnight a strong tint
 * with the color as ink, so no block of color lights a dark room.
 */
export const solid = (c: Palette, color: string) =>
  c.night ? { fill: tint(color, true), ink: color } : { fill: color, ink: c.paper };

/** A solid fill under a finger: the color a little deeper (at Midnight, its tint a little stronger). */
export function pressedSolid(c: Palette, color: string): string {
  if (c.night) return color + '55';
  const n = parseInt(color.slice(1, 7), 16);
  // Toward black by 14 %: deep enough to see under a thumb, not so deep it reads as another color.
  const k = 0.86;
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * k);
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Each baby's own color, for their mark (`BabyMark`: their initial on it) beside their name and their line on a
 * chart that compares twins: never a button, tile or badge, which keep their family's color. No green or orange, which
 * are the left and right sides (and sit beside a twin's name as "left next"); the defaults go in order (lilac, then
 * rose). The initial on the mark tells twins apart where color can't.
 *
 * Dusty shades, so a mark never reads as one of the families it sits beside (lilac as iris's diaper, rose as heather's
 * bottle, sand as bark's poop): in each palette every one is at least ΔE2000 15 from every family color and from the
 * others, keeps its name's hue, and holds its initial (3:1 on white in light; 6.5:1 and 5:1 on the page in dark and
 * Midnight). The names are stored and synced; only these shades may change.
 */
const BABY_HUES = {
  light: {
    lilac: '#8F85B9',
    rose: '#B77F8D',
    slate: '#36555A',
    sand: '#9A8A61',
  },
  dark: {
    lilac: '#A795AF',
    rose: '#FBD7DF',
    slate: '#8E9EA1',
    sand: '#E9DCBE',
  },
  midnight: {
    lilac: '#877595',
    rose: '#BA616E',
    slate: '#6B8084',
    sand: '#8B7C41',
  },
} as const;

export type BabyHue = keyof (typeof BABY_HUES)['light'];

/** A baby's color in this palette. */
export const babyHue = (c: Palette, hue: BabyHue): string =>
  BABY_HUES[c.night ? 'midnight' : c.paper === dark.paper ? 'dark' : 'light'][hue];

/**
 * A baby's face (src/features/babies/faceArt.ts): an illustration, so it keeps its own colors, in the order of
 * `FACE_PARTS` (src/data/face.ts). Skin and hair are true to life; backgrounds are deep and rich and outfits
 * bright (Bold), with a brighter copy for dark. At Midnight every one is dimmed (`faceTone`).
 */
export const FACE_ART = {
  skin: ['#FDE7D8', '#F6CFB0', '#E9B48B', '#D09264', '#A86B45', '#7A4A2E', '#55321F', '#D3A97C', '#8E5A3A'],
  hair: ['#231B17', '#4D3324', '#7D5030', '#B8622C', '#DCAA5C', '#F0D99E', '#D9935E', '#8C7B6B', '#F4ECDA'],
  outfit: [
    '#FFC2D4',
    '#9FF0CF',
    '#FFE066',
    '#A6D3FF',
    '#FFB98A',
    '#D6C7FF',
    '#FFFFFF',
    '#FF6B6B',
    '#7FB2FF',
    '#C8F08F',
    '#FFD166',
    '#FF8FC2',
    '#9DB4FF',
    '#FFF4D6',
  ],
  bg: {
    light: [
      '#4B3FD1',
      '#D6336C',
      '#0E8C74',
      '#E07A00',
      '#2E8B57',
      '#E04E2E',
      '#1F63D6',
      '#8E3BB8',
      '#C99700',
      '#0F8FA6',
      '#E0566F',
      '#6741D9',
      '#0B9C84',
      '#C2307A',
      '#3949C7',
      '#6E9E1A',
    ],
    dark: [
      '#6E63F0',
      '#F0507F',
      '#22B394',
      '#FF9A1F',
      '#3FB36F',
      '#FF6B47',
      '#3F82F0',
      '#AE5BD8',
      '#E8B51A',
      '#25AFC6',
      '#FF7088',
      '#8463F2',
      '#1FBFA3',
      '#E24C96',
      '#5B6BE8',
      '#8BBF2A',
    ],
  },
  /** Eyes, brows' base and the smile line. */
  feature: '#2A1F1A',
  mouth: '#7A2E34',
  tongue: '#F27C86',
  cheek: '#F27C86',
  white: '#FFFFFF',
  flower: '#FFD45E',
  leaf: '#5FA052',
  /** Mixed into skin for the nose and neck, and into hair for brows. */
  shadow: '#7A3E2A',
  freckle: '#5A2A14',
  black: '#000000',
  /** What Midnight mixes in after darkening: a little warmth, like the rest of Midnight. */
  midnightWarm: '#3A2410',
} as const;

/** Mixes two colors: `k` of the way from `a` to `b`. */
export function mixHex(a: string, b: string, k: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a),
    y = p(b);
  return `#${x
    .map((v, i) =>
      Math.round(v * (1 - k) + y[i] * k)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** A face's color at Midnight: darker and a touch warmer, so a face doesn't light a dark room. */
export const faceTone = (c: Palette, hex: string) =>
  c.night ? mixHex(mixHex(hex, FACE_ART.black, 0.26), FACE_ART.midnightWarm, 0.08) : hex;
