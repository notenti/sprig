// Colors, type and glyphs. Everything visual comes from here (CLAUDE.md design rules).
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  AppState,
  Platform,
  Text as RNText,
  useColorScheme,
  useWindowDimensions,
  type TextProps,
  type TextStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { EventKind, PoopColor, Side } from '../data/schema';
import { glyphParts, strokeFor, type Glyph } from './glyphs';
import { getSettings, subscribeSettings } from '../data/settings';
import { isMidnight, nextNightChange } from './midnight';
import { nightHours, subscribeNightHours } from '../data/night';
import { dark, light, midnight, solid as solidOf, type Palette } from './palette';
import { SPACE } from './space';

// MARK: Midnight

// Whether the app is in Midnight now: rechecked at the next start or end of its hours, when the
// settings change and when the app comes back.
let midnightNow = isMidnight(getSettings(), new Date());
const nightListeners = new Set<() => void>();
let nightTimer: ReturnType<typeof setTimeout> | undefined;
let nightStops: (() => void)[] = [];

function checkNight() {
  const now = new Date();
  const s = getSettings();
  const next = isMidnight(s, now);
  clearTimeout(nightTimer);
  const night = nightHours();
  nightTimer = setTimeout(checkNight, nextNightChange(now, night.from, night.until).getTime() - now.getTime() + 1000);
  if (next === midnightNow) return;
  midnightNow = next;
  nightListeners.forEach((l) => l());
}

/** Calls `listener` whenever Midnight starts or ends. */
export function subscribeNight(listener: () => void) {
  nightListeners.add(listener);
  if (nightListeners.size === 1) {
    checkNight();
    const app = AppState.addEventListener('change', (st) => st === 'active' && checkNight());
    const settings = subscribeSettings(checkNight);
    const hours = subscribeNightHours(checkNight);
    nightStops = [() => app.remove(), () => void settings(), hours];
  }
  return () => {
    nightListeners.delete(listener);
    if (nightListeners.size === 0) {
      clearTimeout(nightTimer);
      nightStops.forEach((stop) => stop());
    }
  };
}

/** Whether the app is in Midnight: chosen in Settings › Appearance, or during the baby's night unless Appearance is
 * Light (or Midnight during the night is off). */
export function useMidnight(): boolean {
  const now = useSyncExternalStore(subscribeNight, () => midnightNow);
  return useContext(AlwaysMidnight) || now;
}

const AlwaysMidnight = createContext(false);

/** Draws what's inside in Midnight whatever Appearance says (the bedside screen). */
export function MidnightScope({ children }: { children: ReactNode }) {
  return <AlwaysMidnight.Provider value>{children}</AlwaysMidnight.Provider>;
}

type Level = 'page' | 'raised' | 'ground';
const Level = createContext<Level>('page');

/** The palette one step up, for what sits on a raised panel in dark and Midnight (a settings page's panels are the
 *  wash): wash fills (buttons, chips) and hairlines (a switch's track) step up too, so they still show on it. Light's
 *  panels are paper, so nothing changes there. */
const raisedOf = new Map<Palette, Palette>(
  [dark, midnight].map((p) => [p, { ...p, wash: p.hairline, hairline: p.tertiary }]),
);

/** The palette on a settings page's ground, outside its panels: in light the ground is the wash, so a wash fill (the
 *  back button) is paper there instead. Dark's ground is the paper, so nothing changes. */
const groundOf = new Map<Palette, Palette>([[light, { ...light, wash: light.paper }]]);

/** Draws what's inside as on a raised panel (`raisedOf`). */
export function RaisedScope({ children }: { children: ReactNode }) {
  return <Level.Provider value="raised">{children}</Level.Provider>;
}

/** Draws what's inside as on a settings page's ground (`groundOf`). */
export function GroundScope({ children }: { children: ReactNode }) {
  return <Level.Provider value="ground">{children}</Level.Provider>;
}

export function usePalette(): Palette {
  const scheme = useColorScheme();
  const level = useContext(Level);
  const base = useMidnight() ? midnight : scheme === 'dark' ? dark : light;
  const map = level === 'raised' ? raisedOf : level === 'ground' ? groundOf : null;
  return map?.get(base) ?? base;
}

export { solid } from './palette';

