// Sprig's building blocks (the `ui` skill): flat buttons, section headings, hairlines, the diaper glyph.
import { Children, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Switch,
  View,
  type PressableProps,
  type StyleProp,
  type SwitchProps,
  type ViewStyle,
} from 'react-native';
import Reanimated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { CountdownRing } from './countdown';
import type { DiaperKind } from '../data/model';
import { badge, over, pressedSolid, tint } from './palette';
import { time as timeOf } from '../data/format';
import {
  CORNER,
  Icon,
  solid,
  switchColors,
  Text,
  usePalette,
  useReduceMotion,
  type Glyph,
  type GlyphFit,
  SPACE,
  PILL,
} from './theme';
import { SPRINGS } from './physics';
import { Rolling } from './rolling';
import { Press } from './press';
import type { Surface } from './unfold';
import { haptic } from './haptics';

export function Hairline({ inset = 0, vertical }: { inset?: number; vertical?: boolean }) {
  const c = usePalette();
  return vertical ? (
    <View
      style={{
        width: StyleSheet.hairlineWidth,
        alignSelf: 'stretch',
        backgroundColor: c.hairline,
      }}
    />
  ) : (
    <View
      style={{
        height: StyleSheet.hairlineWidth,
        marginLeft: inset,
        backgroundColor: c.hairline,
      }}
    />
  );
}

type ButtonKind = { kind: 'line' } | { kind: 'tinted'; colors: string[] } | { kind: 'solid'; color: string };

/**
 * A flat button: a soft fill (neutral or tinted), or solid (a strong tint at Midnight: `solid`). No shadow. It gives
 * under the finger and its fill deepens, both fading back as it springs up (`Press`).
 */
/**
 * A control on a section heading's row (the ui skill §3): Done, Undo, Edit, Keep feeding, the trash. One size and
 * shape for all of them, 44 pt tall with ordinary corners, so a heading's controls never differ from section to
 * section. `solid` for the one that finishes the thing (Done); `ring` shows a wait running out on a button that goes
 * away by itself (Undo, Done while details wait), hidden under Reduce Motion.
 */
export function HeadButton({
  title,
  glyph,
  solid: isSolid,
  ring,
  onPress,
  label,
  hint,
}: {
  title?: string;
  glyph?: Glyph;
  solid?: boolean;
  ring?: SharedValue<number>;
  onPress: () => void;
  label?: string;
  hint?: string;
}) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const ink = isSolid ? solid(c, c.ink).ink : c.ink;
  return (
    <LineButton
      look={isSolid ? { kind: 'solid', color: c.ink } : undefined}
      style={{
        height: 44,
        paddingVertical: 0,
        paddingHorizontal: title ? SPACE.group : 0,
        width: title ? undefined : 44,
        alignItems: 'center',
      }}
      onPress={onPress}
      accessibilityLabel={label ?? title}
      accessibilityHint={hint}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
        {ring && !reduce ? (
          <CountdownRing left={ring} ink={ink} track={isSolid ? over(ink, 0.3, solid(c, c.ink).fill) : c.hairline} />
        ) : (
          glyph &&
          (title ? <Icon name={glyph} text="subheadline" color={ink} /> : <Icon name={glyph} role="solo" color={ink} />)
        )}
        {title && (
          <Text variant="subheadline" weight={500} color={ink}>
            {title}
          </Text>
        )}
      </View>
    </LineButton>
  );
}

/** A section heading's trash: throws away what's running, or what's half done (Feed, Diaper, Sleep), each the same. */
export function TrashButton({ onPress, label, hint }: { onPress: () => void; label: string; hint?: string }) {
  return <HeadButton glyph="trash" onPress={onPress} label={label} hint={hint} />;
}

/**
 * The round 44 pt glyph button: a screen header's (Back, Previous, Next), a sheet's Cancel and Save, an entry's Close.
 * Wash at rest; solid ink when it's the one that saves (`prominent`) or is switched on (`selected`).
 */
