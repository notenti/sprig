// Sprig's colors (the iPhone widgets' copy is targets/widget/Theme.swift): Clear sight. Hues from
// Okabe and Ito's set for color blindness, each darkened (or, in dark, lightened) until it also differs
// from the others in lightness. Color goes by family: pine left, amber right, heather
// bottle (and pumping and solids), rain pee, bark poop, iris diaper and potty, dusk sleep, tide care and play
// (tummy time, bath). Health, actions (moss) and a running timer (berry) are ink. Glyphs themselves are ink; the
// color is on what's behind them (a badge, a tile) and on charts.
// The names stay from the woodland palette so every screen keeps its meaning.

export type Palette = {
  moss: string;
  pine: string;
  amber: string;
  berry: string;
  rain: string;
  bark: string;
  heather: string;
  /** Diaper and potty: the act, not what came of it (that's rain and bark). */
  iris: string;
  /** Sleep: night navy. */
  dusk: string;
  /** Care and play (tummy time, bath): teal. */
  tide: string;
  clay: string;
  ink: string;
  /** Secondary text: ink at reduced strength, as SwiftUI's .secondary. */
  secondary: string;
  tertiary: string;
  stone: string;
  paper: string;
  wash: string;
  hairline: string;
  /** Dims the screen behind the menu drawer. */
  scrim: string;
  /** Midnight: no solid color blocks, so nothing lights a dark room (see `solid` in theme.tsx). */
  night: boolean;
};

export const light: Palette = {
  moss: '#15181C',
  pine: '#007A5E',
  amber: '#B75905',
  berry: '#15181C',
  rain: '#0066B3',
  bark: '#6E5540',
  heather: '#A8457F',
  iris: '#4E388A',
  dusk: '#0F3D66',
  tide: '#00606A',
  clay: '#15181C',
  ink: '#15181C',
  secondary: '#5E656D',
  tertiary: '#A3AAB2',
  stone: '#A3AAB2',
  paper: '#FFFFFF',
  wash: '#F2F3F4',
  hairline: '#DFE2E5',
  scrim: '#15181C59',
  night: false,
};

export const dark: Palette = {
  moss: '#F1F3F5',
  pine: '#2FC79B',
  amber: '#F59749',
  berry: '#F1F3F5',
  rain: '#5BB4F0',
  bark: '#C4A182',
  heather: '#EE8FC6',
  iris: '#CFBCFF',
  dusk: '#6670FF',
  tide: '#2D8AB2',
  clay: '#F1F3F5',
  ink: '#F1F3F5',
  secondary: '#A3AAB2',
  tertiary: '#5E656D',
  stone: '#5E656D',
  paper: '#111316',
  wash: '#1F2328',
  hairline: '#2F343A',
  scrim: '#000000A6',
  night: false,
};

/**
 * For a dark room at night (Settings › Display › Appearance › Midnight, and 10 PM to 6 AM): a black
 * background, so OLED pixels are off; warm text at about half the light of white, with much less blue
 * (white on black glares and halos, and short wavelengths matter most at night); every woodland color
 * dimmed and warmed but still itself, so each keeps its one meaning. The widgets and the Live
 * Activity follow it too.
 */
export const midnight: Palette = {
  moss: '#CDB896',
  pine: '#4FA585',
  amber: '#D88E57',
  berry: '#CDB896',
  rain: '#6F9FCB',
  bark: '#B09378',
  heather: '#C98AB0',
  iris: '#B7ABE0',
  dusk: '#8C90D8',
  tide: '#5A9FB3',
  clay: '#CDB896',
  ink: '#CDB896',
  secondary: '#968670',
  tertiary: '#6B5F4D',
  stone: '#6B5F4D',
  paper: '#000000',
  wash: '#16130F',
  hairline: '#2A241C',
  scrim: '#000000B3',
  night: true,
};

/** A soft fill in a woodland color, for controls and selected states (Theme.tint). */
export const tint = (hex: string, pressed = false) => hex + (pressed ? '3D' : '21');

/** A color at `alpha` laid over `under`, as one opaque color: it looks the same as the see-through one, but hides
 *  what's drawn behind it (a chart's average line behind its quieter bars). */
export function over(hex: string, alpha: number, under: string): string {
  const a = parseInt(hex.slice(1, 7), 16);
  const b = parseInt(under.slice(1, 7), 16);
  const ch = (s: number) => Math.round(((a >> s) & 255) * alpha + ((b >> s) & 255) * (1 - alpha));
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`;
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
