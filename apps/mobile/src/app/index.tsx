import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import Reanimated, {
  type EntryAnimationsValues,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SPRINGS } from '../ui/physics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEntries } from '../data/log';
import { Redirect, useFocusEffect } from 'expo-router';
import { useSettings, WHATS_NEW } from '../data/settings';
import {
  activeFeed,
  dayCounts,
  lastEvent,
  lastFinishedFeed,
  lastPee,
  lastPoop,
  onDay,
  runningEvent,
  startOfDay,
  toiletRow,
} from '../data/queries';
import { useShortcuts } from '../data/shortcuts';
import { useDrawer } from '../features/drawer/Drawer';
import { LogNowSheet } from '../features/lognow/LogNowSheet';
import { FeedSection } from '../features/today/FeedSection';
import { AwayNote } from '../features/today/AwayNote';
import { SyncNote } from '../features/today/SyncNote';
import { StaleTimerNote } from '../features/today/StaleTimerNote';
import { SinceStrip } from '../features/today/Sections';
import { ToiletSection } from '../features/today/ToiletSection';
import { SleepSection } from '../features/today/SleepSection';
import { Shortcuts } from '../features/today/Shortcuts';
import { RunningTimer, SoFar, ToDo, WOKE_UNDO_MS } from '../features/today/Upcoming';
import * as Tracker from '../data/tracker';
import { TodayHeader } from '../features/today/TodayHeader';
import { TogetherDiaper, TogetherFeed, TogetherSoFar, TogetherStrip, TogetherTimers } from '../features/today/Together';
import { endPickFor, useBabies } from '../data/babies';
import { WelcomeNote } from '../features/today/WelcomeNote';
import { feedDue } from '../reminders/schedule';
import { Hairline, useNow } from '../ui/components';
import { useKeyboardRoom } from '../ui/keyboard';
import { usePalette, useReduceMotion, SPACE } from '../ui/theme';
import { ENDED_MS, FOLD_AWAY_MS, FoldAway } from '../ui/unfold';
import { entryTime } from '../data/zone';
import type { Entry } from '../data/schema';