export function RoundButton({
  glyph,
  label,
  onPress,
  disabled,
  selected,
  prominent,
  hint,
}: {
  glyph: Glyph;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
  prominent?: boolean;
  hint?: string;
}) {
  const c = usePalette();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={selected === undefined ? { disabled } : { disabled, selected }}
      hitSlop={8}
      fill={
        selected || prominent
          ? { rest: solid(c, c.ink).fill, pressed: pressedSolid(c, c.ink) }
          : { rest: c.wash, pressed: c.hairline }
      }
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: selected || prominent ? solid(c, c.ink).fill : c.wash,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Icon name={glyph} role="solo" color={selected || prominent ? solid(c, c.ink).ink : c.ink} />
    </Press>
  );
}

/**
 * A list row's round badge (the ui skill §6): 44 pt, the glyph in ink on its family's badge color, or on wash for an
 * ink thing. Every list's rows lead with it, so medicines, bags and reminders read like entries.
 */
export function GlyphBadge({ glyph, color, muted }: { glyph: Glyph; color?: string; muted?: boolean }) {
  const c = usePalette();
  return (
    <View
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: color ? badge(c, color) : c.wash,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={glyph} role="lead" text="body" color={muted ? c.secondary : c.ink} />
    </View>
  );
}

/** A switch, in Sprig's colors (on is solid ink), that clicks as it turns like every other choice. */
export function Toggle({ value, onValueChange, ...rest }: SwitchProps & { value: boolean }) {
  const c = usePalette();
  return (
    <Switch
      {...switchColors(c, value)}
      {...rest}
      value={value}
      onValueChange={(on) => {
        haptic.select();
        void onValueChange?.(on);
      }}
    />
  );
}

export function LineButton({
  style,
  look = { kind: 'line' },
  compact,
  children,
  disabled,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  look?: ButtonKind;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const c = usePalette();
  let fill: { rest: string; pressed: string } | undefined;
  let experimental_backgroundImage: string | undefined;
  if (look.kind === 'solid') fill = { rest: solid(c, look.color).fill, pressed: pressedSolid(c, look.color) };
  else if (look.kind === 'tinted' && look.colors.length > 1) {
    // Two colors (pee and poop): a gradient, which can't fade between fills; the give says it's pressed.
    experimental_backgroundImage = `linear-gradient(to right, ${look.colors.map((x) => tint(x)).join(', ')})`;
  } else if (look.kind === 'tinted') fill = { rest: tint(look.colors[0]), pressed: tint(look.colors[0], true) };
  else fill = { rest: c.wash, pressed: c.hairline };
  return (
    <Press
      accessibilityRole="button"
      disabled={disabled}
      {...rest}
      fill={fill}
      style={[
        {
          experimental_backgroundImage,
          borderRadius: CORNER,
          paddingVertical: compact ? SPACE.near : SPACE.inset,
          minHeight: 44,
          paddingHorizontal: compact ? SPACE.inset : SPACE.group,
          opacity: disabled ? 0.4 : 1,
          justifyContent: 'center',
        },
        style,
      ]}
    >
      {children}
    </Press>
  );
}

/** A button's label: glyph and text, in the button's ink. */
export function ButtonLabel({
  title,
  glyph,
  color,
  center,
}: {
  title: string;
  glyph?: Glyph;
  color?: string;
  center?: boolean;
}) {
  const c = usePalette();
  const ink = color ?? c.ink;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.near,
        justifyContent: center ? 'center' : 'flex-start',
      }}
    >
      {glyph && <Icon name={glyph} text="subheadline" color={ink} />}
      <Text variant="subheadline" weight={500} color={ink}>
        {title}
      </Text>
    </View>
  );
}

