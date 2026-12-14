// Sprig's building blocks (the `ui` skill): flat buttons, section headings, hairlines, the diaper glyph.
import * as Haptics from 'expo-haptics';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import type { DiaperKind } from '../data/model';
import { tint } from './palette';
import { CORNER, Icon, solid, Text, usePalette, type Glyph, type GlyphFit } from './theme';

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
            minHeight: 44,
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

/**
 * A section's heading (the `ui` skill): the title, a one-line status under it, and the section's own
 * controls on the right of the same row.
 */
export function SectionHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, marginBottom: 12 }}>
      <View style={{ flex: 1, gap: 1 }}>
        {/* A long heading beside its controls wraps in two even lines rather than being cut off. */}
        <Text variant="title2" weight={700} accessibilityRole="header" numberOfLines={2} textBreakStrategy="balanced" lineBreakStrategyIOS="standard">
          {title}
        </Text>
        {sub && (
          <Text variant="subheadline" tone="secondary" figures numberOfLines={2}>
            {sub}
          </Text>
        )}
      </View>
      {children}
    </View>
  );
}

/**
 * A section of a page (the `ui` skill): a hairline, then its heading (title, status line, and its own control on
 * the right, such as a switch or a `PillButton`), then what's in it and a footnote. Every page draws its sections
 * with this. With no children it's the heading alone, for a page whose content follows it as siblings. No title:
 * a hairline and a little space, for a run of rows. `top` is the space above the hairline.
 */
export function Section({
  title,
  sub,
  action,
  footer,
  top = 16,
  children,
}: {
  title?: string;
  sub?: string;
  action?: ReactNode;
  footer?: string;
  top?: number;
  children?: ReactNode;
}) {
  return (
    <View style={{ paddingTop: top, paddingBottom: children ? 12 : 0 }}>
      <Hairline />
      <View style={{ height: title ? 18 : 8 }} />
      {title && (
        <SectionHead title={title} sub={sub}>
          {action}
        </SectionHead>
      )}
      {children}
      {footer && (
        <Text variant="footnote" tone="secondary" style={{ marginTop: 8 }}>
          {footer}
        </Text>
      )}
    </View>
  );
}

/**
 * A pill-shaped button beside a heading (Shortcuts' Edit, Health's See all): wash at rest, solid ink while
 * `selected` (Done), 44 pt tall. `chevron` when it opens somewhere else.
 */
export function PillButton({
  title,
  onPress,
  selected,
  chevron,
  label,
  hint,
}: {
  title: string;
  onPress: () => void;
  selected?: boolean;
  chevron?: boolean;
  label?: string;
  hint?: string;
}) {
  const c = usePalette();
  const on = solid(c, c.ink);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      accessibilityHint={hint}
      hitSlop={6}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingLeft: 16,
        paddingRight: chevron ? 12 : 16,
        borderRadius: 22,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: selected ? on.fill : pressed ? c.hairline : c.wash,
        opacity: selected && pressed ? 0.8 : 1,
      })}
    >
      <Text variant="subheadline" weight={600} color={selected ? on.ink : c.ink}>
        {title}
      </Text>
      {chevron && <Icon name="chevron" text="footnote" color={selected ? on.ink : c.ink} />}
    </Pressable>
  );
}

/** A diaper's glyph: pee, poop, or both in one glyph, in their woodland colors. Sized like an `Icon`. */
export function DiaperGlyph({ kind, ...fit }: GlyphFit & { kind: DiaperKind }) {
  const c = usePalette();
  if (kind === 'pee') return <Icon name="pee" {...fit} color={c.rain} />;
  if (kind === 'poop') return <Icon name="poop" {...fit} color={c.bark} />;
  // A dry diaper has no pee or poop to color: it's the diaper alone, in iris.
  if (kind === 'dry') return <Icon name="diaper" {...fit} color={c.iris} />;
  return <Icon name="peeAndPoop" {...fit} color={c.rain} second={c.bark} />;
}

const COMPACT_WIDTH = 196;

/**
 * One row of choices, as a segmented control. Compact is one fixed width, so a column of them lines up at the end of
 * labelled rows (Settings › Display); each segment still answers a 44 pt touch. An option with a glyph shows the
 * glyph (filled when chosen) and keeps its title for screen readers.
 */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  compact,
}: {
  options: { value: T; title: string; color?: string; glyph?: Glyph }[];
  value: T | null;
  onChange: (v: T) => void;
  label: string;
  compact?: boolean;
}) {
  const c = usePalette();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', backgroundColor: c.wash, borderRadius: CORNER, padding: 3, gap: compact ? 2 : 3, width: compact ? COMPACT_WIDTH : undefined }}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityLabel={o.glyph ? o.title : undefined}
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            hitSlop={compact ? { top: 8, bottom: 8 } : undefined}
            style={{
              flex: 1,
              minHeight: compact ? 32 : 38,
              borderRadius: CORNER - 3,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? c.paper : 'transparent',
              borderWidth: selected ? StyleSheet.hairlineWidth : 0,
              borderColor: c.hairline,
            }}
          >
            {o.glyph ? (
              <Icon name={o.glyph} role="solo" text="subheadline" filled={selected} color={selected ? (o.color ?? c.ink) : c.secondary} />
            ) : (
              <Text variant="subheadline" weight={selected ? 600 : 400} figures color={selected ? (o.color ?? c.ink) : c.secondary}>
                {o.title}
              </Text>
            )}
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
              minHeight: 38,
              paddingHorizontal: 12,
              borderRadius: CORNER - 3,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? c.paper : 'transparent',
              borderWidth: selected ? StyleSheet.hairlineWidth : 0,
              borderColor: c.hairline,
            }}
          >
            <Text variant="subheadline" weight={selected ? 600 : 400} figures color={selected ? c.ink : c.secondary}>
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
