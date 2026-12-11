// Feeding: nursing on either side, or a bottle.
// Idle, it offers the side to start on. While nursing, each side
// keeps its own clock in a tile: tap a side to switch to it, the running one to pause.
// The two layouts are one block whose views move between them (FeedBlock).
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Pressable, type PressableProps, StyleSheet, View } from 'react-native';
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
const clamp = 'clamp' as const;

type Box = { x: number; w: number };

function boxes(width: number) {
  const unit = (width - 2 * GAP) / 4.2;
  const tile = (width - GAP) / 2;
  const tiles: Record<Side, Box> = { left: { x: 0, w: tile }, right: { x: tile + GAP, w: tile } };
  return {
    big: { x: 0, w: 2.2 * unit },
    small: { x: 2.2 * unit + GAP, w: unit },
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
  const [a] = useState(() => ({
    p: new Animated.Value(feed ? 1 : 0),
    l: new Animated.Value(0),
    r: new Animated.Value(0),
    hue: new Animated.Value(0),
    shown: new Animated.Value(!feed || running ? 1 : 0),
    on: { left: new Animated.Value(running === 'left' ? 1 : 0), right: new Animated.Value(running === 'right' ? 1 : 0) },
  }));
  const was = useRef<{ mode: string; running: Side | null; at: Side; next: Side; width: number }>({ mode, running, at: running ?? next, next, width: 0 });

  useEffect(() => {
    if (!width) return;
    const b = boxes(width);
    const prev = was.current;
    const at = running ?? (mode === 'active' && prev.mode === 'active' ? prev.at : next);
    was.current = { mode, running, at, next, width };
    const place = (box: Box, side: Side) => {
      a.l.setValue(box.x);
      a.r.setValue(box.x + box.w);
      a.hue.setValue(side === 'right' ? 1 : 0);
    };
    const fade = (v: Animated.Value, toValue: number, duration: number, delay = 0) =>
      Animated.timing(v, { toValue, duration, delay, easing: Easing.out(Easing.quad), useNativeDriver: false });
    const crawl = (from: Box, to: Box, toSide: Side) => {
      const toRight = to.x + to.w / 2 >= from.x + from.w / 2;
      return [
        Animated.timing(toRight ? a.r : a.l, { toValue: toRight ? to.x + to.w : to.x, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
        Animated.timing(toRight ? a.l : a.r, { toValue: toRight ? to.x : to.x + to.w, duration: 300, delay: 90, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
        Animated.timing(a.hue, { toValue: toSide === 'right' ? 1 : 0, duration: 300, easing: Easing.linear, useNativeDriver: false }),
      ];
    };
    const unfold = (toValue: number) => Animated.spring(a.p, { toValue, speed: 14, bounciness: 3, useNativeDriver: false });

    // First layout, a new width, or Reduce Motion: everything goes straight to where it belongs.
    if (prev.width !== width || reduce) {
      a.p.setValue(mode === 'active' ? 1 : 0);
      place(mode === 'active' ? b.tile[at] : b.big, mode === 'active' ? at : next);
      a.shown.setValue(mode === 'idle' || running ? 1 : 0);
      for (const s of SIDES) a.on[s].setValue(running === s ? 1 : 0);
      return;
    }

    if (prev.mode === 'idle' && mode === 'active') {
      // Started: Start's fill crawls to its tile while the rest unfolds around it.
      const s = running ?? at;
      place(b.big, prev.next);
      a.shown.setValue(1);
      Animated.parallel([unfold(1), ...crawl(b.big, b.tile[s], s), fade(a.on[s], 1, 180, 200)]).start();
      return;
    }

    if (prev.mode === 'active' && mode === 'idle') {
      // Done or Discard: the running fill crawls home to become the next Start button.
      const out = [unfold(0), fade(a.on.left, 0, 120), fade(a.on.right, 0, 120)];
      if (prev.running) {
        Animated.parallel([...out, ...crawl(b.tile[prev.running], b.big, next)]).start();
      } else {
        place(b.big, next);
        a.shown.setValue(0);
        Animated.parallel([...out, fade(a.shown, 1, 220, 120)]).start();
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
      Animated.parallel([fade(a.shown, 0, 160), fade(a.on[prev.at], 0, 160)]).start();
      return;
    }
    if (!prev.running) {
      // Resumed: the fill comes up on the tapped side.
      place(b.tile[running], running);
      Animated.parallel([fade(a.shown, 1, 180), fade(a.on[running], 1, 180)]).start();
      return;
    }
    // Switched sides.
    a.shown.setValue(1);
    Animated.parallel([...crawl(b.tile[prev.running], b.tile[running], running), fade(a.on[prev.running], 0, 150, 60), fade(a.on[running], 1, 180, 150)]).start();
  }, [mode, running, next, width, reduce, a]);

  const p = a.p;
  const tileH = p.interpolate({ inputRange: [0, 1], outputRange: [IDLE_H, TILE_H], extrapolate: clamp });
  const height = p.interpolate({ inputRange: [0, 1], outputRange: [IDLE_H, TILE_H + GAP + ROW_H], extrapolate: clamp });
  const idleOut = p.interpolate({ inputRange: [0, 0.3], outputRange: [1, 0], extrapolate: clamp });
  const activeIn = p.interpolate({ inputRange: [0.45, 1], outputRange: [0, 1], extrapolate: clamp });
  // Pine and amber blend to a muddy olive, so the fill keeps one side's color and turns over at once mid-way.
  const turn = { inputRange: [0, 0.5, 0.501, 1], extrapolate: clamp };
  const fill = a.hue.interpolate({ ...turn, outputRange: [solid(c, c.pine).fill, solid(c, c.pine).fill, solid(c, c.amber).fill, solid(c, c.amber).fill] });
  const outline = a.hue.interpolate({ ...turn, outputRange: [c.pine, c.pine, c.amber, c.amber] });

  const leftOff = !!lastFeed && lastSide(lastFeed) === next;
  const startOther = () => {
    if (!lastFeed) return start(other(next));
    // Starting off the suggested side is allowed, but asked about, since the sides take turns leading.
    Alert.alert(`Start on ${sideName(other(next))}?`, `The last feed finished on ${sideName(next)}, so ${sideName(next)} is up next.`, [
      { text: `Start ${sideName(other(next))}`, onPress: () => start(other(next)) },
      { text: `Start ${sideName(next)}`, onPress: () => start(next) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };
  const discard = () =>
    Alert.alert('Discard this feed?', undefined, [
      { text: 'Discard feed', style: 'destructive', onPress: () => Tracker.discardActiveFeed() },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const b = width ? boxes(width) : null;
  const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const, pointerEvents: 'none' as const };
  const at = (box: Box, h = IDLE_H) => ({ position: 'absolute' as const, top: 0, left: box.x, width: box.w, height: h });
  const startInk = solid(c, sideColor(c, next)).ink;

  return (
    <Animated.View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {b && (
        <>
          {SIDES.map((s) => {
            const from = s === next ? b.big : b.small;
            return (
              <Animated.View
                key={s}
                {...hidden}
                style={{
                  position: 'absolute',
                  top: 0,
                  height: tileH,
                  left: p.interpolate({ inputRange: [0, 1], outputRange: [from.x, b.tile[s].x] }),
                  width: p.interpolate({ inputRange: [0, 1], outputRange: [from.w, b.tile[s].w] }),
                  borderRadius: TILE,
                  backgroundColor: tint(sideColor(c, s)),
                  opacity: Animated.subtract(1, a.on[s]),
                }}
              />
            );
          })}
          <Animated.View
            {...hidden}
            style={{
              position: 'absolute',
              top: 0,
              height: tileH,
              left: a.l,
              width: Animated.subtract(a.r, a.l),
              borderRadius: TILE,
              backgroundColor: fill,
              // At Midnight both sides are tints, so the running one also gets an outline.
              borderWidth: c.night ? 1.5 : 0,
              borderColor: outline,
              opacity: a.shown,
            }}
          />

          {/* Idle faces */}
          <Animated.View {...hidden} style={[at(b.big), { opacity: idleOut, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }]}>
            <Icon name="play" role="lead" color={startInk} />
            <View style={{ flexShrink: 1 }}>
              <Text size={19} weight={600} color={startInk} numberOfLines={1}>
                Start {sideName(next)}
              </Text>
              <Text variant="footnote" color={c.night ? c.ink : c.paper} style={{ opacity: c.night ? 1 : 0.8 }} numberOfLines={1}>
                {!lastFeed ? 'First feed' : leftOff ? 'Where you left off' : `Only ${sideName(other(next)).toLowerCase()} last time`}
              </Text>
            </View>
          </Animated.View>
          <Animated.View {...hidden} style={[at(b.small), { opacity: idleOut, alignItems: 'center', justifyContent: 'center', gap: 4 }]}>
            <Icon name="play" role="solo" text="subheadline" color={sideColor(c, other(next))} />
            <Text variant="subheadline">{sideName(other(next))}</Text>
          </Animated.View>
          <Animated.View
            {...hidden}
            style={[
              at(b.bottle),
              {
                opacity: idleOut,
                borderRadius: TILE,
                backgroundColor: tint(c.heather),
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                transform: [
                  { translateX: p.interpolate({ inputRange: [0, 1], outputRange: [0, 12], extrapolate: clamp }) },
                  { scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.85], extrapolate: clamp }) },
                ],
              },
            ]}
          >
            <Icon name="bottle" role="solo" text="subheadline" color={c.heather} />
            <Text variant="subheadline">Bottle</Text>
          </Animated.View>

          {/* Running faces: each side's idle face, and the running one over it. */}
          {SIDES.map((s) => {
            const seconds = tileFeed ? sideSeconds(tileFeed, s, now) : 0;
            const color = sideColor(c, s);
            return (
              <View key={s} {...hidden} style={at(b.tile[s], TILE_H)}>
                <Animated.View style={[StyleSheet.absoluteFill, { opacity: Animated.multiply(activeIn, Animated.subtract(1, a.on[s])) }]}>
                  <TileFace side={s} seconds={seconds} ink={color} glyph="play" />
                </Animated.View>
                <Animated.View style={[StyleSheet.absoluteFill, { opacity: Animated.multiply(activeIn, a.on[s]) }]}>
                  <TileFace side={s} seconds={seconds} ink={solid(c, color).ink} glyph="pause" />
                </Animated.View>
              </View>
            );
          })}

          <Animated.View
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
              gap: 8,
              opacity: activeIn,
              transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
            }}
          >
            <LineButton
              look={{ kind: 'solid', color: c.moss }}
              style={{ flex: 1.4, minHeight: ROW_H, borderRadius: 14 }}
              onPress={() => {
                Tracker.finish();
                tap();
              }}
              accessibilityHint={tileFeed ? `Saves the feed, started ${time(tileFeed.at)}` : undefined}
            >
              <ButtonLabel title="Done" glyph="check" color={solid(c, c.moss).ink} center />
            </LineButton>
            <LineButton style={{ flex: 1, minHeight: ROW_H, borderRadius: 14 }} onPress={discard} accessibilityLabel="Discard feed">
              <ButtonLabel title="Discard" center />
            </LineButton>
          </Animated.View>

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
                  accessibilityValue={{ text: on ? `Running, ${duration(seconds)}` : duration(seconds) }}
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
                accessibilityHint={
                  !lastFeed ? 'First feed' : leftOff ? 'Suggested: the last feed finished on this side' : 'Suggested: the last feed used only the other side'
                }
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
                onPress={() => router.push({ pathname: '/event', params: { kind: 'bottle' } })}
                accessibilityLabel="Log a bottle"
                accessibilityHint="Opens a sheet to pick the contents and amount"
              />
            </>
          )}
        </>
      )}
    </Animated.View>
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
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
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
      { text: 'Discard bottle', style: 'destructive', onPress: () => Tracker.discardBottle() },
      { text: 'Cancel', style: 'cancel' },
    ]);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ flex: 1, gap: 2 }} accessible>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.berry }} />
            <Text variant="subheadline" weight={600} color={c.heather}>
              Bottle{bottle.contents ? ` of ${contentsTitle(bottle.contents).toLowerCase()}` : ''}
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
          onPress={() => router.push({ pathname: '/event', params: { id: bottle.id } })}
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
        Animated.timing(angle, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(angle, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, angle]);
  const rotate = angle.interpolate({ inputRange: [0, 1], outputRange: reduce ? ['0deg', '0deg'] : ['-24deg', '-8deg'] });
  return (
    <Animated.View style={{ marginBottom: 8, transform: [{ rotate }], transformOrigin: 'bottom' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Icon name="bottle" size={34} color={c.heather} />
    </Animated.View>
  );
}
