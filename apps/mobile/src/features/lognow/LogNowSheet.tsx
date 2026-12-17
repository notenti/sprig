// The + sheet: everything Today doesn't show, one tap each. Sleep and tummy time are big tiles that start their timer
// now; the rest are rows that open their editor at now. "From earlier" adds anything, feeds and diapers too, at a past
// time. Holding any of them adds it to Shortcuts on Today. While it's held the item rises and says "Adding to
// Shortcuts", the rest of the sheet steps back and taps build up under the finger;
// then the sheet collapses toward a slot in Shortcuts on Today, fading as it goes. Keep holding and the item stays under the finger, as the
// tile it becomes: carry it over Shortcuts to pick its place, and let go to drop it there (or at the end).
//
// It's drawn by Today, not as a native form sheet, so its frame can fold into the slot. It stays mounted, hidden,
// so + opens it at once and a quick tap can't land on Today underneath.
import { ForBaby } from '../babies/ForBaby';
import { MenuView } from '@react-native-menu/menu';
import { haptic } from '../../ui/haptics';
import { router } from 'expo-router';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Press } from '../../ui/press';
import Reanimated, {
  Easing,
  Extrapolation,
  interpolate,
  interpolateColor,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SPRINGS } from '../../ui/physics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { KIND_TITLES } from '../../data/describe';
import { clock } from '../../data/format';
import { KIND_ORDER } from '../../data/groups';
import { useEntries } from '../../data/log';
import { elapsed } from '../../data/model';
import { otherNames, runningEvent } from '../../data/queries';
import { inFreezer, useMilkBags } from '../../data/milkBags';
import * as Units from '../../data/units';
import type { EventKind } from '../../data/schema';
import {
  entryKindOf,
  isTimerKind,
  logNow,
  namedKind,
  ROW_KINDS,
  shortcutTitle,
  TIMER_KINDS,
  type ShortcutKind,
  type TimerKind,
} from '../../data/shortcuts';
import { HOLD_MS, SHORTCUTS_TITLE, TileFace } from '../today/Shortcuts';
import { shortcutCaption } from '../today/Upcoming';
import { Hairline, useNow } from '../../ui/components';
import { CORNER, Icon, kindColor, Text, TILE, usePalette, SPACE } from '../../ui/theme';
import { badge } from '../../ui/palette';

export type Rect = { x: number; y: number; width: number; height: number };

/** The fold: quick to leave, slow to arrive, and no overshoot, so it lands without a wobble. */
const FOLD = { duration: 540, easing: Easing.bezier(0.2, 0.8, 0.2, 1) };
/** The carried item shrinking to its tile's size. */
const GRAB = { duration: 260, easing: Easing.out(Easing.cubic) };
const SLIDE_IN = SPRINGS.sheet;
/** The press, then the rise: the item dips a touch as it's pressed and grows over the rest of the hold. */
const HOLD_EASE = Easing.bezier(0.3, 0, 0.5, 1);
// The sheet holds still under the finger until the hold lands. It used to lean down toward Today over the hold, but
// moving a scroll view under a resting finger reads as a scroll to Android (the finger moves up in the list's own
// frame), so a hold with the slightest upward drift was taken over by the list and never added anything.

/** The item being held (`kind`), how far into the hold (`p`, 0 to 1), whether it can be added (`ok`), and the clear after it. */
type Hold = {
  kind: SharedValue<string>;
  p: SharedValue<number>;
  ok: SharedValue<number>;
  clear: SharedValue<number>;
  gone: SharedValue<number>;
};

