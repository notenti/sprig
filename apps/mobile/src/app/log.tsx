// The log, looked back on. Two controls, on one row: when (a day, a week or a month) and what (All or
// one group, from a menu). A day is the timeline drawn to scale, with a group's figures on top; a week or month
// is figures and charts, and a day's bar opens that day here. Opens on today, All. On a day, the
// rhythm button lays the newborn rhythm beside the hours to compare with (remembered on this phone).
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { MenuView } from '@expo/ui/community/menu';
import { Pressable, ScrollView, View } from 'react-native';
import { entryDetail } from '../data/describe';
import { duration } from '../data/format';
import { GROUPS, inGroup, type Group } from '../data/groups';
import { useEntries } from '../data/log';
import { updateSettings, useSettings } from '../data/settings';
import type { Entry } from '../data/schema';
import { EntryRow, showEntry } from '../features/EntryRow';
import { LinkRow } from '../features/insights/charts';
import * as S from '../features/insights/stats';
import { Overview, Topic, useTrends, type Trends } from '../features/insights/Topics';
import { HeaderIcon, HeaderPill, ScreenHeader, useClockSizes } from '../features/timeline/Clock';
import { DayCanvas } from '../features/timeline/DayCanvas';
import { dayModel, initialHour, layout } from '../features/timeline/model';
import { DaySummary, Hairline, Segmented, useNow } from '../ui/components';
import { CORNER, Icon, solid, Text, usePalette } from '../ui/theme';

export default function Log() {
  const c = usePalette();
  const log = useEntries();
  const now = useNow(60_000);
  const [scale, setScale] = useState<S.Period>('day');
  const [anchor, setAnchor] = useState(() => Date.now());
  const [group, setGroup] = useState<Group | null>(null);
  const { rhythmOnDay } = useSettings();

  const interval = S.periodInterval(scale, anchor);
  const isCurrent = S.contains(interval, now);
  const step = (n: number) => {
    const next = S.shiftPeriod(scale, anchor, n);
    if (n > 0 && S.periodInterval(scale, next).start > now) return;
    Haptics.selectionAsync().catch(() => undefined);
    setAnchor(next);
  };
  const openDay = (day: number) => {
    Haptics.selectionAsync().catch(() => undefined);
    setScale('day');
    setAnchor(day);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader
        title={S.periodTitle(scale, interval, now)}
        beside={
          <>
            {scale === 'day' && (
              <HeaderIcon
                glyph="rhythm"
                label="Rhythm guide"
                selected={rhythmOnDay}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => undefined);
                  updateSettings({ rhythmOnDay: !rhythmOnDay });
                }}
              />
            )}
            <HeaderIcon glyph="previous" label={`Previous ${scale}`} onPress={() => step(-1)} />
            <HeaderIcon glyph="chevron" label={`Next ${scale}`} onPress={() => step(1)} disabled={isCurrent} />
          </>
        }
      >
        {!isCurrent && <HeaderPill title={scale === 'day' ? 'Today' : 'Now'} glyph="today" onPress={() => setAnchor(Date.now())} />}
      </ScreenHeader>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 }}>
        <View style={{ flex: 1 }}>
          <Segmented label="Show" options={S.PERIODS} value={scale} onChange={setScale} />
        </View>
        <GroupMenu group={group} onChange={setGroup} />
      </View>
      <Hairline />
      {scale === 'day' ? (
        <Day key={`${interval.start}-${group}`} log={log} day={interval.start} now={now} group={group} guide={rhythmOnDay} />
      ) : (
        <Period log={log} period={scale} anchor={anchor} now={now} group={group} onGroup={setGroup} openDay={openDay} />
      )}
    </View>
  );
}