/** A heading's badge: a glyph, the color of its family (none: a wash), and `live` while it runs (outlined). */
export type HeadMark = {
  glyph: Glyph;
  hue?: 'pine' | 'amber' | 'heather' | 'rain' | 'bark' | 'iris' | 'dusk';
  live?: boolean;
};

function HeadBadge({ glyph, hue, live }: HeadMark) {
  const c = usePalette();
  const color = hue && c[hue];
  return (
    <View
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: color ? (live ? tint(color) : badge(c, color)) : c.wash,
        borderWidth: live && color ? 2 : 0,
        borderColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={glyph} role="lead" text="body" color={c.ink} />
    </View>
  );
}

/**
 * A section's heading (the `ui` skill): the title, a one-line status under it, and the section's own
 * controls on the right of the same row.
 */
export function SectionHead({
  title,
  sub,
  saved,
  inline,
  since,
  mark,
  beside,
  children,
}: {
  title: string;
  sub?: string;
  saved?: string | null;
  /**
   * The status on the title's own line, at the right (Today's Feed, Diaper and Sleep): titles line up down the left,
   * what's worth knowing next down the right. The section's own controls, when it has them, take the status's place.
   */
  inline?: boolean;
  /**
   * Inline only: how long since the section's last one, big on the title's line with its word ("1h 32m ago", "2h 43m
   * awake"), and `sub` across the whole width under them: when it was and what ("Left then right at 8:49 AM").
   * Controls take the figure's place; the line stays. `null`: no figure (nothing logged yet, or a one-off tip in the
   * line). The title's line keeps the figure's height either way, so nothing under the heading moves between states.
   */
  since?: { value: string; n: number; word: string } | null;
  /** Inline with `since`: the badge before the title (the last one's glyph and family color; `live` while it runs). */
  mark?: HeadMark;
  /** Inline only: a small control before the figure, kept with it (Feed's Discard while nursing). */
  beside?: ReactNode;
  children?: ReactNode;
}) {
  if (inline && since !== undefined) {
    const controls = Children.toArray(children).length > 0;
    return (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.inset,
          minHeight: 44,
          marginBottom: SPACE.inset,
        }}
      >
        {/* The last one's badge, as History's rows have it: what it was, in its family's color; outlined while one
            runs; the section's own glyph on a wash before anything is logged. */}
        {mark && <HeadBadge {...mark} />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.group }}>
            {/* An unseen figure, no wider than nothing: the title's line is as tall with or without one, so nothing
                below moves between states. */}
            <View
              // Out of the row's gap, so the title starts where the line under it does.
              style={{ width: 0, marginRight: -SPACE.group, overflow: 'hidden' }}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Text variant="title" weight={600} figures>
                0
              </Text>
            </View>
            <Text variant="title3" weight={700} accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
              {title}
            </Text>
            {!controls && since && (
              // How long since, the number a parent looks for: big, on the title's line, its word beside it.
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}
                accessible
                accessibilityLabel={`${since.value} ${since.word}`}
              >
                <SavedMark saved={saved ?? null} />
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.part }}>
                  <Rolling value={since.value} n={since.n} ticking variant="title" weight={600} figures />
                  <Text variant="subheadline" tone="secondary" weight={500} numberOfLines={1}>
                    {since.word}
                  </Text>
                </View>
              </View>
            )}
          </View>
          {sub && (
            // When it was and what: the whole width under the title and the figure, so it doesn't wrap.
            <Swap value={sub}>
              {(l) => (
                // A one-off tip may take two lines; a status takes one.
                <Text variant="footnote" tone="secondary" figures numberOfLines={2}>
                  {l}
                </Text>
              )}
            </Swap>
          )}
        </View>
        {/* Controls, and a small one beside the figure (Discard while something runs), stand at the right across both
            lines, so they don't make the title's line taller and move what's below. */}
        {!controls && beside}
        {controls && <View style={{ flexDirection: 'row', alignItems: 'center' }}>{children}</View>}
      </View>
    );
  }
  if (inline)
    return (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.group,
          minHeight: 44,
          marginBottom: SPACE.inset,
        }}
      >
        <Text variant="title3" weight={700} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
          {Children.toArray(children).length > 0
            ? children
            : sub && (
                <>
                  <SavedMark saved={saved ?? null} />
                  <Swap value={sub} fit>
                    {(line) => (
                      // A one-off tip may take two lines; a status takes one.
                      <Text
                        variant="subheadline"
                        tone="secondary"
                        figures
                        numberOfLines={2}
                        style={{ textAlign: 'right' }}
                      >
                        {line}
                      </Text>
                    )}
                  </Swap>
                </>
              )}
        </View>
      </View>
    );
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.near,
        // As tall as a control only when there is something to line up with it: a heading alone sits on its content.
        minHeight: sub || Children.toArray(children).length > 0 ? 44 : undefined,
        marginBottom: SPACE.inset,
      }}
    >
      <View style={{ flex: 1, gap: SPACE.part }}>
        {/* A long heading beside its controls wraps in two even lines rather than being cut off. */}
        <Text
          variant="title2"
          weight={700}
          accessibilityRole="header"
          numberOfLines={2}
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="standard"
        >
          {title}
        </Text>
        {sub && (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <SavedMark saved={saved ?? null} />
            <Swap value={sub}>
              {(line) => (
                <Text variant="subheadline" tone="secondary" figures numberOfLines={2}>
                  {line}
                </Text>
              )}
            </Swap>
          </View>
        )}
      </View>
      {children}
    </View>
  );
}