export function LogNowSheet(props: {
  open: boolean;
  shortcuts: ShortcutKind[];
  /** Closed by the user, or left for another sheet: Today hides it. */
  onClose: () => void;
  /** Held long enough: Today opens the slot (`landing`) and answers with `target`. */
  onPin: (kind: ShortcutKind) => void;
  /** The held item is carried to (x, y) on screen: Today moves the slot to the place under it, and a new `target`. */
  onCarry: (x: number, y: number) => void;
  landing: ShortcutKind | null;
  /** Where the held item goes, in this sheet's own coordinates (the screen). */
  target: Rect | null;
  /** The fold reached the slot. */
  onFolded: () => void;
}) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const log = useEntries();
  // Each name given to something else is a row of its own, just above Something else, so it can be held onto Today.
  const names = useMemo(() => otherNames(log), [log]);
  const rowKinds = useMemo<ShortcutKind[]>(
    () => ROW_KINDS.flatMap((k) => (k === 'other' ? [...names.map(namedKind), k] : [k])),
    [names],
  );
  const now = useNow(60_000);
  const [root, setRoot] = useState({ width: 0, height: 0 });
  const [contentH, setContentH] = useState(0);
  const pinning = props.landing;
  // The rest of the sheet has cleared after a hold (for the item it was held for).
  const [cleared, setCleared] = useState<ShortcutKind | null>(null);
  // Closing: a hold that lands now is ignored.
  const closing = useSharedValue(false);

  // The sheet: open (1) or not (0), dragged down by `drag`; then, folding, its frame.
  const open = useSharedValue(0);
  const drag = useSharedValue(0);
  const fold = useSharedValue(0); // 0 docked, 1 folding
  const frame = {
    x: useSharedValue(0),
    y: useSharedValue(0),
    w: useSharedValue(0),
    h: useSharedValue(0),
    r: useSharedValue(26),
  };
  const contentOp = useSharedValue(1);
  // The sheet itself, which fades as it collapses: only the item is seen to travel, never a blank panel.
  const sheetOp = useSharedValue(1);
  const faceOp = useSharedValue(0);
  const itemOp = useSharedValue(1);
  const wash = useSharedValue(0);
  const hold: Hold = {
    kind: useSharedValue(''),
    p: useSharedValue(0),
    ok: useSharedValue(1),
    clear: useSharedValue(0),
    gone: useSharedValue(0),
  };
  // The held item on its way to Today: a copy of it, from where it sat in the sheet to its slot.
  const [flight, setFlight] = useState<{ kind: ShortcutKind; from: Rect } | null>(null);
  const fly = {
    x: useSharedValue(0),
    y: useSharedValue(0),
    w: useSharedValue(0),
    h: useSharedValue(0),
    lift: useSharedValue(1),
  };
  // Carried: the finger is still down after the hold, and the copy follows it (`touch`, in window points), held at the
  // point it was grabbed (`grab`, a fraction of its size). `at` is this sheet's place in the window.
  const [down, setDown] = useState(false);
  const follow = useSharedValue(0);
  const touch = { x: useSharedValue(0), y: useSharedValue(0) };
  const grab = { x: useSharedValue(0.5), y: useSharedValue(0.5) };
  const at = { x: useSharedValue(0), y: useSharedValue(0) };
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const items = useRef<Partial<Record<ShortcutKind, ComponentRef<typeof View> | null>>>({});

  const ready = root.height > 0 && contentH > 0;
  const shown = props.open;
  // Docked at the foot of the screen, sized to what it holds.
  const dock = () => {
    frame.x.set(0);
    frame.w.set(root.width);
    frame.h.set(contentH);
    frame.y.set(root.height - contentH);
    frame.r.set(26);
  };
  useEffect(() => {
    if (ready && !fold.get()) dock();
    // oxlint-disable-next-line react/exhaustive-deps
  }, [ready, root.width, root.height, contentH]);
  // Each time it opens: as it was, then up from the bottom.
  useEffect(() => {
    if (!shown) return;
    closing.set(false);
    fold.set(0);
    dock();
    drag.set(0);
    contentOp.set(1);
    sheetOp.set(1);
    faceOp.set(0);
    itemOp.set(1);
    wash.set(0);
    hold.kind.set('');
    hold.p.set(0);
    hold.clear.set(0);
    hold.gone.set(0);
    follow.set(0);
    open.set(0);
    open.set(withSpring(1, SLIDE_IN));
    // oxlint-disable-next-line react/exhaustive-deps
  }, [shown]);

  const close = () => {
    if (pinning || closing.get()) return;
    closing.set(true);
    open.set(
      withTiming(0, { duration: 240, easing: Easing.in(Easing.quad) }, (finished) => {
        if (finished) scheduleOnRN(props.onClose);
      }),
    );
  };
  // Leaves for another sheet (an editor, a timer) at once, so two sheets never show together.
  const leave = (go: () => void) => {
    props.onClose();
    go();
  };

  useEffect(() => {
    if (!shown) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  });

  // Held long enough: everything but the item fades, and Today opens a slot for it.
  // `finger`: where it was held (window points); none from an accessibility action, which drops it at the end at once.
  const pin = (kind: ShortcutKind, finger?: { x: number; y: number }) => {
    if (closing.get() || !shown) return;
    setDown(!!finger);
    haptic.hold();
    setCleared(null);
    hold.clear.set(
      withTiming(1, { duration: 150 }, (finished) => {
        if (finished) scheduleOnRN(setCleared, kind);
      }),
    );
    props.onPin(kind);
    // Find the item on screen and put its copy there, lifted as it is, in its place.
    rootRef.current?.measureInWindow((rx, ry) => {
      items.current[kind]?.measureInWindow((x, y, width, height) => {
        const from = { x: x - rx, y: y - ry, width, height };
        at.x.set(rx);
        at.y.set(ry);
        if (finger) {
          touch.x.set(finger.x);
          touch.y.set(finger.y);
          grab.x.set(Math.min(1, Math.max(0, (finger.x - x) / width)));
          grab.y.set(Math.min(1, Math.max(0, (finger.y - y) / height)));
        }
        follow.set(finger ? 1 : 0);
        fly.x.set(from.x);
        fly.y.set(from.y);
        fly.w.set(from.width);
        fly.h.set(from.height);
        fly.lift.set(1);
        itemOp.set(1);
        faceOp.set(0);
        setFlight({ kind, from });
        // The copy is up: the sheet and the dimming go at once, leaving the item over Today while the slot opens.
        requestAnimationFrame(() => {
          hold.gone.set(1);
          sheetOp.set(withTiming(0, { duration: 220, easing: Easing.out(Easing.quad) }));
          wash.set(withTiming(1, { duration: 300 }));
        });
      });
    });
  };

  // The slot is known (or has moved): the sheet's frame folds down into it, and the item becomes its tile. While it's
  // carried it stays under the finger; let go, and it drops into the slot.
  const { target, onFolded } = props;
  useEffect(() => {
    // Once the rest has cleared and Today has opened the slot.
    if (!target || !pinning || cleared !== pinning) return;
    if (!fold.get()) {
      fold.set(1);
      frame.y.set(frame.y.get() + interpolate(open.get(), [0, 1], [contentH + 40, 0]) + drag.get());
      drag.set(0);
      contentOp.set(withTiming(0, { duration: 90 }));
      // One after the other, so the two never show at once: what it was in the sheet, then the tile it becomes.
      itemOp.set(withTiming(0, { duration: 120 }));
      faceOp.set(withDelay(110, withTiming(1, { duration: 170 })));
    }
    frame.x.set(withTiming(target.x, FOLD));
    frame.y.set(withTiming(target.y, FOLD));
    frame.w.set(withTiming(target.width, FOLD));
    frame.h.set(withTiming(target.height, FOLD));
    frame.r.set(withTiming(TILE, FOLD));
    // Under the finger it becomes tile-sized quickly, so it never covers the tiles it's carried over.
    const size = down ? GRAB : FOLD;
    fly.w.set(withTiming(target.width, size));
    fly.h.set(withTiming(target.height, size));
    if (down) return;
    // Dropped: from where it is, into the slot, on the frame's curve, settling as it goes.
    if (follow.get()) {
      fly.x.set(touch.x.get() - at.x.get() - grab.x.get() * fly.w.get());
      fly.y.set(touch.y.get() - at.y.get() - grab.y.get() * fly.h.get());
      follow.set(0);
    }
    fly.x.set(withTiming(target.x, FOLD));
    fly.y.set(
      withTiming(target.y, FOLD, (finished) => {
        if (finished) scheduleOnRN(onFolded);
      }),
    );
    fly.lift.set(withTiming(0, FOLD));
    // oxlint-disable-next-line react/exhaustive-deps
  }, [target, pinning, cleared, down]);

  // The finger, while it carries the item.
  const onTouchMove = (e: { nativeEvent: { pageX: number; pageY: number } }) => {
    if (!down) return;
    const { pageX, pageY } = e.nativeEvent;
    touch.x.set(pageX);
    touch.y.set(pageY);
    props.onCarry(pageX, pageY);
  };
  const letGo = () => {
    if (down) setDown(false);
  };

  // Drag the top of the sheet down to close it.
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => {
          drag.set(Math.max(0, g.dy));
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 110 || g.vy > 0.8) close();
          else drag.set(withSpring(0, SLIDE_IN));
        },
        onPanResponderTerminate: () => {
          drag.set(withSpring(0, SLIDE_IN));
        },
      }),
    // oxlint-disable-next-line react/exhaustive-deps
    [contentH, pinning],
  );

  const scrim = useAnimatedStyle(() => ({
    opacity: open.value * (1 - wash.value) * (1 - hold.clear.value * 0.4),
  }));
  const sheet = useAnimatedStyle(() => ({
    left: frame.x.value,
    top: frame.y.value,
    width: frame.w.value,
    height: frame.h.value,
    borderTopLeftRadius: frame.r.value,
    borderTopRightRadius: frame.r.value,
    borderBottomLeftRadius: fold.value ? frame.r.value : 0,
    borderBottomRightRadius: fold.value ? frame.r.value : 0,
    backgroundColor: interpolateColor(wash.value, [0, 1], [c.paper, c.wash]),
    opacity: (ready ? 1 : 0) * sheetOp.value,
    transform: [
      {
        translateY: fold.value ? 0 : interpolate(open.value, [0, 1], [contentH + 40, 0]) + drag.value,
      },
    ],
  }));
  const content = useAnimatedStyle(() => ({ opacity: contentOp.value }));
  const flying = useAnimatedStyle(() => ({
    left: follow.value ? touch.x.value - at.x.value - grab.x.value * fly.w.value : fly.x.value,
    top: follow.value ? touch.y.value - at.y.value - grab.y.value * fly.h.value : fly.y.value,
    width: fly.w.value,
    height: fly.h.value,
    transform: [{ scale: 1 + 0.045 * fly.lift.value }],
    shadowOpacity: 0.16 * fly.lift.value,
    elevation: 10 * fly.lift.value,
  }));
  const face = useAnimatedStyle(() => ({ opacity: faceOp.value }));
  const itemFace = useAnimatedStyle(() => ({ opacity: itemOp.value }));
  const register = (kind: ShortcutKind) => (v: ComponentRef<typeof View> | null) => {
    items.current[kind] = v;
  };

  const maxScroll = Math.max(240, root.height - insets.top - 24 - 76);
  return (
    <View
      ref={rootRef}
      style={[StyleSheet.absoluteFill, { zIndex: 10, opacity: shown ? 1 : 0 }]}
      onLayout={(e) => setRoot(e.nativeEvent.layout)}
      onTouchMove={onTouchMove}
      onTouchEnd={letGo}
      onTouchCancel={letGo}
      pointerEvents={shown ? 'box-none' : 'none'}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
    >
      <Reanimated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, scrim]}>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityRole="button" accessibilityLabel="Close" />
      </Reanimated.View>
      <Reanimated.View accessibilityViewIsModal style={[{ position: 'absolute', overflow: 'hidden' }, sheet]}>
        <Reanimated.View
          style={[{ position: 'absolute', left: 0, top: 0, width: root.width || undefined }, content]}
          onLayout={(e) => setContentH(Math.round(e.nativeEvent.layout.height))}
        >
          <View {...pan.panHandlers}>
            <View style={{ alignItems: 'center', paddingTop: SPACE.near }}>
              <View
                style={{
                  width: 36,
                  height: 5,
                  borderRadius: 3,
                  backgroundColor: c.hairline,
                }}
              />
            </View>
            <Rest
              hold={hold}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: SPACE.screen,
                paddingTop: SPACE.inset,
                paddingBottom: SPACE.part,
              }}
            >
              <Text variant="title2" weight={700} accessibilityRole="header" style={{ flex: 1 }}>
                Log now
              </Text>
              <Pressable
                onPress={close}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: c.wash,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="close" role="solo" color={c.ink} />
              </Pressable>
            </Rest>
            <ForBaby style={{ paddingHorizontal: SPACE.screen, paddingTop: SPACE.near }} />
          </View>
          <ScrollView
            style={{ maxHeight: maxScroll }}
            contentContainerStyle={{
              paddingHorizontal: SPACE.screen,
              paddingTop: SPACE.inset,
              paddingBottom: insets.bottom + SPACE.section,
            }}
            scrollEnabled={!pinning}
          >
            <View style={{ flexDirection: 'row', gap: SPACE.near }}>
              {TIMER_KINDS.map((kind) => (
                <TimerTile
                  key={kind}
                  kind={kind}
                  hold={hold}
                  shown={shown}
                  pinned={props.shortcuts.includes(kind)}
                  busy={!!pinning}
                  register={register(kind)}
                  onPin={pin}
                  onOpen={(id) => leave(() => router.push({ pathname: '/event', params: { id } }))}
                  onStart={() => leave(() => logNow(kind))}
                />
              ))}
            </View>
            <View style={{ height: SPACE.inset }} />
            {rowKinds.map((kind) => (
              <View key={kind}>
                <Rest hold={hold}>
                  <Hairline />
                </Rest>
                <KindRow
                  kind={kind}
                  hold={hold}
                  pinned={props.shortcuts.includes(kind)}
                  busy={!!pinning}
                  last={shortcutCaption(log, kind, now)}
                  register={register(kind)}
                  onPin={pin}
                  onLog={() => leave(() => logNow(kind))}
                />
              </View>
            ))}
            <Rest hold={hold}>
              <Hairline />
              <FreezerRow onOpen={() => leave(() => router.push('/freezer'))} />
              <Hairline />
              <View style={{ height: SPACE.group }} />
              <FromEarlier width={root.width - 40} onPick={leave} />
              <Text variant="footnote" tone="secondary" style={{ textAlign: 'center', marginTop: SPACE.group }}>
                Hold any one to add it to {SHORTCUTS_TITLE}.
              </Text>
            </Rest>
          </ScrollView>
        </Reanimated.View>
      </Reanimated.View>
      {flight && flight.kind === pinning && (
        <Reanimated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              borderRadius: TILE,
              backgroundColor: c.wash,
              overflow: 'hidden',
            },
            shadow,
            flying,
          ]}
        >
          {/* What it looked like in the sheet, at its own size, giving way to the tile it becomes. */}
          <Reanimated.View
            style={[
              {
                position: 'absolute',
                left: 0,
                top: 0,
                width: flight.from.width,
                height: flight.from.height,
              },
              itemFace,
            ]}
          >
            {isTimerKind(flight.kind) ? (
              <View style={[timerTileStyle, { flex: 1 }]}>
                <TimerFace kind={flight.kind} detail={<Saying />} />
              </View>
            ) : (
              <View style={[rowStyle, { flex: 1, paddingHorizontal: SPACE.inset }]}>
                <RowFace kind={flight.kind} detail={<Saying />} />
              </View>
            )}
          </Reanimated.View>
          <Reanimated.View style={[StyleSheet.absoluteFill, face]}>
            <TileFace kind={flight.kind} log={log} />
          </Reanimated.View>
        </Reanimated.View>
      )}
    </View>
  );
}

