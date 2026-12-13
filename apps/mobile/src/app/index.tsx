import { type ComponentRef, type ReactNode, useMemo, useRef, useState } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';
import Reanimated, { type EntryAnimationsValues, useAnimatedRef, useAnimatedScrollHandler, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useEntries } from '../data/log';
import { Redirect } from 'expo-router';
import { useSettings } from '../data/settings';
import { activeFeed, dayCounts, lastEvent, lastFinishedFeed, lastPee, lastPoop, onDay, runningEvent, startOfDay } from '../data/queries';
import { addShortcut, useShortcuts, type ShortcutKind } from '../data/shortcuts';
import { lastWake, nextNap } from '../data/sleep';
import { useDrawer } from '../features/drawer/Drawer';
import { LogNowSheet, type Rect } from '../features/lognow/LogNowSheet';
import { FeedSection } from '../features/today/FeedSection';
import { SyncNote } from '../features/today/SyncNote';
import { StaleTimerNote } from '../features/today/StaleTimerNote';
import { DiaperSection, SinceStrip } from '../features/today/Sections';
import { GAP, Shortcuts, TILE_HEIGHT } from '../features/today/Shortcuts';
import { ComingUp, RunningTimer, SoFar } from '../features/today/Upcoming';
import { TodayHeader } from '../features/today/TodayHeader';
import { WelcomeNote } from '../features/today/WelcomeNote';
import { feedDue } from '../reminders/schedule';
import { Hairline, success, useNow } from '../ui/components';
import { usePalette, useReduceMotion } from '../ui/theme';

