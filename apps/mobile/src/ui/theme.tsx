// Colors, type and glyphs. Everything visual comes from here (CLAUDE.md design rules).
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Platform,
  Text as RNText,
  useColorScheme,
  View,
  type TextProps,
  type TextStyle,
} from 'react-native';
import type { EventKind, PoopColor, Side } from '../data/schema';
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

/** Text styles, as the Swift app's Dynamic Type sizes. */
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

// MARK: Glyphs (SF Symbols on iOS, Material Symbols on Android, never emoji)

type GlyphName = { ios: SymbolViewProps['name'] & string; android: string };

export const GLYPHS = {
  pee: { ios: 'drop.fill', android: 'water_drop' },
  poop: { ios: 'circle.fill', android: 'circle' },
  feed: { ios: 'timer', android: 'timer' },
  bottle: { ios: 'waterbottle.fill', android: 'water_full' },
  pump: { ios: 'drop.halffull', android: 'water_medium' },
  medicine: { ios: 'pills.fill', android: 'pill' },
  temperature: { ios: 'thermometer.medium', android: 'thermometer' },
  growth: { ios: 'ruler.fill', android: 'straighten' },
  tummyTime: { ios: 'teddybear.fill', android: 'toys' },
  bath: { ios: 'bathtub.fill', android: 'bathtub' },
  play: { ios: 'play.fill', android: 'play_arrow' },
  pause: { ios: 'pause.fill', android: 'pause' },
  check: { ios: 'checkmark', android: 'check' },
  more: { ios: 'ellipsis', android: 'more_horiz' },
  plus: { ios: 'plus', android: 'add' },
  close: { ios: 'xmark', android: 'close' },
  trash: { ios: 'trash', android: 'delete' },
  share: { ios: 'square.and.arrow.up', android: 'ios_share' },
  import: { ios: 'square.and.arrow.down', android: 'download' },
  chevron: { ios: 'chevron.right', android: 'chevron_right' },
  back: { ios: 'chevron.left', android: 'arrow_back' },
  previous: { ios: 'chevron.left', android: 'chevron_left' },
  nap: { ios: 'zzz', android: 'bedtime' },
  sleep: { ios: 'moon.zzz', android: 'nights_stay' },
  hourglass: { ios: 'hourglass', android: 'hourglass_empty' },
  gap: { ios: 'arrow.left.and.right', android: 'swap_horiz' },
  number: { ios: 'number', android: 'tag' },
  repeat: { ios: 'repeat', android: 'repeat' },
  rhythm: { ios: 'clock.arrow.circlepath', android: 'routine' },
  switchSides: { ios: 'arrow.left.arrow.right', android: 'swap_horiz' },
  clock: { ios: 'clock', android: 'schedule' },
  list: { ios: 'list.bullet', android: 'list' },
  warning: { ios: 'exclamationmark.circle', android: 'error' },
  sync: { ios: 'arrow.triangle.2.circlepath', android: 'sync' },
  edit: { ios: 'pencil', android: 'edit' },
} satisfies Record<string, GlyphName>;
export type Glyph = keyof typeof GLYPHS;

export function Icon({ name, size = 17, color, small }: { name: Glyph; size?: number; color?: string; small?: boolean }) {
  const c = usePalette();
  const tint = color ?? c.ink;
  const s = small ? Math.round(size * 0.7) : size;
  // Material's "circle" is a ring; poop is a filled dot, as on iOS.
  if (name === 'poop' && Platform.OS !== 'ios') {
    const d = Math.round(s * 0.62);
    return (
      <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: tint }} />
      </View>
    );
  }
  const g = GLYPHS[name];
  return (
    <SymbolView
      name={{ ios: g.ios, android: g.android, web: g.android } as SymbolViewProps['name']}
      size={s}
      tintColor={tint}
      resizeMode="scaleAspectFit"
      style={{ width: s, height: s }}
    />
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
