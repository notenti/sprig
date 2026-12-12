// Feeding: nursing on either side, or a bottle.
// Idle, it offers the side to start on. While nursing, each side
// keeps its own clock in a tile: tap a side to switch to it, the running one to pause.
// The two layouts are one block whose views move between them (FeedBlock).
import { router } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing as RNEasing, Pressable, type PressableProps, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import Reanimated, { Easing, Extrapolation, interpolate, type SharedValue, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { contentsTitle } from '../../data/describe';
import { clock, duration, time } from '../../data/format';
import { elapsed, lastSide, other, runningSide, sideName, sideSeconds } from '../../data/model';
import type { EventEntry, FeedEntry, Side } from '../../data/schema';
import * as Tracker from '../../data/tracker';
import { ButtonLabel, LineButton, SideHeart, tap, useNow } from '../../ui/components';
import { tint } from '../../ui/palette';
import { Icon, sideColor, solid, Text, TILE, usePalette, useReduceMotion } from '../../ui/theme';

type Props = {
  feed: FeedEntry | undefined;
  lastFeed: FeedEntry | undefined;
  lastBottle: EventEntry | undefined;
  runningBottle: EventEntry | undefined;
};

export function FeedSection(p: Props) {
  if (!p.feed && p.runningBottle) return <BottleRunning bottle={p.runningBottle} />;
  return <FeedBlock feed={p.feed} lastFeed={p.lastFeed} />;
}

function start(side: Side) {
  Tracker.tap(side);
  tap();
}

// MARK: The feed block
//
// Idle (Start, the other side, Bottle) and running (a tile per side, Done and Discard) are one set
// of views that move between the two layouts, so starting or finishing a feed never jumps. The
// running side's fill is one shape: it moves like an inchworm, its leading edge reaching for where
// it's going and the trailing edge letting go and following, whether it's switching sides, leaving
// Start for its tile, or going home to become the next Start button.

const GAP = 8;
const IDLE_H = 76;
const TILE_H = 96;
const ROW_H = 52;
const SIDES: Side[] = ['left', 'right'];
/** The radius of the new color's circle at full size: big enough to cover the block from anywhere in it. */
const ripple = (width: number) => Math.hypot(width, TILE_H);

type Box = { x: number; w: number };

// Each side keeps its place on screen: Left's button is always left of Right's, idle or running, so
// Start Right sits to the right of the small Left button. Bottle stays at the end.
function boxes(width: number, next: Side) {
  const unit = (width - 2 * GAP) / 4.2;
  const first = next === 'left' ? 2.2 * unit : unit;
  const tile = (width - GAP) / 2;
  const tiles: Record<Side, Box> = {
    left: { x: 0, w: tile },
    right: { x: tile + GAP, w: tile },
  };
  return {
    big: { x: next === 'left' ? 0 : first + GAP, w: 2.2 * unit },
    small: { x: next === 'left' ? first + GAP : 0, w: unit },
    bottle: { x: 3.2 * unit + 2 * GAP, w: unit },
    tile: tiles,
  };
}

function FeedBlock({ feed, lastFeed }: { feed: FeedEntry | undefined; lastFeed: FeedEntry | undefined }) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const now = useNow(1000);
  const mode = feed ? 'active' : 'idle';
  const running = feed ? runningSide(feed) : null;
  // The idle layout, held while a feed runs: the views leave from it and go back to it.
  const suggested = Tracker.suggested();
  const [next, setNext] = useState(suggested);
  if (!feed && next !== suggested) setNext(suggested);
  // The tiles show the feed that just finished while they fold away.
  const tileFeed = feed ?? lastFeed;

  const [width, setWidth] = useState(0);
  // Every value here animates on the UI thread (Reanimated), so the motion keeps its frames while
  // JavaScript is busy saving the tap and redrawing the widgets.
  const a = {
    p: useSharedValue(feed ? 1 : 0),
    // The labels of each layout, which wait for the fill to move off them.
    faces: useSharedValue(feed ? 1 : 0),
    idle: useSharedValue(feed ? 0 : 1),
    // Done and Discard: 0 off the block's edges, 1 in place under the tiles.
    row: useSharedValue(feed ? 1 : 0),
    l: useSharedValue(0),
    r: useSharedValue(0),
    hue: useSharedValue(0),
    // The new side's color spreading through the fill as a circle from the middle of the tile it's
    // going to: its scale, its side, and that middle.
    flow: useSharedValue(0),
    ink: useSharedValue(0),
    cx: useSharedValue(0),
    shown: useSharedValue(!feed || running ? 1 : 0),
    // A side's solid color on its idle button, which drains to the tint when the other side is started.
    solidLeft: useSharedValue(0),
    solidRight: useSharedValue(0),
    onLeft: useSharedValue(running === 'left' ? 1 : 0),
    onRight: useSharedValue(running === 'right' ? 1 : 0),
  };
  const on: Record<Side, SharedValue<number>> = { left: a.onLeft, right: a.onRight };
  const drain: Record<Side, SharedValue<number>> = { left: a.solidLeft, right: a.solidRight };
  const was = useRef<{
    mode: string;
    running: Side | null;
    at: Side;
    next: Side;
    width: number;
  }>({ mode, running, at: running ?? next, next, width: 0 });

  useEffect(() => {
    if (!width) return;
    const prev = was.current;
    const b = boxes(width, next);
    // The idle layout the block is leaving, which a new suggestion may have mirrored.
    const from = boxes(width, prev.next);
    const at = running ?? (mode === 'active' && prev.mode === 'active' ? prev.at : next);
    was.current = { mode, running, at, next, width };
    const place = (box: Box, side: Side) => {
      a.l.set(box.x);
      a.r.set(box.x + box.w);
      a.hue.set(side === 'right' ? 1 : 0);
      a.flow.set(0);
    };
    const fade = (v: SharedValue<number>, to: number, duration: number, delay = 0) =>
      v.set(
        withDelay(
          delay,
          withTiming(to, {
            duration,
            easing: Easing.out(Easing.quad),
          }),
        ),
      );
    const crawl = (from: Box, to: Box, fromSide: Side, toSide: Side) => {
      const toRight = to.x + to.w / 2 >= from.x + from.w / 2;
      const toHue = toSide === 'right' ? 1 : 0;
      a.hue.set(fromSide === 'right' ? 1 : 0);
      a.flow.set(0);
      a.ink.set(toHue);
      // The new color ripples out from the middle of where the fill is going, like a drop landing,
      // until it covers everything the fill passes over; then it's simply the fill's color. At
      // Midnight the fill is a tint, and two tints would mix, so it turns over at once.
      const cx = to.x + to.w / 2;
      const reach = Math.hypot(Math.max(...[from.x, from.x + from.w, to.x, to.x + to.w].map((x) => Math.abs(x - cx))), TILE_H / 2) + 2;
      a.cx.set(cx);
      if (fromSide === toSide) a.hue.set(toHue);
      else if (c.night) a.hue.set(withTiming(toHue, { duration: 300, easing: Easing.linear }));
      else {
        const { hue, flow } = a;
        flow.set(
          withDelay(
            20,
            withTiming(reach / ripple(width), { duration: 440, easing: Easing.out(Easing.quad) }, (done) => {
              if (!done) return;
              hue.set(toHue);
              flow.set(0);
            }),
          ),
        );
      }
      const [head, tail] = toRight ? [a.r, a.l] : [a.l, a.r];
      head.set(
        withTiming(toRight ? to.x + to.w : to.x, {
          duration: 260,
          easing: Easing.out(Easing.cubic),
        }),
      );
      tail.set(
        withDelay(
          90,
          withTiming(toRight ? to.x : to.x + to.w, {
            duration: 300,
            easing: Easing.inOut(Easing.cubic),
          }),
        ),
      );
    };
    // Critically damped (damping = 2 * sqrt(stiffness * mass)), so the block settles without overshooting and
    // nothing bobs into place. The mass is given because Reanimated 4 otherwise assumes 4.
    const unfold = (to: number) => a.p.set(withSpring(to, { stiffness: 220, damping: 30, mass: 1 }));

    // First layout, a new width, or Reduce Motion: everything goes straight to where it belongs.
    if (prev.width !== width || reduce) {
      a.p.set(mode === 'active' ? 1 : 0);
      a.faces.set(mode === 'active' ? 1 : 0);
      a.idle.set(mode === 'active' ? 0 : 1);
      a.row.set(mode === 'active' ? 1 : 0);
      place(mode === 'active' ? b.tile[at] : b.big, mode === 'active' ? at : next);
      a.shown.set(mode === 'idle' || running ? 1 : 0);
      for (const s of SIDES) on[s].set(running === s ? 1 : 0);
      return;
    }

    if (prev.mode === 'idle' && mode === 'active') {
      // Started: the fill crawls from the tapped button to its tile while the rest unfolds around it.
      const s = running ?? at;
      unfold(1);
      if (s === prev.next) {
        place(from.big, s);
        a.shown.set(1);
        crawl(from.big, b.tile[s], s, s);
      } else {
        // The other side: its own button fills in its own color and grows into its tile, while the
        // Start button drains to its tint. Neither color ever turns into the other.
        drain[prev.next].set(1);
        fade(drain[prev.next], 0, 220);
        place(from.small, s);
        a.shown.set(0);
        fade(a.shown, 1, 120);
        crawl(from.small, b.tile[s], s, s);
      }
      fade(a.idle, 0, 100);
      fade(a.faces, 1, 200, 320);
      // Done from the left and Discard from the right, meeting under the tiles as the block grows.
      a.row.set(
        withDelay(
          60,
          withTiming(1, {
            duration: 360,
            easing: Easing.out(Easing.cubic),
          }),
        ),
      );
      on[s].set(1);
      return;
    }

    if (prev.mode === 'active' && mode === 'idle') {
      // Done or Discard: the running fill crawls home to become the next Start button.
      unfold(0);
      // They leave the way they came, a little quicker than they arrived.
      a.row.set(
        withTiming(0, {
          duration: 220,
          easing: Easing.in(Easing.quad),
        }),
      );
      fade(a.faces, 0, 120);
      fade(a.idle, 1, 200, 300);
      fade(a.onLeft, 0, 260, 60);
      fade(a.onRight, 0, 260, 60);
      if (prev.running) crawl(b.tile[prev.running], b.big, prev.running, next);
      else {
        place(b.big, next);
        a.shown.set(0);
        fade(a.shown, 1, 220, 120);
      }
      return;
    }

    if (mode === 'idle') {
      // A partner's feed can change which side is suggested.
      if (prev.next !== next) place(b.big, next);
      return;
    }

    if (prev.running === running) return;
    if (!running) {
      // Paused: the fill lets go where it is.
      fade(a.shown, 0, 160);
      fade(on[prev.at], 0, 160);
      return;
    }
    if (!prev.running) {
      // Resumed: the fill comes up on the tapped side.
      place(b.tile[running], running);
      fade(a.shown, 1, 180);
      fade(on[running], 1, 180);
      return;
    }
    // Switched sides.
    a.shown.set(1);
    crawl(b.tile[prev.running], b.tile[running], prev.running, running);
    fade(on[prev.running], 0, 150, 60);
    fade(on[running], 1, 180, 150);
    // The shared values keep their identity across renders, so they are not listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, running, next, width, reduce, c.night]);

  // Pine and amber blend to a muddy olive, so colors never mix: each is a whole side's color.
  const pine = solid(c, c.pine).fill;
  const amber = solid(c, c.amber).fill;
  const night = c.night;
  const linePine = c.pine;
  const lineAmber = c.amber;
  const ripD = ripple(width) * 2;
  const blockStyle = useAnimatedStyle(() => ({
    height: interpolate(a.p.get(), [0, 1], [IDLE_H, TILE_H + GAP + ROW_H], Extrapolation.CLAMP),
  }));
  const fillStyle = useAnimatedStyle(() => ({
    left: a.l.get(),
    width: a.r.get() - a.l.get(),
    height: interpolate(a.p.get(), [0, 1], [IDLE_H, TILE_H], Extrapolation.CLAMP),
    backgroundColor: a.hue.get() < 0.5 ? pine : amber,
    // At Midnight both sides are tints, so the running one also gets an outline.
    borderWidth: night ? 1.5 : 0,
    borderColor: a.hue.get() < 0.5 ? linePine : lineAmber,
    opacity: a.shown.get(),
  }));
  const circleStyle = useAnimatedStyle(() => ({
    left: a.cx.get() - a.l.get() - ripD / 2,
    backgroundColor: a.ink.get() < 0.5 ? pine : amber,
    transform: [{ scale: a.flow.get() }],
  }));
  const bottleStyle = useAnimatedStyle(() => ({
    opacity: a.idle.get(),
    transform: [
      {
        translateX: interpolate(a.p.get(), [0, 1], [0, 12], Extrapolation.CLAMP),
      },
      {
        scale: interpolate(a.p.get(), [0, 1], [1, 0.85], Extrapolation.CLAMP),
      },
    ],
  }));
  // Done takes 1.4 parts of the row and Discard 1, with an 8 pt gap; each starts just past its own edge.
  const doneW = ((width - GAP) * 1.4) / 2.4;
  const doneStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (a.row.get() - 1) * (doneW + 12) }],
  }));
  const discardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (1 - a.row.get()) * (width - doneW + 12) }],
  }));

  const leftOff = !!lastFeed && lastSide(lastFeed) === next;
  const startOther = () => {
    if (!lastFeed) return start(other(next));
    // Starting off the suggested side is allowed, but asked about, since the sides take turns leading.
    Alert.alert(`Start on ${sideName(other(next))}?`, `The last feed finished on ${sideName(next)}, so ${sideName(next)} is up next.`, [
      {
        text: `Start ${sideName(other(next))}`,
        onPress: () => start(other(next)),
      },
      { text: `Start ${sideName(next)}`, onPress: () => start(next) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };
  const discard = () =>
    Alert.alert('Discard this feed?', undefined, [
      {
        text: 'Discard feed',
        style: 'destructive',
        onPress: () => Tracker.discardActiveFeed(),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const b = width ? boxes(width, next) : null;
  const at = (box: Box, h = IDLE_H) => ({
    position: 'absolute' as const,
    top: 0,
    left: box.x,
    width: box.w,
    height: h,
  });
  const startInk = solid(c, sideColor(c, next)).ink;

  return (
    // Clipped to its height, so Done and Discard are uncovered as the block grows, not drawn over Diaper.
    <Reanimated.View style={[{ overflow: 'hidden' }, blockStyle]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {b && (
        <>
          {SIDES.map((s) => (
            <SideBase
              key={s}
              p={a.p}
              on={on[s]}
              solid={drain[s]}
              from={s === next ? b.big : b.small}
              to={b.tile[s]}
              color={tint(sideColor(c, s))}
              solidColor={solid(c, sideColor(c, s)).fill}
            />
          ))}
          <Reanimated.View
            {...hidden}
            style={[
              {
                position: 'absolute',
                top: 0,
                borderRadius: TILE,
                overflow: 'hidden',
              },
              fillStyle,
            ]}
          >
            {/* The new color's circle, centered on the middle of the tile the fill is going to; the fill clips it. */}
            <Reanimated.View
              style={[
                {
                  position: 'absolute',
                  top: TILE_H / 2 - ripD / 2,
                  width: ripD,
                  height: ripD,
                  borderRadius: ripD / 2,
                },
                circleStyle,
              ]}
            />
          </Reanimated.View>

          {/* Idle faces */}
          <Faded
            value={a.idle}
            style={[
              at(b.big),
              {
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                paddingHorizontal: 16,
              },
            ]}
          >
            <Icon name="play" role="lead" color={startInk} />
            <View style={{ flexShrink: 1 }}>
              <Text size={19} weight={600} color={startInk} numberOfLines={1}>
                Start {sideName(next)}
              </Text>
              <Text variant="footnote" color={c.night ? c.ink : c.paper} style={{ opacity: c.night ? 1 : 0.8 }} numberOfLines={1}>
                {!lastFeed ? 'First feed' : leftOff ? 'Where you left off' : `Only ${sideName(other(next)).toLowerCase()} last time`}
              </Text>
            </View>
          </Faded>
          <Faded
            value={a.idle}
            style={[
              at(b.small),
              {
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
              },
            ]}
          >
            <Icon name="play" role="solo" text="subheadline" color={sideColor(c, other(next))} />
            <Text variant="subheadline">{sideName(other(next))}</Text>
          </Faded>
          <Reanimated.View
            {...hidden}
            style={[
              at(b.bottle),
              {
                borderRadius: TILE,
                backgroundColor: tint(c.heather),
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
              },
              bottleStyle,
            ]}
          >
            <Icon name="bottle" role="solo" text="subheadline" color={c.heather} />
            <Text variant="subheadline">Bottle</Text>
          </Reanimated.View>

          {/* Running faces: each side's idle face, and the running one over it. */}
          {SIDES.map((s) => {
            const seconds = tileFeed ? sideSeconds(tileFeed, s, now) : 0;
            const color = sideColor(c, s);
            return (
              <View key={s} {...hidden} style={at(b.tile[s], TILE_H)}>
                <Faded value={a.faces} times={on[s]} invert style={StyleSheet.absoluteFill}>
                  <TileFace side={s} seconds={seconds} ink={color} glyph="play" />
                </Faded>
                <Faded value={a.faces} times={on[s]} style={StyleSheet.absoluteFill}>
                  <TileFace side={s} seconds={seconds} ink={solid(c, color).ink} glyph="pause" />
                </Faded>
              </View>
            );
          })}

          <View
            pointerEvents={feed ? 'box-none' : 'none'}
            accessibilityElementsHidden={!feed}
            importantForAccessibility={feed ? 'auto' : 'no-hide-descendants'}
            style={{
              position: 'absolute',
              top: TILE_H + GAP,
              left: 0,
              right: 0,
              height: ROW_H,
              flexDirection: 'row',
              gap: GAP,
            }}
          >
            <Reanimated.View style={[{ flex: 1.4 }, doneStyle]}>
              <LineButton
                look={{ kind: 'solid', color: c.moss }}
                style={{ minHeight: ROW_H, borderRadius: 14 }}
                onPress={() => {
                  Tracker.finish();
                  tap();
                }}
                accessibilityHint={tileFeed ? `Saves the feed, started ${time(tileFeed.at)}` : undefined}
              >
                <ButtonLabel title="Done" glyph="check" color={solid(c, c.moss).ink} center />
              </LineButton>
            </Reanimated.View>
            <Reanimated.View style={[{ flex: 1 }, discardStyle]}>
              <LineButton style={{ minHeight: ROW_H, borderRadius: 14 }} onPress={discard} accessibilityLabel="Discard feed">
                <ButtonLabel title="Discard" center />
              </LineButton>
            </Reanimated.View>
          </View>

          {/* What a tap does, in the layout the block is in now. */}
          {feed ? (
            SIDES.map((s) => {
              const on = running === s;
              const seconds = sideSeconds(feed, s, now);
              return (
                <Hit
                  key={s}
                  box={b.tile[s]}
                  height={TILE_H}
                  pressedColor={on ? tint(c.paper, true) : tint(sideColor(c, s))}
                  onPress={() => start(s)}
                  accessibilityLabel={`${sideName(s)} side`}
                  accessibilityValue={{
                    text: on ? `Running, ${duration(seconds)}` : duration(seconds),
                  }}
                  accessibilityHint={on ? 'Pauses the timer' : 'Switches to this side'}
                />
              );
            })
          ) : (
            <>
              <Hit
                box={b.big}
                height={IDLE_H}
                pressedColor={tint(c.paper, true)}
                onPress={() => start(next)}
                accessibilityLabel={`Start ${sideName(next).toLowerCase()} side`}
                accessibilityHint={!lastFeed ? 'First feed' : leftOff ? 'Suggested: the last feed finished on this side' : 'Suggested: the last feed used only the other side'}
              />
              <Hit
                box={b.small}
                height={IDLE_H}
                pressedColor={tint(sideColor(c, other(next)))}
                onPress={startOther}
                accessibilityLabel={`Start ${sideName(other(next)).toLowerCase()} side instead`}
                accessibilityHint={lastFeed ? `Asks first, since ${sideName(next).toLowerCase()} is up next` : undefined}
              />
              <Hit
                box={b.bottle}
                height={IDLE_H}
                pressedColor={tint(c.heather)}
                onPress={() =>
                  router.push({
                    pathname: '/event',
                    params: { kind: 'bottle' },
                  })
                }
                accessibilityLabel="Log a bottle"
                accessibilityHint="Opens a sheet to pick the contents and amount"
              />
            </>
          )}
        </>
      )}
    </Reanimated.View>
  );
}

const hidden = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants' as const,
  pointerEvents: 'none' as const,
};

/** A side's tint, sliding between its idle slot and its tile, hidden under the fill while that side runs. */
function SideBase({
  p,
  on,
  solid: solidness,
  from,
  to,
  color,
  solidColor,
}: {
  p: SharedValue<number>;
  on: SharedValue<number>;
  solid: SharedValue<number>;
  from: Box;
  to: Box;
  color: string;
  solidColor: string;
}) {
  const style = useAnimatedStyle(() => ({
    left: interpolate(p.get(), [0, 1], [from.x, to.x]),
    width: interpolate(p.get(), [0, 1], [from.w, to.w]),
    height: interpolate(p.get(), [0, 1], [IDLE_H, TILE_H], Extrapolation.CLAMP),
    opacity: 1 - on.get(),
  }));
  const solidStyle = useAnimatedStyle(() => ({ opacity: solidness.get() }));
  return (
    <Reanimated.View
      {...hidden}
      style={[
        {
          position: 'absolute',
          top: 0,
          borderRadius: TILE,
          backgroundColor: color,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Reanimated.View style={[StyleSheet.absoluteFill, { backgroundColor: solidColor }, solidStyle]} />
    </Reanimated.View>
  );
}

/** Views faded by a value (times another, or one minus it when inverted). */
function Faded({
  value,
  times,
  invert,
  style,
  children,
}: {
  value: SharedValue<number>;
  times?: SharedValue<number>;
  invert?: boolean;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const fade = useAnimatedStyle(() => {
    const t = times ? times.get() : 1;
    return { opacity: value.get() * (invert ? 1 - t : t) };
  });
  return (
    <Reanimated.View {...hidden} style={[style, fade]}>
      {children}
    </Reanimated.View>
  );
}

/** A tap target over the block's drawing, darkened a little while pressed. */
function Hit({ box, height, pressedColor, ...rest }: PressableProps & { box: Box; height: number; pressedColor: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      style={({ pressed }) => ({
        position: 'absolute',
        top: 0,
        left: box.x,
        width: box.w,
        height,
        borderRadius: TILE,
        backgroundColor: pressed ? pressedColor : 'transparent',
      })}
    />
  );
}

function TileFace({ side, seconds, ink, glyph }: { side: Side; seconds: number; ink: string; glyph: 'play' | 'pause' }) {
  return (
    <View
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 12,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <SideHeart side={side} role="lead" text="subheadline" tintColor={ink} />
          <Text variant="subheadline" weight={600} color={ink}>
            {sideName(side)}
          </Text>
        </View>
        <Text size={32} weight={600} figures color={ink} numberOfLines={1} adjustsFontSizeToFit>
          {clock(seconds)}
        </Text>
      </View>
      <View style={{ opacity: 0.8 }}>
        <Icon name={glyph} role="solo" text="footnote" color={ink} />
      </View>
    </View>
  );
}

// MARK: Bottle being timed

function BottleRunning({ bottle }: { bottle: EventEntry }) {
  const c = usePalette();
  const now = useNow(1000);
  const discard = () =>
    Alert.alert('Discard this bottle?', undefined, [
      {
        text: 'Discard bottle',
        style: 'destructive',
        onPress: () => Tracker.discardBottle(),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ flex: 1, gap: 2 }} accessible>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: c.berry,
              }}
            />
            <Text variant="subheadline" weight={600} color={c.heather}>
              Bottle
              {bottle.contents ? ` of ${contentsTitle(bottle.contents).toLowerCase()}` : ''}
            </Text>
          </View>
          <Text size={44} weight={500} figures>
            {clock(elapsed(bottle, now))}
          </Text>
        </View>
        <TippingBottle />
      </View>
      <Text variant="footnote" tone="secondary">
        Started {time(bottle.at)}
      </Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <LineButton
          style={{ flex: 1 }}
          look={{ kind: 'solid', color: c.heather }}
          onPress={() =>
            router.push({
              pathname: '/event',
              params: { id: bottle.id },
            })
          }
          accessibilityHint="Stops the timer and asks how much was fed"
        >
          <ButtonLabel title="Done" glyph="check" color={solid(c, c.heather).ink} center />
        </LineButton>
        <LineButton onPress={discard} accessibilityLabel="Discard bottle">
          <Icon name="trash" role="solo" text="subheadline" color={c.secondary} />
        </LineButton>
      </View>
    </View>
  );
}

/** The bottle tips back and forth while it's being fed. Still with Reduce Motion, and at Midnight. */
function TippingBottle() {
  const c = usePalette();
  const reduce = useReduceMotion() || c.night;
  const [angle] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) {
      angle.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(angle, {
          toValue: 1,
          duration: 1100,
          easing: RNEasing.inOut(RNEasing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(angle, {
          toValue: 0,
          duration: 1100,
          easing: RNEasing.inOut(RNEasing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, angle]);
  const rotate = angle.interpolate({
    inputRange: [0, 1],
    outputRange: reduce ? ['0deg', '0deg'] : ['-24deg', '-8deg'],
  });
  return (
    <Animated.View
      style={{
        marginBottom: 8,
        transform: [{ rotate }],
        transformOrigin: 'bottom',
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon name="bottle" size={34} color={c.heather} />
    </Animated.View>
  );
}