/** Everything that isn't the held item: it steps back during a hold and fades once the item is on its way. */
function Rest({ hold, style, children }: { hold: Hold; style?: object; children: React.ReactNode }) {
  const s = useAnimatedStyle(() => {
    // Steps back only for an item that's going somewhere.
    const p = hold.kind.value ? hold.p.value * hold.ok.value : 0;
    return { opacity: (1 - 0.6 * p) * (1 - hold.clear.value) };
  });
  return <Reanimated.View style={[style, s]}>{children}</Reanimated.View>;
}

/**
 * The held item rises out of the sheet; the others step back with the rest. One that's already a shortcut only
 * lifts a little: the hold is noticed but goes nowhere.
 */
function useHoldStyle(kind: ShortcutKind, hold: Hold, lifts = true) {
  return useAnimatedStyle(() => {
    const held = hold.kind.value === kind;
    const p = hold.kind.value ? hold.p.value * (held ? 1 : hold.ok.value) : 0;
    if (held) {
      return {
        opacity: 1 - hold.gone.value,
        zIndex: 2,
        transform: [
          {
            scale: interpolate(p, [0, 0.12, 1], [1, 0.97, hold.ok.value ? 1.045 : 1.015]),
          },
        ],
        shadowOpacity: lifts ? 0.16 * p : 0,
        elevation: lifts ? 10 * p : 0,
      };
    }
    return {
      opacity: (1 - 0.6 * p) * (1 - hold.clear.value),
      zIndex: 1,
      transform: [{ scale: 1 - 0.02 * p }],
      shadowOpacity: 0,
      elevation: 0,
    };
  });
}