export default function Today() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const drawer = useDrawer();
  const log = useEntries();
  const settings = useSettings();
  const { together } = useBabies();
  const twinsKey = together.map((b) => b.id ?? 'first').join(',');
  const feedReminder = settings.reminders.feed;
  const now = useNow(60_000);
  const day = startOfDay(now);

  const t = useMemo(() => {
    const today = onDay(log, day);
    return {
      today,
      // A tummy-time timer comes to the top of Today while it runs (a sleep runs in its own section).
      timers: [runningEvent(log, 'tummyTime')].filter((e) => !!e),
      sleep: runningEvent(log, 'sleep'),
      active: activeFeed(log),
      lastFeed: lastFinishedFeed(log),
      lastBottle: lastEvent(log, 'bottle'),
      runningBottle: runningEvent(log, 'bottle'),
      lastPeeEntry: lastPee(log),
      lastPee: lastPee(log)?.at,
      lastPoop: lastPoop(log)?.at,
      lastDiaper: [lastPee(log), lastPoop(log)].reduce<Entry | undefined>(
        (a, e) => (e && (!a || e.at > a.at) ? e : a),
        undefined,
      ),
      toilet: toiletRow(log, now),
      counts: dayCounts(today),
    };
  }, [log, day, now]);

  // Timers just stopped from their card: kept a beat to say how long, then folded away (FoldAway).
  const [ending, setEnding] = useState<string[]>([]);
  const endTimer = (id: string) => {
    setEnding((x) => [...x, id]);
    setTimeout(() => setEnding((x) => x.filter((i) => i !== id)), ENDED_MS + FOLD_AWAY_MS + 100);
  };
  // A sleep just ended (Woke up, or a feed, a bottle, a diaper or tummy time): Sleep's heading says how long, with Keep
  // sleeping, for 10 seconds: long enough to notice a sleep ended by a feed or diaper.
  const KEEP_SLEEPING_MS = 10_000;
  const [woke, setWoke] = useState<Tracker.Woke | null>(null);
  useEffect(() => Tracker.onWoke(setWoke), []);
  useEffect(() => {
    if (!woke) return;
    const t = setTimeout(() => setWoke(null), KEEP_SLEEPING_MS);
    return () => clearTimeout(t);
  }, [woke]);
  // A sleep set going again from Today so far: Sleep's heading offers Undo for 5 seconds, which ends it where it had.
  const [resumed, setResumed] = useState<Tracker.Resumed | null>(null);
  useEffect(() => {
    if (!resumed) return;
    const t = setTimeout(() => setResumed(null), WOKE_UNDO_MS);
    return () => clearTimeout(t);
  }, [resumed]);
  const timers = [
    ...t.timers,
    ...ending
      .filter((id) => !t.timers.some((r) => r.id === id))
      .flatMap((id) => {
        const e = log.find((x) => x.id === id);
        return e && e.kind === 'tummyTime' ? [e] : [];
      }),
  ];

  const [quietAtOpen] = useState(() => !!(t.active || t.sleep || t.runningBottle || t.timers.length || c.night));
  const reduce = useReduceMotion();
  const y = useSharedValue(0);
  const scrollY = useRef(0);
  const scroll = useAnimatedRef<Reanimated.ScrollView>();
  // Back to the top of Today, where Sleep (under Feed and Diaper) shows it going again, with Undo on its heading.
  useEffect(
    () =>
      Tracker.onResumed((r) => {
        setResumed(r);
        scroll.current?.scrollTo({ y: 0, animated: !reduce });
        scrollY.current = 0;
      }),
    [scroll, reduce],
  );
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  const keyboard = useKeyboardRoom(
    useCallback(() => scroll.current, [scroll]),
    useCallback(() => y.value, [y]),
  );

  // The + sheet.
  const shortcuts = useShortcuts();
  const [adding, setAdding] = useState(false);
  // The + sheet's For pick lasts while the sheet or an editor it opened is up: once Today is back on its own (a
  // beat, so an editor the sheet is opening takes Today's focus first and this never runs under it), it's over.
  useFocusEffect(
    useCallback(() => {
      if (adding) return;
      const t = setTimeout(endPickFor, 400);
      return () => clearTimeout(t);
    }, [adding]),
  );
  const [editing, setEditing] = useState(false);
  const [scrollOn, setScrollOn] = useState(true);
  // Each part of the page, numbered for the settle-in stagger.
  let n = 0;
  const part = (child: ReactNode, key?: string) => (
    <Settle key={key} index={n++} on={!reduce}>
      {child}
    </Settle>
  );

  // A fresh install starts on the Welcome (app/welcome.tsx); it sets `welcomed` before coming back.
  if (!settings.welcomed) return <Redirect href="/welcome" />;
  // A phone that had Sprig before the last What's new goes through it once (app/whats-new.tsx), decided as Today opens:
  // not if something was running or it was Midnight (a parent there to log, not to look around), and not the moment a
  // feed ends either, but the next time Sprig opens.
  if (settings.whatsNew < WHATS_NEW && !quietAtOpen) return <Redirect href="/whats-new" />;

  // The header stays put; the page scrolls under it, never under the status bar. iOS adds the home
  // indicator's inset itself (contentInsetAdjustmentBehavior); Android draws edge to edge, so the
  // last row needs the navigation bar's height added or it sits on the gesture bar.
  return (
    <View style={{ flex: 1, backgroundColor: c.paper, paddingTop: insets.top }}>
      <TodayHeader y={y} onOpenMenu={drawer.open} onAdd={() => setAdding(true)} asleep={!!t.sleep} />
      <Reanimated.ScrollView
        ref={scroll}
        scrollEnabled={scrollOn}
        onMomentumScrollEnd={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="automatic"
        // An entry opened in its row has a note to type: the keyboard makes room for it (on Android, `keyboard`).
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, backgroundColor: c.paper }}
        contentContainerStyle={{
          paddingTop: SPACE.part,
          paddingHorizontal: SPACE.screen,
          paddingBottom: SPACE.end + (Platform.OS === 'android' ? insets.bottom : 0) + keyboard,
        }}
      >
        {together.length > 1 ? (
          <>
            {part(
              <View style={{ paddingTop: SPACE.near }}>
                <TogetherTimers babies={together} />
              </View>,
              `timers-${twinsKey}`,
            )}
            {part(
              <View
                style={{
                  paddingTop: SPACE.inset,
                  paddingBottom: SPACE.section,
                }}
              >
                <TogetherStrip babies={together} />
              </View>,
              `strip-${twinsKey}`,
            )}
            <WelcomeNote />
            <SyncNote />
            <Hairline />
            {part(
              <View style={{ paddingVertical: SPACE.group }}>
                <TogetherFeed key={twinsKey} babies={together} />
              </View>,
              `feed-${twinsKey}`,
            )}
            <Hairline />
            {part(
              <View style={{ paddingVertical: SPACE.group }}>
                <TogetherDiaper babies={together} />
              </View>,
              `diaper-${twinsKey}`,
            )}
          </>
        ) : (
          <>
            {timers.map((r) => {
              const ended = !t.timers.some((x) => x.id === r.id);
              return part(
                <FoldAway gone={ended}>
                  <View style={{ paddingTop: SPACE.near }}>
                    <RunningTimer running={r} ended={ended} onEnd={() => endTimer(r.id)} />
                  </View>
                </FoldAway>,
                r.id,
              );
            })}
            {part(
              <View
                style={{
                  paddingTop: SPACE.inset,
                  paddingBottom: SPACE.section,
                }}
              >
                <SinceStrip
                  activeFeed={t.active}
                  lastFeed={t.lastFeed}
                  lastBottle={t.lastBottle}
                  runningBottle={t.runningBottle}
                  lastPee={t.lastPee}
                  lastPoop={t.lastPoop}
                  diaperAt={t.lastDiaper ? entryTime(t.lastDiaper) : undefined}
                  potty={t.toilet.training ? { lastPee: t.lastPeeEntry } : null}
                  dueAt={feedReminder.on ? (feedDue(log, feedReminder)?.at ?? null) : null}
                />
              </View>,
            )}
            <WelcomeNote />
            <SyncNote />
            <StaleTimerNote />
            {/* Each section under its heading, with a hairline above it. */}
            <Hairline />
            {part(
              <View style={{ paddingVertical: SPACE.group }}>
                <FeedSection
                  feed={t.active}
                  lastFeed={t.lastFeed}
                  lastBottle={t.lastBottle}
                  runningBottle={t.runningBottle}
                />
              </View>,
            )}
            <Hairline />
            {part(
              <View style={{ paddingVertical: SPACE.group }}>
                <ToiletSection log={log} lead={t.toilet.lead} training={t.toilet.training} last={t.toilet.last} />
              </View>,
            )}
            <Hairline />
            {part(
              <View style={{ paddingVertical: SPACE.group }}>
                <SleepSection
                  log={log}
                  running={t.sleep}
                  woke={woke}
                  onWoke={setWoke}
                  onKeepSleeping={() => {
                    if (woke) Tracker.keepSleeping(woke);
                    setWoke(null);
                  }}
                  resumed={resumed && t.sleep?.id === resumed.id ? resumed : null}
                  onUnresume={() => {
                    if (resumed) Tracker.unresumeSleep(resumed);
                    setResumed(null);
                  }}
                />
              </View>,
            )}
          </>
        )}
        {part(
          <View>
            <Shortcuts
              kinds={shortcuts}
              log={log}
              now={now}
              editing={editing}
              setEditing={setEditing}
              setScrollEnabled={setScrollOn}
            />
          </View>,
        )}
        {part(<ToDo log={log} now={now} babies={together} />)}
        {together.length > 1
          ? part(<TogetherSoFar babies={together} day={day} />, `sofar-${twinsKey}`)
          : part(
              <SoFar
                log={log}
                today={t.today}
                counts={t.counts}
                now={now}
                potty={t.toilet.training || t.counts.inPotty + t.counts.accidents > 0}
              />,
            )}
      </Reanimated.ScrollView>
      <LogNowSheet open={adding} shortcuts={shortcuts} onClose={() => setAdding(false)} />
      <AwayNote />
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
        transform: [{ translateY: withDelay(delay, withSpring(0, SPRINGS.arrive)) }],
      },
    };
  };
  return <Reanimated.View entering={entering}>{children}</Reanimated.View>;
}