/** A switch in ink. On Android the thumb stands out past the track, so there it's the ink itself on a half-strength
 *  track: the page-coloured thumb an iPhone uses vanished into a dark page. Midnight keeps its warm tint. */
export function switchColors(c: Palette, on: boolean) {
  const s = solidOf(c, c.ink);
  const android = Platform.OS === 'android' && !c.night;
  return {
    trackColor: { true: android ? `${c.ink}80` : s.fill, false: c.hairline },
    // Off, the thumb is the secondary grey: the tertiary one nearly matched a raised panel's track.
    thumbColor: on ? (android ? c.ink : s.ink) : c.secondary,
  };
}

export const sideColor = (c: Palette, side: Side) => (side === 'left' ? c.pine : c.amber);

/**
 * Each log type's family color, for what's behind its glyph (a badge) and its charts; null for health and the rest,
 * which stay plain. Glyphs themselves are ink (the `ui` skill).
 */
export function kindColor(c: Palette, kind: EventKind): string | null {
  if (kind === 'bottle' || kind === 'pump' || kind === 'solids') return c.heather;
  if (kind === 'potty') return c.iris;
  if (kind === 'sleep') return c.dusk;
  if (kind === 'tummyTime' || kind === 'bath') return c.tide;
  return null;
}

/** A poop color's real-world color, the same in light and dark mode. */
export const POOP_SWATCH: Record<PoopColor, string> = {
  yellow: '#D9A82B',
  green: '#738738',
  brown: '#7A5230',
  black: '#211C1A',
  red: '#B34030',
  white: '#EDE6D6',
};

/** A check mark that reads on each swatch. */
export const POOP_SWATCH_INK: Record<PoopColor, string> = {
  yellow: '#000000',
  green: '#FFFFFF',
  brown: '#FFFFFF',
  black: '#FFFFFF',
  red: '#FFFFFF',
  white: '#000000',
};

/** Soft corner for controls. Content sections stay flat. */
export const CORNER = 10;
/** Today's big tiles (Feed, Diaper): rounder than controls. */
export const TILE = 16;
/** A box that holds controls (a tile's unfolded half, a running timer's card, the medicine panel), with them
 *  `SPACE.group` in from its edge: a control's corner plus that space, so the two curves run parallel. */
export const PANEL = CORNER + SPACE.group;
/** A pill: as round as it is tall, whatever its height. A circle is half its size. */
export const PILL = 999;
/** Height of Today's big tap tiles (Feed, Diaper, Sleep): well over a 44 pt target, slim enough that three
 *  sections stack without the top of Today feeling heavy. */
export const TILE_H = 76;

export { SPACE };
export type { Space } from './space';
/** Where an entry row's words start (its 44 pt badge, then `SPACE.inset`): hairlines between such rows start here. */
export const ROW_TEXT = 44 + SPACE.inset;
/** Where a settings-like row's words start (its lead glyph, about 24 pt, then `SPACE.inset`). */
export const GLYPH_ROW_TEXT = 24 + SPACE.inset;

// MARK: Type

/** Allo, one variable font. Sizes of 24 and up use its Display cut (the opsz axis). */
export const FONT_FAMILY = 'Allo Variable';

export type Weight = 400 | 500 | 600 | 700;

/** Text styles, at iOS's Dynamic Type default sizes. */
export const SIZES = {
  largeTitle: 34,
  title: 28,
  title2: 22,
  title3: 20,
  body: 17,
  subheadline: 15,
  footnote: 13,
  /** Charts only: axis ticks, legends and the marks on a ruler or clock, where 13 doesn't fit. */
  caption: 12,
} as const;
export type TextVariant = keyof typeof SIZES;
/** Bedside's figure, read from across a dark room: the one size outside `SIZES`. */
export const BEDSIDE_FIGURE = 88;
/** A text size: one of the styles', so no screen invents its own. */
export type TextSize = (typeof SIZES)[TextVariant] | typeof BEDSIDE_FIGURE;

/**
 * How far the phone's text size may grow a style. Body text goes to 1.6× (about Accessibility Large); titles
 * less, as they start big: past that the tiles, the headings' figures and the rows can't hold a word on a line.
 */
export function maxScale(size: number): number {
  return size >= 28 ? 1.3 : size >= 20 ? 1.45 : 1.6;
}

