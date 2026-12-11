// Colors, type and glyphs. Everything visual comes from here (CLAUDE.md design rules).
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  AccessibilityInfo,
  AppState,
  Text as RNText,
  useColorScheme,
  useWindowDimensions,
  type TextProps,
  type TextStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { EventKind, PoopColor, Side } from '../data/schema';
import { glyphParts, strokeFor, type Glyph } from './glyphs';
import { useSettings } from '../data/settings';
import { dark, light, midnight, tint, type Palette } from './palette';

// MARK: Midnight

/** Midnight's hours, local time: 10 PM to 6 AM. */
export const isNightHour = (d: Date) => d.getHours() >= 22 || d.getHours() < 6;

/** The next 6 AM or 10 PM after `d`, when isNightHour changes. */
export function nextNightChange(d: Date): Date {
  const next = new Date(d);
  next.setMinutes(0, 0, 0);
  const h = d.getHours();
  if (h < 6) next.setHours(6);
  else if (h < 22) next.setHours(22);
  else {
    next.setDate(next.getDate() + 1);
    next.setHours(6);
  }
  return next;
}

// Whether it's night now: flips at 10 PM and 6 AM, and is checked again when the app comes back.
let night = isNightHour(new Date());
const nightListeners = new Set<() => void>();
let nightTimer: ReturnType<typeof setTimeout> | undefined;
let nightState: { remove: () => void } | undefined;

function checkNight() {
  const now = new Date();
  const next = isNightHour(now);
  clearTimeout(nightTimer);
  nightTimer = setTimeout(checkNight, nextNightChange(now).getTime() - now.getTime() + 1000);
  if (next === night) return;
  night = next;
  nightListeners.forEach((l) => l());
}

function subscribeNight(listener: () => void) {
  nightListeners.add(listener);
  if (nightListeners.size === 1) {
    checkNight();
    nightState = AppState.addEventListener('change', (s) => s === 'active' && checkNight());
  }
  return () => {
    nightListeners.delete(listener);
    if (nightListeners.size === 0) {
      clearTimeout(nightTimer);
      nightState?.remove();
    }
  };
}

/**
 * Whether the app is in Midnight: chosen in Settings › Display › Appearance, or 10 PM to 6 AM unless
 * Appearance is Light (or that's turned off).
 */
export function useMidnight(): boolean {
  const { appearance, midnightAtNight } = useSettings();
  const isNight = useSyncExternalStore(subscribeNight, () => night);
  return appearance === 'midnight' || (midnightAtNight && appearance !== 'light' && isNight);
}

export function usePalette(): Palette {
  const scheme = useColorScheme();
  return useMidnight() ? midnight : scheme === 'dark' ? dark : light;
}

/**
 * A solid button or tile in a color: its fill, and the ink for what's on it. At Midnight a strong tint
 * with the color as ink, so no block of color lights a dark room.
 */
export const solid = (c: Palette, color: string) => (c.night ? { fill: tint(color, true), ink: color } : { fill: color, ink: c.paper });

export const sideColor = (c: Palette, side: Side) => (side === 'left' ? c.pine : c.amber);
export const sideColors = (c: Palette) => ({ left: c.pine, right: c.amber });

/** Each log type's color. Care and health stay in plain ink, so moss keeps meaning "do this". */
export function kindColor(c: Palette, kind: EventKind) {
  if (kind === 'bottle') return c.heather;
  if (kind === 'pump') return c.clay;
  return c.ink;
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

/** Soft corner for controls. Content sections stay flat. */
export const CORNER = 10;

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
  callout: 16,
  subheadline: 15,
  footnote: 13,
  caption: 12,
} as const;
export type TextVariant = keyof typeof SIZES;

export function font(size: number, weight: Weight = 400, figures = false): TextStyle {
  return {
    fontFamily: FONT_FAMILY,
    fontSize: size,
    fontWeight: String(weight) as TextStyle['fontWeight'],
    fontVariationSettings: `'wght' ${weight}, 'opsz' ${size >= 24 ? 32 : 14}`,
    ...(figures ? { fontVariant: ['tabular-nums'] } : null),
  } as TextStyle;
}

type Props = TextProps & {
  variant?: TextVariant;
  size?: number;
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
      {...rest}
      style={[font(size ?? SIZES[variant], c.night ? HEAVIER[weight] : weight, figures), { color: color ?? c[tone] }, style]}
    />
  );
}

/** A display heading: Allo semibold. */
export const Title = (p: Props) => <Text variant="title3" weight={600} accessibilityRole="header" {...p} />;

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
  return Math.round(base * GLYPH_SCALE[role] * fontScale * 2) / 2;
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
  const width = strokeFor(size, c === dark);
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
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}