/** The touch handlers every item shares: a tap logs, a hold adds it to Shortcuts. */
type Pin = (k: ShortcutKind, finger?: { x: number; y: number }) => void;

function useHoldHandlers(
  kind: ShortcutKind,
  hold: Hold,
  p: { pinned: boolean; busy: boolean; onPin: Pin; onTap: () => void },
) {
  const committed = useRef(false);
  const ticks = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stopTicks = () => {
    ticks.current.forEach(clearTimeout);
    ticks.current = [];
  };
  useEffect(() => stopTicks, []);
  return {
    delayLongPress: HOLD_MS,
    onPressIn: () => {
      if (p.busy) return;
      committed.current = false;
      hold.kind.set(kind);
      hold.ok.set(p.pinned ? 0 : 1);
      hold.p.set(withTiming(1, { duration: HOLD_MS, easing: HOLD_EASE }));
      stopTicks();
      // Taps that build: soft, soft, then a little firmer, and the firm one as it lets go (pin). Already a
      // shortcut: one soft tap, so the hold doesn't feel like it's going anywhere.
      ticks.current = p.pinned
        ? [setTimeout(() => haptic.build(), 200)]
        : [
            setTimeout(() => haptic.build(), 160),
            setTimeout(() => haptic.build(), 260),
            setTimeout(() => haptic.notch(), 360),
          ];
    },
    onPressOut: () => {
      stopTicks();
      if (!committed.current) hold.p.set(withTiming(0, { duration: 180 }));
    },
    onLongPress: (e: { nativeEvent: { pageX: number; pageY: number } }) => {
      if (p.busy) return;
      // Already a shortcut: it said so while held ("Already on Today"); it settles back on release.
      if (p.pinned) return;
      committed.current = true;
      p.onPin(kind, { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });
    },
    onPress: () => {
      if (!p.busy) p.onTap();
    },
  };
}

