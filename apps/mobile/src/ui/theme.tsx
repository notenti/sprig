// Colors, type and glyphs. Everything visual comes from here (CLAUDE.md design rules).
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Text as RNText,
  useColorScheme,
  useWindowDimensions,
  type TextProps,
  type TextStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { EventKind, PoopColor, Side } from '../data/schema';
import { glyphParts, strokeFor, type Glyph } from './glyphs';
import { dark, light, type Palette } from './palette';

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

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

export function Text({ variant = 'body', size, weight, color, figures, tone = 'ink', style, ...rest }: Props) {
  const c = usePalette();
  return (
    <RNText
      {...rest}
      style={[font(size ?? SIZES[variant], weight ?? 400, figures), { color: color ?? c[tone] }, style]}
    />
  );
}

/** A display heading: Allo semibold. */
export const Title = (p: Props) => <Text variant="title3" weight={600} accessibilityRole="header" {...p} />;

// MARK: Glyphs (Sprig's own, drawn the same on both platforms, never emoji: src/ui/glyphs.ts)

export type { Glyph };

/**
 * Sizes for a glyph that stands on its own (glyphs.ts, Size). A glyph inside a line of text is
 * sized from that text instead, about 0.875 × its size.
 */
export const GLYPH = {
  /** Leading a row or tile of text: log rows, the menu, the Start button, the side tiles. */
  row: 20,
  /** Beside a section's title. */
  header: 22,
  /** Alone in a button, or over a small button's label. */
  button: 22,
  /** Over the label of a large button: the diaper buttons. */
  tile: 24,
} as const;

/** A glyph's size as drawn: grown with the system text size, as the text beside it is. */
export function useGlyphSize(size: number): number {
  const { fontScale } = useWindowDimensions();
  return Math.round(size * Math.min(2, Math.max(1, fontScale)));
}

/**
 * A glyph, with the line weight and detail for its size (glyphs.ts). `filled` draws its solid
 * version, for state: the selected place in the menu, say. Without a `color`, a part with a tone
 * takes its meaning's color (pee rain, poop bark) and the rest are ink.
 */
export function Icon({ name, size: nominal = 17, color, filled }: { name: Glyph; size?: number; color?: string; filled?: boolean }) {
  const size = useGlyphSize(nominal);
  const scheme = useColorScheme();
  const c = scheme === 'dark' ? dark : light;
  const width = strokeFor(size, scheme === 'dark');
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      {glyphParts(name, size).map((p, i) => {
        const ink = color ?? (p.tone === 'pee' ? c.rain : p.tone === 'poop' ? c.bark : c.ink);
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
