// Sprig's building blocks (the `ui` skill): flat buttons, section headings, hairlines, the diaper glyph.
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import type { DiaperKind } from '../data/model';
import { tint } from './palette';
import { time as timeOf } from '../data/format';
import { CORNER, Icon, solid, Text, usePalette, type Glyph, type GlyphFit } from './theme';
import type { Surface } from './unfold';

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
 * Choices that don't fit one row (where a baby slept, say): separate wash chips that wrap, the chosen one solid ink,
 * like the food chips. With `optional`, tapping the chosen one again clears it.
 */
export function Choices<T extends string | number>({
  options,
  value,
  onChange,
  label,
  optional,
  surface,
}: {
  /** Drawn on something filled (the running card): chips in its ink, faint, and the picked one solid in it. */
  surface?: Surface;
  options: { value: T; title: string }[];
  value: T | null;
  onChange: (v: T | null) => void;
  label: string;
  optional?: boolean;
}) {
  const c = usePalette();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const selected = o.value === value;
        // A picked chip is solid in the surface's ink; at Midnight that's a tint, so its word stays in the ink.
        const ink = surface ? (selected && !c.night ? (surface.ink === c.paper ? c.ink : c.paper) : surface.ink) : selected ? solid(c, c.ink).ink : c.ink;
        return (
          <LineButton
            key={String(o.value)}
            compact
            look={selected ? { kind: 'solid', color: surface?.ink ?? c.ink } : surface ? { kind: 'tinted', colors: [surface.ink] } : undefined}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityHint={selected && optional ? 'Tap again to clear' : undefined}
            onPress={() => onChange(selected && optional ? null : o.value)}
            style={{ paddingHorizontal: 14 }}
          >
            <Text variant="subheadline" weight={600} figures color={ink}>
              {o.title}
            </Text>
          </LineButton>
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

const KNOB = 26;

/**
 * Minutes back on a timeline, read like one: earlier to the left, the time it counts back from (`end`) at the right.
 * Drag the marker left to go back. A tick a minute, taller every 5 with a firmer click, the time under every 30. The
 * stretch from the marker to the right end is filled: it's the time being added. `onRelease` hears where it was let go.
 */
export function TimeRuler({
  end,
  back,
  max,
  min = 0,
  onChange,
  onRelease,
  label,
  surface,
}: {
  /** Drawn on something filled: ticks, fill and marker in its ink. */
  surface?: Surface;
  /** The right end: the start as it was, or now. */
  end: number;
  /** Minutes back from `end`, `min` to `max`. */
  back: number;
  max: number;
  min?: number;
  onChange: (minutes: number) => void;
  onRelease?: (minutes: number) => void;
  label: string;
}) {
  const c = usePalette();
  const ink = surface?.ink ?? solid(c, c.ink).fill;
  const faint = surface ? tint(surface.ink, true) : c.hairline;
  const ruler = useRef<ComponentRef<typeof View>>(null);
  const box = useRef({ x: 0, width: 1 });
  const last = useRef(back);
  // Set from outside too (the Started picker): follow it.
  useEffect(() => {
    last.current = back;
  }, [back]);
  const set = (m: number) => {
    const next = Math.max(min, Math.min(max, m));
    if (next === last.current) return;
    last.current = next;
    if (next % 5 === 0) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    else Haptics.selectionAsync().catch(() => undefined);
    onChange(next);
  };
  const span = () => Math.max(1, box.current.width - KNOB);
  // Left is `max` minutes back, right is none.
  const follow = (pageX: number) => {
    const f = (pageX - box.current.x - KNOB / 2) / span();
    set(Math.round((1 - Math.max(0, Math.min(1, f))) * max));
  };
  const [width, setWidth] = useState(0);
  const at = (m: number) => KNOB / 2 + (1 - m / max) * (width - KNOB);
  const x = width ? at(back) : 0;
  const ticks = [];
  for (let m = 0; m <= max; m++) {
    const major = m % 5 === 0;
    ticks.push(
      <View
        key={m}
        style={{
          position: 'absolute',
          left: width ? at(m) - 0.5 : 0,
          top: major ? 10 : 16,
          width: 1,
          height: major ? 16 : 8,
          backgroundColor: m <= back ? ink : faint,
        }}
      />,
    );
  }
  const labels = [max, Math.round(max / 2), 0].filter((m, i, all) => all.indexOf(m) === i);
  return (
    <View
      ref={ruler}
      onLayout={(e) => {
        setWidth(e.nativeEvent.layout.width);
        ruler.current?.measure((_x, _y, w, _h, pageX) => (box.current = { x: pageX, width: w }));
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => follow(e.nativeEvent.pageX)}
      onResponderMove={(e) => follow(e.nativeEvent.pageX)}
      onResponderRelease={() => onRelease?.(last.current)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: back, text: back ? `${back} min earlier, ${timeOf(end - back * 60_000)}` : `as it was, ${timeOf(end)}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        // Swiping up goes back in time, as dragging left does.
        set(back + (e.nativeEvent.actionName === 'increment' ? 1 : -1));
        onRelease?.(last.current);
      }}
      style={{ height: 58, marginTop: 4 }}
    >
      {width > 0 && (
        <>
          <View style={{ position: 'absolute', left: KNOB / 2, right: KNOB / 2, top: 25, height: 1, backgroundColor: faint }} />
          <View style={{ position: 'absolute', left: x, width: Math.max(0, at(0) - x), top: 24, height: 3, borderRadius: 2, backgroundColor: ink }} />
          {ticks}
          {labels.map((m, i) => (
            <Text
              key={m}
              variant="caption"
              tone="secondary"
              color={surface?.ink}
              figures
              style={{
                position: 'absolute',
                opacity: surface ? 0.75 : 1,
                top: 40,
                width: 80,
                left: i === 0 ? 0 : i === labels.length - 1 ? width - 80 : at(m) - 40,
                textAlign: i === 0 ? 'left' : i === labels.length - 1 ? 'right' : 'center',
              }}
            >
              {timeOf(end - m * 60_000)}
            </Text>
          ))}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: x - KNOB / 2,
              top: 12,
              width: KNOB,
              height: KNOB,
              borderRadius: KNOB / 2,
              backgroundColor: ink,
              borderWidth: 3,
              borderColor: surface?.fill ?? c.paper,
            }}
          />
        </>
      )}
    </View>
  );
}