/**
 * An item's detail line, which says what a hold will do once the hold is clearly not a tap: "Adding to Shortcuts",
 * or "Already on Today".
 */
function HoldDetail({
  kind,
  hold,
  pinned,
  children,
}: {
  kind: ShortcutKind;
  hold: Hold;
  pinned: boolean;
  children: React.ReactNode;
}) {
  const said = useAnimatedStyle(() => {
    const q = hold.kind.value === kind ? interpolate(hold.p.value, [0.3, 0.6], [0, 1], Extrapolation.CLAMP) : 0;
    return { opacity: q, transform: [{ translateY: 4 * (1 - q) }] };
  });
  const usual = useAnimatedStyle(() => ({
    opacity: hold.kind.value === kind ? interpolate(hold.p.value, [0.25, 0.5], [1, 0], Extrapolation.CLAMP) : 1,
  }));
  return (
    <View>
      <Reanimated.View style={usual}>{children}</Reanimated.View>
      <Reanimated.View
        style={[StyleSheet.absoluteFill, said]}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {pinned ? <Saying text="Already on Today" /> : <Saying />}
      </Reanimated.View>
    </View>
  );
}

const shadow = { shadowRadius: 18, shadowOffset: { width: 0, height: 10 } };

/** Sleep or tummy time: starts now, in one tap. While one runs, its tile is outlined (live) and opens it. */
function TimerTile({
  kind,
  hold,
  shown,
  pinned,
  busy,
  register,
  onPin,
  onOpen,
  onStart,
}: {
  kind: TimerKind;
  hold: Hold;
  shown: boolean;
  register: (v: ComponentRef<typeof View> | null) => void;
  pinned: boolean;
  busy: boolean;
  onPin: Pin;
  onOpen: (id: string) => void;
  onStart: () => void;
}) {
  const c = usePalette();
  const log = useEntries();
  // Ticks by the second only while the sheet is up.
  const now = useNow(shown ? 1000 : 60_000);
  const running = runningEvent(log, kind);
  const title = KIND_TITLES[kind];
  const style = useHoldStyle(kind, hold);
  const handlers = useHoldHandlers(kind, hold, {
    pinned,
    busy,
    onPin,
    onTap: () => (running ? onOpen(running.id) : onStart()),
  });
  return (
    <Reanimated.View
      ref={register}
      style={[
        { flex: 1, borderRadius: TILE, backgroundColor: kindColor(c, kind) ? badge(c, kindColor(c, kind)!) : c.wash },
        shadow,
        style,
      ]}
    >
      <Pressable
        {...handlers}
        accessibilityRole="button"
        accessibilityLabel={
          running ? `${title}, running ${clock(elapsed(running, now))}` : `Start ${title.toLowerCase()}`
        }
        accessibilityHint={
          pinned
            ? `Opens the timer. In ${SHORTCUTS_TITLE} on Today.`
            : `Touch and hold to add it to ${SHORTCUTS_TITLE} on Today`
        }
        accessibilityActions={pinned ? [] : [{ name: 'longpress', label: `Add to ${SHORTCUTS_TITLE}` }]}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && !busy && onPin(kind)}
        style={[timerTileStyle, { borderWidth: running ? 2 : 0, borderColor: c.ink }]}
      >
        <TimerFace
          kind={kind}
          badge={pinned && <OnToday />}
          detail={
            <HoldDetail kind={kind} hold={hold} pinned={pinned}>
              <Text
                variant="footnote"
                weight={running ? 600 : 400}
                tone={running ? 'ink' : 'secondary'}
                figures
                numberOfLines={1}
              >
                {running ? `Running ${clock(elapsed(running, now))}` : 'Starts now'}
              </Text>
            </HoldDetail>
          }
        />
      </Pressable>
    </Reanimated.View>
  );
}

