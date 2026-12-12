import { type ReactNode, useMemo } from 'react';
import { Platform, View } from 'react-native';
import Reanimated, { type EntryAnimationsValues, useAnimatedScrollHandler, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEntries } from '../data/log';
import { useSettings } from '../data/settings';
import { activeFeed, dayCounts, lastEvent, lastFinishedFeed, lastPee, lastPoop, onDay, runningEvent, startOfDay } from '../data/queries';
import { useDrawer } from '../features/drawer/Drawer';
import { FeedSection } from '../features/today/FeedSection';
import { SyncNote } from '../features/today/SyncNote';
import { StaleTimerNote } from '../features/today/StaleTimerNote';
import { DiaperSection, SinceStrip } from '../features/today/Sections';
import { ComingUp, RunningTimer, SoFar } from '../features/today/Upcoming';
import { TodayHeader } from '../features/today/TodayHeader';
import { feedDue } from '../reminders/schedule';
import { Hairline, useNow } from '../ui/components';
import { usePalette, useReduceMotion } from '../ui/theme';

export default function Today() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const drawer = useDrawer();
  const log = useEntries();
  const feedReminder = useSettings().reminders.feed;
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

  const reduce = useReduceMotion();
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  // Each part of the page, numbered for the settle-in stagger.
  let n = 0;
  const part = (child: ReactNode, key?: string) => (
    <Settle key={key} index={n++} on={!reduce}>
      {child}
    </Settle>
  );

  // The header stays put; the page scrolls under it, never under the status bar. iOS adds the home
  // indicator's inset itself (contentInsetAdjustmentBehavior); Android draws edge to edge, so the
  // last row needs the navigation bar's height added or it sits on the gesture bar.
  return (
    <View style={{ flex: 1, backgroundColor: c.paper, paddingTop: insets.top }}>
      <TodayHeader y={y} onOpenMenu={drawer.open} />
      <Reanimated.ScrollView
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
            />
          </View>,
        )}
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
        {part(<ComingUp log={log} now={now} sleeping={t.timers.some((r) => r.kind === 'sleep')} />)}
        {part(<SoFar log={log} today={t.today} counts={t.counts} now={now} />)}
      </Reanimated.ScrollView>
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
