// Sprig's building blocks: flat buttons, section headers, hairlines, the sides drawing.
import * as Haptics from 'expo-haptics';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import type { DiaperKind } from '../data/model';
import type { Side } from '../data/schema';
import { heartSvg, sideHeartSvg } from './hearts';
import { tint } from './palette';
import { CORNER, Icon, sideColors, solid, Text, Title, useGlyphSize, usePalette, type Glyph, type GlyphFit } from './theme';

export function Hairline({ inset = 0, vertical }: { inset?: number; vertical?: boolean }) {
  const c = usePalette();
  return vertical ? (
    <View style={{ width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: c.hairline }} />
  ) : (
    <View style={{ height: StyleSheet.hairlineWidth, marginLeft: inset, backgroundColor: c.hairline }} />
  );
}

type ButtonKind =
  | { kind: 'line' }
  | { kind: 'tinted'; colors: string[] }
  | { kind: 'solid'; color: string };

/** A flat button: a soft fill (neutral or tinted), or solid (a strong tint at Midnight: `solid`). No shadow. */
export function LineButton({
  style,
  look = { kind: 'line' },
  compact,
  children,
  disabled,
  ...rest
}: PressableProps & { look?: ButtonKind; compact?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const c = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      {...rest}
      style={({ pressed }) => {
        let backgroundColor: string;
        let experimental_backgroundImage: string | undefined;
        if (look.kind === 'solid') backgroundColor = solid(c, look.color).fill;
        else if (look.kind === 'tinted') {
          backgroundColor = tint(look.colors[0], pressed);
          if (look.colors.length > 1) {
            experimental_backgroundImage = `linear-gradient(to right, ${look.colors.map((x) => tint(x, pressed)).join(', ')})`;
          }
        } else backgroundColor = pressed ? c.hairline : c.wash;
        return [
          {
            backgroundColor,
            experimental_backgroundImage,
            borderRadius: CORNER,
            paddingVertical: compact ? 8 : 12,
            paddingHorizontal: compact ? 12 : 14,
            opacity: disabled ? 0.4 : pressed && look.kind === 'solid' ? 0.8 : 1,
            justifyContent: 'center',
          } as ViewStyle,
          style,
        ];
      }}
    >
      {children}
    </Pressable>
  );
}

/** A button's label: glyph and text, in the button's ink. */
export function ButtonLabel({ title, glyph, color, center }: { title: string; glyph?: Glyph; color?: string; center?: boolean }) {
  const c = usePalette();
  const ink = color ?? c.ink;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: center ? 'center' : 'flex-start' }}>
      {glyph && <Icon name={glyph} text="subheadline" color={ink} />}
      <Text variant="subheadline" weight={500} color={ink}>
        {title}
      </Text>
    </View>
  );
}

/** A section's title with an optional glyph and trailing detail. Sentence case. */
export function SectionHeader({ title, glyph, tint: glyphTint, trailing }: { title: string; glyph?: Glyph; tint?: string; trailing?: ReactNode }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {glyph && <Icon name={glyph} role="lead" text="title3" color={glyphTint ?? c.moss} />}
      <Title style={{ flex: 1 }}>{title}</Title>
      {trailing}
    </View>
  );
}

/** The two sides as the two cups, each filled by its time. Sized like an `Icon`. */
export function SidesHeart({ left, right, tintColor, ...fit }: GlyphFit & { left: number; right: number; tintColor?: string }) {
  const c = usePalette();
  const size = useGlyphSize(fit);
  return <SvgXml xml={heartSvg(left, right, sideColors(c), tintColor, size)} width={size} height={size} />;
}

export function SideHeart({ side, tintColor, ...fit }: GlyphFit & { side: Side; tintColor?: string }) {
  const c = usePalette();
  const size = useGlyphSize(fit);
  return (
    <View accessible accessibilityLabel={side === 'left' ? 'Left' : 'Right'}>
      <SvgXml xml={sideHeartSvg(side, sideColors(c), tintColor, size)} width={size} height={size} />
    </View>
  );
}

/** A diaper's glyph: pee, poop, or both in one glyph, in their woodland colors. Sized like an `Icon`. */
export function DiaperGlyph({ kind, ...fit }: GlyphFit & { kind: DiaperKind }) {
  const c = usePalette();
  if (kind === 'pee') return <Icon name="pee" {...fit} color={c.rain} />;
  if (kind === 'poop') return <Icon name="poop" {...fit} color={c.bark} />;
  return <Icon name="peeAndPoop" {...fit} color={c.rain} second={c.bark} />;
}

/** "4 feeds · 6 pee · 1 poop", with glyphs standing in for the words pee and poop. */
export function DaySummary({ feeds, pee, poop }: { feeds: number; pee: number; poop: number }) {
  const c = usePalette();
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
      accessible
      accessibilityLabel={`${feeds} ${feeds === 1 ? 'feed' : 'feeds'}, ${pee} pee, ${poop} poop`}
    >
      <Text variant="footnote" tone="secondary" figures>
        {feeds} {feeds === 1 ? 'feed' : 'feeds'}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
        <Icon name="pee" text="footnote" color={c.rain} />
        <Text variant="footnote" tone="secondary" figures>
          {pee}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
        <Icon name="poop" text="footnote" color={c.bark} />
        <Text variant="footnote" tone="secondary" figures>
          {poop}
        </Text>
      </View>
    </View>
  );
}

/** One row of choices, as a segmented control. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; title: string; color?: string }[];
  value: T | null;
  onChange: (v: T) => void;
  label: string;
}) {
  const c = usePalette();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', backgroundColor: c.wash, borderRadius: CORNER, padding: 3, gap: 3 }}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={{
              flex: 1,
              minHeight: 36,
              borderRadius: CORNER - 3,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? c.paper : 'transparent',
              borderWidth: selected ? StyleSheet.hairlineWidth : 0,
              borderColor: c.hairline,
            }}
          >
            <Text variant="subheadline" weight={selected ? 600 : 400} color={selected ? (o.color ?? c.ink) : c.secondary}>
              {o.title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Choices that don't fit one row (where a baby slept, say): Segmented's look, wrapped onto more lines. With
 * `optional`, tapping the chosen one again clears it.
 */
export function Choices<T extends string | number>({
  options,
  value,
  onChange,
  label,
  optional,
}: {
  options: { value: T; title: string }[];
  value: T | null;
  onChange: (v: T | null) => void;
  label: string;
  optional?: boolean;
}) {
  const c = usePalette();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', flexWrap: 'wrap', backgroundColor: c.wash, borderRadius: CORNER, padding: 3, gap: 3 }}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityHint={selected && optional ? 'Tap again to clear' : undefined}
            onPress={() => onChange(selected && optional ? null : o.value)}
            style={{
              flexGrow: 1,
              minHeight: 36,
              paddingHorizontal: 12,
              borderRadius: CORNER - 3,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? c.paper : 'transparent',
              borderWidth: selected ? StyleSheet.hairlineWidth : 0,
              borderColor: c.hairline,
            }}
          >
            <Text variant="subheadline" weight={selected ? 600 : 400} color={selected ? c.ink : c.secondary}>
              {o.title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The current time, ticking every `ms` (a second while a timer runs, else a minute). */
export function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export const tap = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
export const success = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