/** Any other kind: opens its editor at now. The detail says when it was last logged. */
function KindRow({
  kind,
  hold,
  pinned,
  busy,
  last,
  register,
  onPin,
  onLog,
}: {
  kind: ShortcutKind;
  hold: Hold;
  register: (v: ComponentRef<typeof View> | null) => void;
  pinned: boolean;
  busy: boolean;
  last: string;
  onPin: Pin;
  onLog: () => void;
}) {
  const c = usePalette();
  const title = shortcutTitle(kind);
  // The row's shadow is on its card (below), which has the wash to cast it.
  const style = useHoldStyle(kind, hold, false);
  const handlers = useHoldHandlers(kind, hold, { pinned, busy, onPin, onTap: onLog });
  // While held, the row becomes a card (wash, rounded) so it reads as one thing lifting out of the list.
  const card = useAnimatedStyle(() => {
    const on = hold.kind.value === kind ? hold.p.value : 0;
    return {
      backgroundColor: interpolateColor(on, [0, 0.2], ['transparent', c.wash]),
      paddingHorizontal: SPACE.inset * Math.min(1, on * 5),
      shadowOpacity: 0.16 * on,
      elevation: 10 * on,
    };
  });
  return (
    <Reanimated.View style={style}>
      <Pressable
        {...handlers}
        accessibilityRole="button"
        accessibilityLabel={`Log ${title.toLowerCase()}`}
        accessibilityHint={
          pinned ? `In ${SHORTCUTS_TITLE} on Today` : `Touch and hold to add it to ${SHORTCUTS_TITLE} on Today`
        }
        accessibilityActions={pinned ? [] : [{ name: 'longpress', label: `Add to ${SHORTCUTS_TITLE}` }]}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && !busy && onPin(kind)}
      >
        <Reanimated.View ref={register} style={[rowStyle, shadow, card]}>
          <RowFace
            kind={kind}
            right={pinned ? <OnToday /> : <Icon name="plus" text="body" color={c.tertiary} />}
            detail={
              <HoldDetail kind={kind} hold={hold} pinned={pinned}>
                <Text variant="footnote" tone="secondary" figures numberOfLines={1}>
                  {last}
                </Text>
              </HoldDetail>
            }
          />
        </Reanimated.View>
      </Pressable>
    </Reanimated.View>
  );
}