/** The phone's text size, held to `maxScale` for text of this size. */
export const scaleFor = (size: number, fontScale: number) => Math.min(fontScale, maxScale(size));

export function font(size: number, weight: Weight = 400, figures = false): TextStyle {
  return {
    fontFamily: FONT_FAMILY,
    fontSize: size,
    fontWeight: String(weight) as TextStyle['fontWeight'],
    fontVariationSettings: `'wght' ${weight}, 'opsz' ${size >= 24 ? 32 : 14}`,
    ...(figures ? { fontVariant: ['tabular-nums'] } : null),
  };
}

type Props = TextProps & {
  variant?: TextVariant;
  size?: TextSize;
  weight?: Weight;
  color?: string;
  /** Tabular digits, so timers don't jitter. */
  figures?: boolean;
  tone?: 'ink' | 'secondary' | 'tertiary';
};

/** One step heavier, for Midnight: thin strokes lose the most when the screen is dim. */
const HEAVIER: Record<Weight, Weight> = { 400: 500, 500: 600, 600: 700, 700: 700 };

export function Text({ variant = 'body', size, weight = 400, color, figures, tone = 'ink', style, ...rest }: Props) {
  const c = usePalette();
  return (
    <RNText
      maxFontSizeMultiplier={maxScale(size ?? SIZES[variant])}
      {...rest}
      style={[
        font(size ?? SIZES[variant], c.night ? HEAVIER[weight] : weight, figures),
        { color: color ?? c[tone] },
        style,
      ]}
    />
  );
}

/** A display heading: Allo semibold. */

// MARK: Glyphs (Sprig's own, drawn the same on both platforms, never emoji: src/ui/glyphs.ts)

export type { Glyph };

/**
 * How a glyph sits beside its text, which sets its size (the spec in glyphs.ts):
 * - inline: inside a line of text ("6 pee", a button's label), as tall as the text.
 * - lead: on its own, leading a row or beside a title (Android draws 24 dp beside 16 sp).
 * - solo: alone in a button, over a short label or none.
 */
export type GlyphRole = 'inline' | 'lead' | 'solo';

/** Each role's size, as a multiple of the size of the text beside it. */
export const GLYPH_SCALE: Record<GlyphRole, number> = { inline: 1, lead: 1.35, solo: 1.5 };

/** Where a glyph sits: its role and the text beside it (a text style or a point size). */
export type GlyphFit = { role?: GlyphRole; text?: TextVariant | number };

/**
 * A glyph's size in points, from its role and its text, grown with the phone's text size as the
 * text is. Rounded to a half point.
 */
export function glyphSize({ role = 'inline', text = 'body' }: GlyphFit, fontScale: number): number {
  const base = typeof text === 'number' ? text : SIZES[text];
  return Math.round(base * GLYPH_SCALE[role] * scaleFor(base, fontScale) * 2) / 2;
}

export const useGlyphSize = (fit: GlyphFit) => glyphSize(fit, useWindowDimensions().fontScale);

/**
 * A glyph in one color, with the line weight and detail for its size (glyphs.ts). `filled` draws
 * its solid version, for state: the selected place in the menu, say. Sized by `role` and `text`;
 * a fixed `size` is only for a glyph with no text near it. `second` colors a two-color glyph's
 * second parts (pee and poop: the poop).
 */
export function Icon({
  name,
  color,
  second,
  filled,
  size: fixed,
  ...fit
}: GlyphFit & { name: Glyph; size?: number; color?: string; second?: string; filled?: boolean }) {
  const c = usePalette();
  const fitted = useGlyphSize(fit);
  const size = fixed ?? fitted;
  const tint = color ?? c.ink;
  // Dark thins the line a little against the glare of light ink; Midnight's dimmer ink keeps it whole.
  const width = strokeFor(size, c.paper === dark.paper);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      {glyphParts(name, size).map((p, i) => {
        const ink = p.second ? (second ?? tint) : tint;
        return (
          <Path
            key={i}
            d={p.d}
            fill={p.fill === 'always' || (p.fill === 'state' && filled) ? ink : 'none'}
            stroke={ink}
            strokeWidth={width}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}
    </Svg>
  );
}

export const kindGlyph = (kind: EventKind): Glyph => kind;

// MARK: Motion

/** Reduce Motion, kept current. */
export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}