/** What the Log shows: All or one group, from a system menu beside the period, so the two choices share one row. */
function GroupMenu({ group, onChange }: { group: Group | null; onChange: (g: Group | null) => void }) {
  const c = usePalette();
  const title = group === null ? 'All' : GROUPS.find((g) => g.id === group)!.title;
  return (
    <MenuView
      actions={[{ id: 'all', title: 'All' }, ...GROUPS.map((g) => ({ id: g.id, title: g.title }))].map((a) => ({
        ...a,
        state: (a.id === (group ?? 'all') ? 'on' : 'off') as 'on' | 'off',
      }))}
      onPressAction={({ nativeEvent }) => {
        const id = nativeEvent.event;
        Haptics.selectionAsync().catch(() => undefined);
        onChange(id === 'all' ? null : (id as Group));
      }}
    >
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Showing ${title}`}
        accessibilityHint="Choose what the Log shows"
        style={{
          minHeight: 44,
          paddingHorizontal: 14,
          borderRadius: CORNER,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          backgroundColor: group === null ? c.wash : solid(c, c.ink).fill,
        }}
      >
        <Text variant="subheadline" weight={600} color={group === null ? c.ink : solid(c, c.ink).ink}>
          {title}
        </Text>
        <View style={{ transform: [{ rotate: '90deg' }] }}>
          <Icon name="chevron" text="footnote" color={group === null ? c.ink : solid(c, c.ink).ink} />
        </View>
      </View>
    </MenuView>
  );
}

// MARK: Day

/**
 * The day's timeline. All: the day's counts head it and it opens where things happened. A
 * group: its figures against yesterday come first, and the timeline scrolls under them.
 */
function Day({ log, day, now, group, guide }: { log: readonly Entry[]; day: number; now: number; group: Group | null; guide: boolean }) {
  const sizes = useClockSizes();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrolled = useRef(false);
  const canvasTop = useRef<number | null>(null);
  const shown = useMemo(() => (group ? log.filter((e) => inGroup(e, group)) : log), [log, group]);
  const model = useMemo(() => dayModel(shown, day, now), [shown, day, now]);
  const trends = useTrends(log, 'day', day, now);
  const scrollToStart = () => {
    if (scrolled.current || group !== null || canvasTop.current === null) return;
    scrolled.current = true;
    // Where the first hour to show sits once rows have pushed the empty time apart.
    const { scale } = layout(model, sizes, (e) => entryDetail(e, model.now) !== null);
    scroll.current?.scrollTo({ y: Math.max(0, canvasTop.current + scale.y(model.dayStart + initialHour(model) * 3600_000)), animated: false });
  };

  return (
    <>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
        onContentSizeChange={scrollToStart}
      >
        {group === null && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 12 }}>
            <DaySummary feeds={model.feeds} pee={model.pee} poop={model.poop} />
            {model.nursingSeconds > 0 && (
              <Text variant="footnote" tone="secondary" figures>
                {duration(model.nursingSeconds)} nursing
              </Text>
            )}
          </View>
        )}
        {group !== null && group !== 'health' && (
          <View style={{ paddingTop: 12 }}>
            <Topic group={group} period="day" trends={trends} openDay={() => undefined} />
          </View>
        )}
        {model.items.length === 0 && (
          <Text variant="footnote" tone="secondary" style={{ paddingTop: 12 }}>
            {emptyDay(group)}
          </Text>
        )}
        {guide && <GuideNote />}
        <View
          style={{ paddingTop: 16 }}
          onLayout={(ev) => {
            canvasTop.current = ev.nativeEvent.layout.y + 16;
            scrollToStart();
          }}
        >
          <DayCanvas model={model} guide={guide} />
        </View>
      </ScrollView>
    </>
  );
}

/** Says what the strip beside the hours is, and opens the rhythm in full. */
function GuideNote() {
  const c = usePalette();
  return (
    <Pressable onPress={() => router.push('/rhythm')} accessibilityRole="link" accessibilityHint="Opens the rhythm in full" style={({ pressed }) => ({ paddingTop: 12, opacity: pressed ? 0.6 : 1 })}>
      <Text variant="footnote" tone="secondary">
        Beside the hours: a newborn’s rhythm. <Text variant="footnote" color={c.ink}>See it ›</Text>
      </Text>
    </Pressable>
  );
}

const emptyDay = (group: Group | null) => (group === null ? 'Nothing logged this day.' : `No ${GROUPS.find((g) => g.id === group)!.title.toLowerCase()} logged this day.`);

// MARK: Week and month

function Period({
  log,
  period,
  anchor,
  now,
  group,
  onGroup,
  openDay,
}: {
  log: readonly Entry[];
  period: S.Period;
  anchor: number;
  now: number;
  group: Group | null;
  onGroup: (g: Group) => void;
  openDay: (day: number) => void;
}) {
  const trends = useTrends(log, period, anchor, now);
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 }}>
      {group === null ? (
        <Overview trends={trends} onOpen={onGroup} />
      ) : group === 'health' ? (
        <Health log={log} trends={trends} period={period} now={now} />
      ) : (
        <Topic group={group} period={period} trends={trends} openDay={openDay} />
      )}
    </ScrollView>
  );
}

/** Medicine, temperatures and measurements in the period, newest first: too few to chart honestly. */
function Health({ log, trends, period, now }: { log: readonly Entry[]; trends: Trends; period: S.Period; now: number }) {
  const entries = log.filter((e) => inGroup(e, 'health') && S.contains(trends.interval, e.at));
  return (
    <View>
      {entries.length === 0 ? (
        <Text variant="subheadline" tone="secondary" style={{ paddingVertical: 24 }}>
          No medicine, temperatures or measurements this {period}.
        </Text>
      ) : (
        entries.map((e, i) => (
          <View key={e.id}>
            {i > 0 && <Hairline inset={58} />}
            <EntryRow e={e} now={now} open={showEntry} />
          </View>
        ))
      )}
      <View style={{ paddingTop: 16 }}>
        <Hairline />
        <View style={{ paddingTop: 16 }}>
          <LinkRow title="Growth charts" subtitle="Weight, length and head against the WHO curves" onPress={() => router.push('/baby')} />
        </View>
      </View>
    </View>
  );
}