const timerTileStyle = {
  minHeight: 96,
  padding: SPACE.group,
  borderRadius: TILE,
  justifyContent: 'space-between',
  gap: SPACE.near,
} as const;
const rowStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: SPACE.inset,
  minHeight: 56,
  paddingVertical: SPACE.near,
  borderRadius: CORNER + 4,
} as const;

/** A timer tile's glyph, name and detail line (the tile in the sheet, and its copy in flight). */
function TimerFace({ kind, badge, detail }: { kind: TimerKind; badge?: React.ReactNode; detail: React.ReactNode }) {
  const c = usePalette();
  return (
    <>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
        }}
      >
        <Icon name={kind} role="solo" text="title3" color={c.ink} />
        {badge}
      </View>
      <View style={{ gap: SPACE.part }}>
        <Text variant="title3" weight={600} numberOfLines={1} adjustsFontSizeToFit>
          {KIND_TITLES[kind]}
        </Text>
        {detail}
      </View>
    </>
  );
}

/** A row's badge, name, detail line and what's on its right (the row in the sheet, and its copy in flight). */
function RowFace({ kind, detail, right }: { kind: ShortcutKind; detail: React.ReactNode; right?: React.ReactNode }) {
  const c = usePalette();
  return (
    <>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: kindColor(c, entryKindOf(kind)) ? badge(c, kindColor(c, entryKindOf(kind))!) : c.wash,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={entryKindOf(kind)} role="lead" text="subheadline" color={c.ink} />
      </View>
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="subheadline" weight={600} numberOfLines={1}>
          {shortcutTitle(kind)}
        </Text>
        {detail}
      </View>
      {right}
    </>
  );
}