/** How long the saved check stays in front of the status line. */
const SAVED_MS = 2600;

/**
 * "It's saved", said where the tap was (docs/motion.md › Saved). When `saved` changes to something new (the id of what
 * was just logged), an ink check lands in front of the section's status line: it opens a space for itself, pops in a
 * hair past its size, stays a moment, then tucks away. Not on the first draw: only what's saved while you watch. The
 * status line beside it rolls to its new words (`Swap`). Reduce Motion: the check is just there, then gone.
 */
function SavedMark({ saved }: { saved: string | null }) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const [first] = useState(saved);
  const open = useSharedValue(0);
  const pop = useSharedValue(0);
  useEffect(() => {
    if (saved === first) return;
    // Taken back (a feed kept going after Done): the mark folds away at once.
    if (saved === null) {
      open.set(reduce ? 0 : withSpring(0, SPRINGS.fold));
      pop.set(reduce ? 0 : withSpring(0, SPRINGS.fold));
      return;
    }
    open.set(reduce ? 1 : withSpring(1, SPRINGS.row));
    pop.set(0);
    pop.set(reduce ? 1 : withDelay(60, withSpring(1, SPRINGS.release)));
    const t = setTimeout(() => {
      open.set(reduce ? 0 : withSpring(0, SPRINGS.fold));
      pop.set(reduce ? 0 : withSpring(0, SPRINGS.fold));
    }, SAVED_MS);
    return () => clearTimeout(t);
  }, [saved, first, reduce, open, pop]);
  const room = useAnimatedStyle(() => ({ width: 22 * Math.max(0, open.value) }));
  const mark = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(0, pop.value) }] }));
  return (
    <Reanimated.View
      style={[{ overflow: 'hidden', height: 18 }, room]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Reanimated.View style={[{ width: 16, height: 18, alignItems: 'center', justifyContent: 'center' }, mark]}>
        <Icon name="check" text="subheadline" color={c.ink} />
      </Reanimated.View>
    </Reanimated.View>
  );
}

/**
 * A line of words that rolls to its new words when they change: the old line rolls up and out as the new one rolls up
 * from below, clipped to the line. Used for status lines, so a change made elsewhere ("Last fed at 7:23 PM") is seen,
 * and for Today's greeting.
 */
