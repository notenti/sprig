import { MenuView } from '@expo/ui/community/menu';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KIND_TITLES } from '../data/describe';
import { useEntries } from '../data/log';
import { isEvent } from '../data/model';
import {
  activeFeed,
  dayCounts,
  lastDiaper,
  lastEvent,
  lastFinishedFeed,
  lastPee,
  lastPoop,
  onDay,
  runningEvent,
  startOfDay,
} from '../data/queries';
import { KIND_ORDER } from '../data/groups';
import type { EventEntry, EventKind } from '../data/schema';
import { TODAY_OPTIONAL_KINDS, useSettings } from '../data/settings';
import { useDrawer } from '../features/drawer/Drawer';
import { EntryRow, showEntry } from '../features/EntryRow';
import { HeaderIcon } from '../features/timeline/Clock';
import { FeedSection } from '../features/today/FeedSection';
import { DiaperSection, QuickSection, SinceStrip, SleepSection, TummyTimeSection } from '../features/today/Sections';
import { BabySwitcher } from '../features/babies/BabySwitcher';
import { DaySummary, Hairline, SectionHeader, useNow } from '../ui/components';
import { GLYPH, Icon, Text, usePalette } from '../ui/theme';

export default function Today() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const drawer = useDrawer();
  const log = useEntries();
  const { todayKinds } = useSettings();
  const now = useNow(60_000);
  const day = startOfDay(now);

  const t = useMemo(() => {
    const today = onDay(log, day);
    const todayEvents = today.filter(isEvent);
    const tummyRunning = runningEvent(log, 'tummyTime');
    const sleepRunning = runningEvent(log, 'sleep');
    const logged = new Set(todayEvents.map((e) => e.kind));
    // The rows chosen in Settings, plus any type logged today or still running.
    const rows = TODAY_OPTIONAL_KINDS.filter(
      (k) => todayKinds.includes(k) || logged.has(k) || (k === 'tummyTime' && tummyRunning) || (k === 'sleep' && sleepRunning),
    );
    return {
      today,
      todayEvents,
      rows,
      tummyRunning,
      sleepRunning,
      active: activeFeed(log),
      lastFeed: lastFinishedFeed(log),
      lastBottle: lastEvent(log, 'bottle'),
      runningBottle: runningEvent(log, 'bottle'),
      lastDiaper: lastDiaper(log),
      lastPee: lastPee(log)?.at,
      lastPoop: lastPoop(log)?.at,
      counts: dayCounts(today),
    };
  }, [log, day, todayKinds]);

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
          <AddMenu />
        </View>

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
        <Hairline />
        <View style={{ paddingVertical: 24 }}>
          <FeedSection feed={t.active} lastFeed={t.lastFeed} lastBottle={t.lastBottle} runningBottle={t.runningBottle} />
        </View>
        <Hairline />
        <View style={{ paddingVertical: 24 }}>
          <DiaperSection last={t.lastDiaper} />
        </View>
        <Hairline />
        {t.rows.map((kind) => (
          <View key={kind}>
            {kind === 'sleep' ? (
              <SleepSection running={t.sleepRunning} />
            ) : kind === 'tummyTime' ? (
              <TummyTimeSection
                running={t.tummyRunning}
                today={t.todayEvents.filter((e): e is EventEntry => e.kind === 'tummyTime')}
              />
            ) : (
              <QuickSection kind={kind} last={lastEvent(log, kind)} />
            )}
            <Hairline />
          </View>
        ))}

        <View style={{ paddingTop: 24, gap: 6 }}>
          <SectionHeader
            title="Log"
            glyph="list"
            tint={c.ink}
            trailing={
              <Pressable
                onPress={() => router.push('/log')}
                accessibilityRole="button"
                accessibilityHint="Opens the log at today"
                hitSlop={8}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}
              >
                <DaySummary {...t.counts} />
                <Icon name="chevron" size={12} color={c.tertiary} />
              </Pressable>
            }
          />
          {t.today.length === 0 ? (
            <Text variant="footnote" tone="secondary" style={{ paddingVertical: 12 }}>
              Nothing logged today yet.
            </Text>
          ) : (
            t.today.map((e, i) => (
              <View key={e.id}>
                {i > 0 && <Hairline inset={42} />}
                <EntryRow e={e} now={now} open={showEntry} />
              </View>
            ))
          )}
        </View>
      </ScrollView>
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
} as const satisfies Record<'feed' | 'diaper' | EventKind, string>;

/** Add anything from earlier: a past feed, a diaper, or any other kind. */
function AddMenu() {
  const c = usePalette();
  // In group order: feeds, diapers, care, health.
  const actions = KIND_ORDER.map((k) => ({
    id: k,
    title: k === 'feed' ? 'Add past feed' : k === 'diaper' ? 'Add diaper' : `Add ${KIND_TITLES[k].toLowerCase()}`,
    image: MENU_SYMBOLS[k],
  }));
  return (
    <MenuView
      actions={actions}
      onPressAction={({ nativeEvent }) => {
        const id = nativeEvent.event;
        if (id === 'feed') router.push('/feed');
        else if (id === 'diaper') router.push({ pathname: '/diaper', params: { type: 'pee' } });
        else router.push({ pathname: '/event', params: { kind: id as EventKind } });
      }}
    >
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel="Add"
        style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.wash, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="plus" size={GLYPH.button} color={c.moss} />
      </View>
    </MenuView>
  );
}