/** The freezer stash: a page of its own, not a kind to log, so it isn't held into Shortcuts. */
function FreezerRow({ onOpen }: { onOpen: () => void }) {
  const c = usePalette();
  const stash = inFreezer(useMilkBags());
  const total = stash.reduce((n, b) => n + b.amountML, 0);
  const detail = stash.length
    ? `${stash.length} ${stash.length === 1 ? 'bag' : 'bags'} · ${Units.volume(total)}`
    : 'Bags of pumped milk';
  return (
    <Press
      give="fade"
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel="Freezer stash"
      accessibilityValue={{ text: detail }}
      accessibilityHint="Opens the bags in the freezer"
      style={rowStyle}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: badge(c, c.heather),
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="freezer" role="lead" text="subheadline" color={c.ink} />
      </View>
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="subheadline" weight={600}>
          Freezer stash
        </Text>
        <Text variant="footnote" tone="secondary" figures numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <Icon name="chevron" text="footnote" color={c.tertiary} />
    </Press>
  );
}

/** What a hold says it's doing. */
function Saying({ text = `Adding to ${SHORTCUTS_TITLE}` }: { text?: string }) {
  return (
    <Text variant="footnote" weight={600} numberOfLines={1}>
      {text}
    </Text>
  );
}

/** Marks a kind that's already in Shortcuts. */
function OnToday() {
  const c = usePalette();
  return (
    <View
      style={{
        paddingHorizontal: SPACE.near,
        paddingVertical: SPACE.part,
        borderRadius: 999,
        backgroundColor: c.paper,
        borderWidth: 1,
        borderColor: c.hairline,
      }}
    >
      <Text variant="caption" weight={600} tone="secondary">
        On Today
      </Text>
    </View>
  );
}

/**
 * The + menu is the system's own menu, which on iPhone takes only SF Symbol names (and Android's
 * draws no icons for them), so it keeps its own close matches to Sprig's glyphs.
 */
const MENU_SYMBOLS = {
  feed: 'timer',
  diaper: 'drop.fill',
  bottle: 'waterbottle',
  pump: 'drop.halffull',
  medicine: 'eyedropper',
  temperature: 'thermometer.medium',
  growth: 'ruler',
  tummyTime: 'figure.child',
  bath: 'bathtub',
  sleep: 'moon.zzz',
  solids: 'fork.knife',
  potty: 'toilet',
  vaccine: 'syringe',
  other: 'tag',
} as const satisfies Record<'feed' | 'diaper' | Exclude<EventKind, 'question'>, string>;

/** Anything from earlier: a past feed, a diaper, or any other kind, in group order. A question for the doctor has no "earlier". */
function FromEarlier({ width, onPick }: { width: number; onPick: (go: () => void) => void }) {
  const c = usePalette();
  const actions = KIND_ORDER.filter((k) => k !== 'question').map((k) => ({
    id: k,
    title: k === 'feed' ? 'Past feed' : k === 'diaper' ? 'Diaper' : KIND_TITLES[k],
    image: MENU_SYMBOLS[k],
  }));
  return (
    <MenuView
      title="Add from earlier"
      actions={actions}
      onPressAction={({ nativeEvent }) => {
        const id = nativeEvent.event;
        onPick(() => {
          if (id === 'feed') router.push('/feed');
          else if (id === 'diaper') router.push({ pathname: '/diaper', params: { type: 'pee' } });
          else router.push({ pathname: '/event', params: { kind: id as EventKind } });
        });
      }}
    >
      {/* A plain view: the menu takes the touch itself, so a Pressable here would swallow it. */}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel="Add something from earlier"
        accessibilityHint="Pick a kind, then its time"
        style={{
          width,
          minHeight: 52,
          borderRadius: CORNER,
          backgroundColor: c.wash,
          paddingHorizontal: SPACE.group,
          justifyContent: 'center',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
          <Icon name="history" text="body" color={c.ink} />
          <Text variant="body" weight={500} style={{ flex: 1 }}>
            Add something from earlier
          </Text>
          <Icon name="chevron" text="footnote" color={c.tertiary} />
        </View>
      </View>
    </MenuView>
  );
}