export function Swap({
  value,
  still,
  spring = SPRINGS.digit,
  fit,
  children,
}: {
  value: string;
  /** Change in place, without the roll (Midnight's quiet, as under Reduce Motion). */
  still?: boolean;
  /** The roll's spring: `digit` unless something calmer is wanted (Today's greeting rolls on `arrive`). */
  spring?: (typeof SPRINGS)[keyof typeof SPRINGS];
  /** As wide as its words, not the whole row: for a line set at the right of its row. */
  fit?: boolean;
  children: (line: string) => ReactNode;
}) {
  const reduce = useReduceMotion() || !!still;
  const [faces, setFaces] = useState({ cur: value, prev: null as string | null, k: 0 });
  if (value !== faces.cur) setFaces({ cur: value, prev: faces.cur, k: faces.k + 1 });
  const pos = useSharedValue(0);
  const line = useSharedValue(0);
  useEffect(() => {
    if (faces.k === 0) return;
    pos.set(reduce ? faces.k : withSpring(faces.k, spring));
  }, [faces.k, reduce, pos, spring]);
  const prevStyle = useAnimatedStyle(() => ({
    opacity: line.value > 0 && pos.value < faces.k ? 1 : 0,
    transform: [{ translateY: (faces.k - 1 - pos.value) * line.value }],
  }));
  const curStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: line.value > 0 ? (faces.k - pos.value) * line.value : 0 }],
  }));
  return (
    <View style={fit ? { flexShrink: 1, overflow: 'hidden' } : { flex: 1, overflow: 'hidden' }}>
      <Reanimated.View style={curStyle} onLayout={(e) => line.set(e.nativeEvent.layout.height)}>
        {children(faces.cur)}
      </Reanimated.View>
      {faces.prev !== null && (
        <Reanimated.View
          style={[{ position: 'absolute', top: 0, left: 0, right: 0 }, prevStyle]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {children(faces.prev)}
        </Reanimated.View>
      )}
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
    <View style={{ paddingTop: top, paddingBottom: children ? SPACE.inset : 0 }}>
      <Hairline />
      <View style={{ height: title ? SPACE.section : SPACE.near }} />
      {title && (
        <SectionHead title={title} sub={sub}>
          {action}
        </SectionHead>
      )}
      {children}
      {footer && (
        <Text variant="footnote" tone="secondary" style={{ marginTop: SPACE.near }}>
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
    <Press
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      accessibilityHint={hint}
      hitSlop={6}
      fill={selected ? { rest: on.fill, pressed: pressedSolid(c, c.ink) } : { rest: c.wash, pressed: c.hairline }}
      style={{
        minHeight: 44,
        paddingLeft: SPACE.group,
        paddingRight: chevron ? SPACE.inset : SPACE.group,
        borderRadius: PILL,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.part,
        backgroundColor: selected ? on.fill : c.wash,
      }}
    >
      <Text variant="subheadline" weight={600} color={selected ? on.ink : c.ink}>
        {title}
      </Text>
      {chevron && <Icon name="chevron" text="footnote" color={selected ? on.ink : c.ink} />}
    </Press>
  );
}

/**
 * A diaper's glyph: pee, poop, or both in one glyph. Ink, like every glyph in a row or list (its badge carries the
 * color); `colored` draws it in pee's and poop's colors, for a pick button that's a tinted tile of its own.
 */
export function DiaperGlyph({ kind, colored, ...fit }: GlyphFit & { kind: DiaperKind; colored?: boolean }) {
  const c = usePalette();
  const pee = colored ? c.rain : c.ink;
  const poop = colored ? c.bark : c.ink;
  if (kind === 'pee') return <Icon name="pee" {...fit} color={pee} />;
  if (kind === 'poop') return <Icon name="poop" {...fit} color={poop} />;
  // A dry diaper has no pee or poop to color: it's the diaper alone, in iris.
  if (kind === 'dry') return <Icon name="diaper" {...fit} color={colored ? c.iris : c.ink} />;
  return <Icon name="peeAndPoop" {...fit} color={pee} second={poop} />;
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
  const reduce = useReduceMotion();
  const gap = compact ? 2 : 3;
  const index = options.findIndex((o) => o.value === value);
  // The thumb (paper on the wash track) slides to the choice on the `thumb` spring, rather than blinking across.
  const [track, setTrack] = useState(0);
  const at = useSharedValue(index);
  const seen = useSharedValue(0);
  useEffect(() => {
    if (index < 0) return;
    // The first place it's drawn, it's just there.
    at.set(reduce || !seen.get() ? index : withSpring(index, SPRINGS.thumb));
    if (track > 0) seen.set(1);
  }, [index, reduce, track, at, seen]);
  const n = options.length;
  const segment = track > 0 ? (track - 6 - gap * (n - 1)) / n : 0;
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: at.value * (segment + gap) }],
  }));
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(e) => setTrack(e.nativeEvent.layout.width)}
      style={{
        flexDirection: 'row',
        backgroundColor: c.wash,
        borderRadius: CORNER,
        padding: SPACE.part,
        gap,
        width: compact ? COMPACT_WIDTH : undefined,
      }}
    >
      {index >= 0 && segment > 0 && (
        <Reanimated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: 3,
              bottom: 3,
              left: 3,
              width: segment,
              borderRadius: CORNER - 3,
              backgroundColor: c.paper,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: c.hairline,
            },
            thumb,
          ]}
        />
      )}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityLabel={o.glyph ? o.title : undefined}
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) haptic.select();
              onChange(o.value);
            }}
            hitSlop={compact ? { top: 8, bottom: 8 } : undefined}
            style={{
              flex: 1,
              minHeight: compact ? 32 : 38,
              borderRadius: CORNER - 3,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {o.glyph ? (
              <Icon
                name={o.glyph}
                role="solo"
                text="subheadline"
                filled={selected}
                color={selected ? (o.color ?? c.ink) : c.secondary}
              />
            ) : (
              <Text
                variant="subheadline"
                weight={selected ? 600 : 400}
                figures
                color={selected ? (o.color ?? c.ink) : c.secondary}
              >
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
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.near }}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Chip
            key={String(o.value)}
            title={o.title}
            selected={selected}
            surface={surface}
            role="radio"
            hint={selected && optional ? 'Tap again to clear' : undefined}
            onPress={() => {
              haptic.select();
              onChange(selected && optional ? null : o.value);
            }}
          />
        );
      })}
    </View>
  );
}

