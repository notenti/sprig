import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEntries } from '../data/log';
import { activeFeed, dayCounts, lastDiaper, lastEvent, lastFinishedFeed, lastPee, lastPoop, onDay, runningEvent, startOfDay } from '../data/queries';
import { useDrawer } from '../features/drawer/Drawer';
import { HeaderIcon } from '../features/timeline/Clock';
import { FeedSection } from '../features/today/FeedSection';
import { SyncNote } from '../features/today/SyncNote';
import { StaleTimerNote } from '../features/today/StaleTimerNote';
import { DiaperSection, SinceStrip } from '../features/today/Sections';
import { ComingUp, RunningTimer, SoFar } from '../features/today/Upcoming';
import { BabySwitcher } from '../features/babies/BabySwitcher';
import { Hairline, useNow } from '../ui/components';
import { Icon, Text, usePalette } from '../ui/theme';

export default function Today() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const drawer = useDrawer();
  const log = useEntries();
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
      lastDiaper: lastDiaper(log),
      lastPee: lastPee(log)?.at,
      lastPoop: lastPoop(log)?.at,
      counts: dayCounts(today),
    };
  }, [log, day]);

  // Content scrolls under a paper band, never under the status bar.
  return (
    <View style={{ flex: 1, backgroundColor: c.paper, paddingTop: insets.top }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ flex: 1, backgroundColor: c.paper }}
        contentContainerStyle={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: 32 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
          <HeaderIcon glyph="menu" label="Menu" onPress={drawer.open} />
          <View style={{ flex: 1 }}>
            <Text variant="largeTitle" weight={700} accessibilityRole="header">
              Today
            </Text>
            <BabySwitcher />
          </View>
          <Pressable
            onPress={() => router.push('/add')}
            accessibilityRole="button"
            accessibilityLabel="Log something else"
            accessibilityHint="Tummy time, sleep, pumping, bath, medicine and more"
            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: pressed ? c.hairline : c.wash, alignItems: 'center', justifyContent: 'center' })}
          >
            <Icon name="plus" role="solo" color={c.moss} />
          </Pressable>
        </View>

        {t.timers.map((r) => (
          <View key={r.id} style={{ paddingTop: 8 }}>
            <RunningTimer running={r} />
          </View>
        ))}
        <View style={{ paddingVertical: 20 }}>
          <SinceStrip
            activeFeed={t.active}
            lastFeed={t.lastFeed}
            lastBottle={t.lastBottle}
            runningBottle={t.runningBottle}
            lastPee={t.lastPee}
            lastPoop={t.lastPoop}
          />
        </View>
        <SyncNote />
        <StaleTimerNote />
        <Hairline />
        <View style={{ paddingVertical: 24 }}>
          <FeedSection feed={t.active} lastFeed={t.lastFeed} lastBottle={t.lastBottle} runningBottle={t.runningBottle} />
        </View>
        <Hairline />
        <View style={{ paddingVertical: 24 }}>
          <DiaperSection last={t.lastDiaper} />
        </View>
        <Hairline />
        <ComingUp log={log} now={now} sleeping={t.timers.some((r) => r.kind === 'sleep')} />
        <SoFar log={log} today={t.today} counts={t.counts} now={now} />
      </ScrollView>
    </View>
  );
}