export default function Today() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const drawer = useDrawer();
  const log = useEntries();
  const settings = useSettings();
  const feedReminder = settings.reminders.feed;
  const now = useNow(60_000);
  const day = startOfDay(now);

  const t = useMemo(() => {
    const today = onDay(log, day);
    return {
      today,
      // A sleep or tummy-time timer comes to the top of Today while it runs.
      timers: [runningEvent(log, 'sleep'), runningEvent(log, 'tummyTime')].filter((e) => !!e),
      active: activeFeed(log),
      lastFeed: lastFinishedFeed(log),
      lastBottle: lastEvent(log, 'bottle'),
      runningBottle: runningEvent(log, 'bottle'),
      lastPee: lastPee(log)?.at,
      lastPoop: lastPoop(log)?.at,
      counts: dayCounts(today),
    };
  }, [log, day]);

  // How long the baby's been up, while sleep is being logged (woke in the last 12 hours) and they aren't asleep now.
  const woke = t.timers.some((r) => r.kind === 'sleep') ? null : lastWake(log);
  const up = woke !== null && now - woke < 12 * 3600_000 ? woke : null;
  const nap = useMemo(() => (up === null ? null : nextNap(log, now)), [log, now, up]);

  const reduce = useReduceMotion();
  const y = useSharedValue(0);
  const scrollY = useRef(0);
  const scroll = useAnimatedRef<Reanimated.ScrollView>();
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });

  // The + sheet, and a kind held in it on its way to Shortcuts.
  const shortcuts = useShortcuts();
  const { height: screenH } = useWindowDimensions();
  const [adding, setAdding] = useState(false);
  const [landing, setLanding] = useState<ShortcutKind | null>(null);
  // Where among the shortcuts it goes: the end, unless it's carried somewhere else.
  const [landingAt, setLandingAt] = useState<number | null>(null);
  const [target, setTarget] = useState<Rect | null>(null);
  const [editing, setEditing] = useState(false);
  const [scrollOn, setScrollOn] = useState(true);
  const root = useRef<ComponentRef<typeof View>>(null);
  const socket = useRef<ComponentRef<typeof View>>(null);
  const grid = useRef<ComponentRef<typeof View>>(null);
  // The grid on screen (window points), with room for the held item, measured when its slot opens.
  const gridAt = useRef<Rect | null>(null);

  // The slot is laid out: find it on screen, scrolling it into view first if it's below the fold.
  const aim = () => {
    requestAnimationFrame(() => {
      root.current?.measureInWindow((rx, ry) => {
        socket.current?.measureInWindow((x, sy, width, height) => {
          const bottom = screenH - insets.bottom - 24;
          const over = Math.max(0, sy + height - bottom);
          if (over > 0) scroll.current?.scrollTo({ y: scrollY.current + over, animated: true });
          setTarget({ x: x - rx, y: sy - over - ry, width, height });
          grid.current?.measureInWindow((gx, gy, gw) => {
            const rows = Math.ceil((shortcuts.length + 1) / 2);
            gridAt.current = { x: gx, y: gy - over, width: gw, height: rows * (TILE_HEIGHT + GAP) - GAP };
          });
        });
      });
    });
  };
  // The held item is carried over the screen (its middle, in window points): open the slot at the place under it.
  // Away from the grid, the slot stays where it was.
  const carry = (x: number, y: number) => {
    const g = gridAt.current;
    if (!g || y < g.y - 56 || y > g.y + g.height + 56) return;
    const rows = Math.ceil((shortcuts.length + 1) / 2);
    const row = Math.max(0, Math.min(rows - 1, Math.floor((y - g.y + GAP / 2) / (TILE_HEIGHT + GAP))));
    const col = x < g.x + g.width / 2 ? 0 : 1;
    const at = Math.min(shortcuts.length, row * 2 + col);
    if (at !== (landingAt ?? shortcuts.length)) {
      Haptics.selectionAsync().catch(() => undefined);
      setLandingAt(at);
    }
  };
  const folded = () => {
    if (landing) addShortcut(landing, landingAt ?? undefined);
    setLanding(null);
    setLandingAt(null);
    setTarget(null);
    setAdding(false);
    success();
  };
  // Each part of the page, numbered for the settle-in stagger.
  let n = 0;
  const part = (child: ReactNode, key?: string) => (
    <Settle key={key} index={n++} on={!reduce}>
      {child}
    </Settle>
  );

  // A fresh install starts on the Welcome (app/welcome.tsx); it sets `welcomed` before coming back.
  if (!settings.welcomed) return <Redirect href="/welcome" />;

  // The header stays put; the page scrolls under it, never under the status bar. iOS adds the home
  // indicator's inset itself (contentInsetAdjustmentBehavior); Android draws edge to edge, so the
  // last row needs the navigation bar's height added or it sits on the gesture bar.
  return (
    <View ref={root} style={{ flex: 1, backgroundColor: c.paper, paddingTop: insets.top }}>
      <TodayHeader y={y} onOpenMenu={drawer.open} onAdd={() => setAdding(true)} />
      <Reanimated.ScrollView
        ref={scroll}
        scrollEnabled={scrollOn}
        onMomentumScrollEnd={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="automatic"
        style={{ flex: 1, backgroundColor: c.paper }}
        contentContainerStyle={{ paddingTop: 4, paddingHorizontal: 20, paddingBottom: 32 + (Platform.OS === 'android' ? insets.bottom : 0) }}
      >
        {t.timers.map((r) =>
          part(
            <View style={{ paddingTop: 8 }}>
              <RunningTimer running={r} />
            </View>,
            r.id,
          ),
        )}
        {part(
          <View style={{ paddingTop: 10, paddingBottom: 18 }}>
            <SinceStrip
              activeFeed={t.active}
              lastFeed={t.lastFeed}
              lastBottle={t.lastBottle}
              runningBottle={t.runningBottle}
              lastPee={t.lastPee}
              lastPoop={t.lastPoop}
              dueAt={feedReminder.on ? (feedDue(log, feedReminder)?.at ?? null) : null}
              woke={up}
              nap={nap}
            />
          </View>,
        )}
        <WelcomeNote />
        <SyncNote />
        <StaleTimerNote />
        {/* Each section under its heading, with a hairline above it. */}
        <Hairline />
        {part(
          <View style={{ paddingVertical: 18 }}>
            <FeedSection feed={t.active} lastFeed={t.lastFeed} lastBottle={t.lastBottle} runningBottle={t.runningBottle} />
          </View>,
        )}
        <Hairline />
        {part(
          <View style={{ paddingVertical: 18 }}>
            <DiaperSection lastPee={t.lastPee} lastPoop={t.lastPoop} />
          </View>,
        )}
        {part(
          <View>
            <Shortcuts
              kinds={shortcuts}
              log={log}
              now={now}
              landing={landing}
              editing={editing}
              setEditing={setEditing}
              landingAt={landingAt}
              gridRef={grid}
              socketRef={socket}
              onSocketLayout={aim}
              setScrollEnabled={setScrollOn}
            />
          </View>,
        )}
        {part(<ComingUp log={log} now={now} />)}
        {part(<SoFar log={log} today={t.today} counts={t.counts} now={now} />)}
      </Reanimated.ScrollView>
      <LogNowSheet
        open={adding}
        shortcuts={shortcuts}
        onClose={() => setAdding(false)}
        onPin={(kind) => {
          setEditing(false);
          setLandingAt(null);
          setLanding(kind);
        }}
        onCarry={carry}
        landing={landing}
        target={target}
        onFolded={folded}
      />
    </View>
  );
}

/** A part of the page that rises a few points and fades in when Today opens, a beat after the one above it. */
function Settle({ index, on, children }: { index: number; on: boolean; children: ReactNode }) {
  if (!on) return <>{children}</>;
  const delay = 40 + index * 45;
  const entering = (_: EntryAnimationsValues) => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ translateY: 10 }] },
      animations: {
        opacity: withDelay(delay, withTiming(1, { duration: 240 })),
        transform: [{ translateY: withDelay(delay, withSpring(0, { damping: 20, stiffness: 180, mass: 0.9 })) }],
      },
    };
  };
  return <Reanimated.View entering={entering}>{children}</Reanimated.View>;
}