/** Choices where any number can be picked: each chip turns on and off. `value` keeps the options' order. */
export function ManyChoices<T extends string | number>({
  options,
  value,
  onChange,
  label,
  surface,
}: {
  surface?: Surface;
  options: { value: T; title: string }[];
  value: readonly T[];
  onChange: (v: T[]) => void;
  label: string;
}) {
  return (
    <View accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.near }}>
      {options.map((o) => {
        const selected = value.includes(o.value);
        return (
          <Chip
            key={String(o.value)}
            title={o.title}
            selected={selected}
            surface={surface}
            role="checkbox"
            onPress={() => {
              haptic.select();
              onChange(options.map((x) => x.value).filter((v) => (v === o.value ? !selected : value.includes(v))));
            }}
          />
        );
      })}
    </View>
  );
}

function Chip({
  title,
  selected,
  surface,
  role,
  hint,
  onPress,
}: {
  title: string;
  selected: boolean;
  surface?: Surface;
  role: 'radio' | 'checkbox';
  hint?: string;
  onPress: () => void;
}) {
  const c = usePalette();
  // A picked chip is solid in the surface's ink; at Midnight that's a tint, so its word stays in the ink.
  const ink = surface
    ? selected && !c.night
      ? surface.ink === c.paper
        ? c.ink
        : c.paper
      : surface.ink
    : selected
      ? solid(c, c.ink).ink
      : c.ink;
  return (
    <LineButton
      compact
      look={
        selected
          ? { kind: 'solid', color: surface?.ink ?? c.ink }
          : surface
            ? { kind: 'tinted', colors: [surface.ink] }
            : undefined
      }
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? { selected } : { checked: selected }}
      accessibilityHint={hint}
      onPress={onPress}
      style={{ paddingHorizontal: SPACE.group }}
    >
      <Text variant="subheadline" weight={600} figures color={ink}>
        {title}
      </Text>
    </LineButton>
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

const KNOB = 26;
const MINUTE = 60_000;

/** How finely the ruler's marker moves for a finger going `speed` (points a millisecond): by 5 minutes, or slowed
 *  right down, by the minute. A little apart going up and coming down, so a steady hand doesn't flicker between two. */
function rulerStep(speed: number, was: 1 | 5): 1 | 5 {
  return speed < (was === 1 ? 0.13 : 0.08) ? 1 : 5;
}

/**
 * Minutes back on a timeline, read like one: earlier to the left, the time it counts back from (`end`) at the right.
 * Drag the marker left to go back. It lands on the clock's round times (9:00, 9:05, 9:10), each with a firm click,
 * and on the ruler's two ends; slow right down and it moves by the minute, at a third of the finger's pace, so any
 * minute can be had (the pill over it says which). A tick a minute, taller on the clock's fives, the clock's hours and
 * half hours named under it. The stretch from the marker to the right end is filled: it's the time being added.
 * `onRelease` hears where it was let go.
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
  // The clock's minute `m` minutes back: on the clock's fives it's a round time.
  const round = (m: number) => new Date(end - m * MINUTE).getMinutes() % 5 === 0;
  // Where the marker can land by fives: the round times, and both ends.
  const stops: number[] = [];
  for (let m = min; m <= max; m++) if (m === min || m === max || round(m)) stops.push(m);
  // Pushed past either end: one firm knock, then nothing until it comes back inside.
  const pressing = useRef(false);
  const set = (next: number, over: boolean) => {
    if (over && !pressing.current && next === last.current) haptic.edge();
    pressing.current = over;
    if (next === last.current) return;
    last.current = next;
    if (round(next)) haptic.notch();
    else haptic.select();
    onChange(next);
  };
  const span = () => Math.max(1, box.current.width - KNOB);
  // Minutes back under a finger at `pageX`: left is `max`, right is none.
  const under = (pageX: number) => (1 - (pageX - box.current.x - KNOB / 2) / span()) * max;
  const drag = useRef<{ v: number; x: number; t: number; speed: number; step: 1 | 5 } | null>(null);
  const [step, setStep] = useState<1 | 5 | null>(null);
  const land = (v: number, by: 1 | 5) => {
    const next =
      by === 1
        ? Math.max(min, Math.min(max, Math.round(v)))
        : stops.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), stops[0] ?? min);
    set(next, v < min - 0.5 || v > max + 0.5);
  };
  const grant = (pageX: number, t: number) => {
    // On the marker, it's taken where it is; elsewhere it comes to the finger.
    const onKnob = Math.abs(pageX - box.current.x - (width ? xOf(back) : 0)) <= 24;
    drag.current = { v: onKnob ? back : under(pageX), x: pageX, t, speed: 0.2, step: 5 };
    setStep(5);
    if (!onKnob) land(drag.current.v, 5);
  };
  const move = (pageX: number, at: number) => {
    const d = drag.current;
    if (!d) return;
    const dx = pageX - d.x;
    const dt = Math.max(1, at - d.t);
    // Speed over about the last 50 ms, so slowing down shows at once whatever came before.
    const k = 1 - Math.exp(-dt / 50);
    d.speed = d.speed * (1 - k) + (Math.abs(dx) / dt) * k;
    d.x = pageX;
    d.t = at;
    const next = rulerStep(d.speed, d.step);
    if (next !== d.step) {
      d.step = next;
      setStep(next);
    }
    // Right is fewer minutes back. By the minute it goes at a third of the finger's pace; by fives it drifts back
    // under the finger.
    d.v -= (dx / span()) * max * (d.step === 1 ? 1 / 3 : 1);
    if (d.step === 5) d.v += (under(pageX) - d.v) * 0.2;
    land(d.v, d.step);
  };
  const release = () => {
    if (!drag.current) return;
    drag.current = null;
    setStep(null);
    onRelease?.(last.current);
  };
  const [width, setWidth] = useState(0);
  const xOf = (m: number) => KNOB / 2 + (1 - m / max) * (width - KNOB);
  const x = width ? xOf(back) : 0;
  const ticks = [];
  for (let m = 0; m <= max; m++) {
    const major = round(m);
    ticks.push(
      <View
        key={m}
        style={{
          position: 'absolute',
          left: width ? xOf(m) - 0.5 : 0,
          top: major ? 10 : 16,
          width: 1,
          height: major ? 16 : 8,
          backgroundColor: m <= back ? ink : faint,
        }}
      />,
    );
  }
  // The right end's time, then the clock's hours and half hours that have room beside it and each other; with none,
  // the left end's.
  const WIDE = 80;
  const halves: number[] = [];
  for (let m = 1; m <= max; m++) if (new Date(end - m * MINUTE).getMinutes() % 30 === 0) halves.push(m);
  const named = halves.filter((m) => width && xOf(0) - xOf(m) >= WIDE && xOf(m) >= WIDE / 2);
  const labels = [0, ...(named.length ? named : max > 0 ? [max] : [])];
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
      onResponderGrant={(e) => grant(e.nativeEvent.pageX, e.nativeEvent.timestamp)}
      onResponderMove={(e) => move(e.nativeEvent.pageX, e.nativeEvent.timestamp)}
      onResponderRelease={release}
      onResponderTerminate={release}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{
        min,
        max,
        now: back,
        text: back ? `${back} min earlier, ${timeOf(end - back * MINUTE)}` : `as it was, ${timeOf(end)}`,
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        // Swiping up goes back in time, as dragging left does: to the next round time.
        const up = e.nativeEvent.actionName === 'increment';
        const next = up ? stops.find((m) => m > back) : [...stops].reverse().find((m) => m < back);
        set(next ?? back, next === undefined);
        onRelease?.(last.current);
      }}
      style={{ height: 58, marginTop: SPACE.part }}
    >
      {width > 0 && (
        <>
          <View
            style={{
              position: 'absolute',
              left: KNOB / 2,
              right: KNOB / 2,
              top: 25,
              height: 1,
              backgroundColor: faint,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: x,
              width: Math.max(0, xOf(0) - x),
              top: 24,
              height: 3,
              borderRadius: 2,
              backgroundColor: ink,
            }}
          />
          {ticks}
          {labels.map((m) => {
            const right = m === 0;
            const left = !right && xOf(m) < WIDE / 2;
            return (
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
                  width: WIDE,
                  left: right ? width - WIDE : left ? 0 : xOf(m) - WIDE / 2,
                  textAlign: right ? 'right' : left ? 'left' : 'center',
                }}
              >
                {timeOf(end - m * MINUTE)}
              </Text>
            );
          })}
          {step && (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: -14,
                left: Math.max(-4, Math.min(width - 60, x - 32)),
                width: 64,
                alignItems: 'center',
              }}
            >
              <View style={{ paddingHorizontal: SPACE.near, borderRadius: 9, backgroundColor: ink }}>
                <Text
                  variant="caption"
                  weight={700}
                  figures
                  color={surface ? (c.night ? c.paper : surface.fill) : solid(c, c.ink).ink}
                >
                  {step} min
                </Text>
              </View>
            </View>
          )}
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
