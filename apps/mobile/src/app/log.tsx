// The log, looked back on: a day, a week or a month. A day is mostly the day itself: one line of
// figures against a usual day (Today already has the counts), then the timeline. A week or month
// opens on Today's sections (Feed, Diaper, Sleep, and Care and Health when there are any) as count
// tiles with small charts by day, each opening its topic in full. Under them the time itself: a day is the timeline drawn to scale, a week or month a calendar with a
// column a day, and tapping a day opens it here. Opens on today. On a day, the rhythm button lays
// the newborn rhythm beside the hours to compare with (remembered on this phone).
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import type { Group } from '../data/groups';
import { useEntries } from '../data/log';
import { updateSettings, useSettings } from '../data/settings';
import type { Entry } from '../data/schema';
import * as S from '../features/insights/stats';
import { DayStrip, Summary } from '../features/insights/Summary';
import { useTrends } from '../features/insights/Topics';
import { HeaderIcon, HeaderPill, ScreenHeader } from '../features/timeline/Clock';
import { DayCanvas } from '../features/timeline/DayCanvas';
import { dayModel } from '../features/timeline/model';
import { PeriodCalendar } from '../features/timeline/PeriodCalendar';
import { Hairline, SectionHead, Segmented, useNow } from '../ui/components';
import { Text, usePalette } from '../ui/theme';

export default function Log() {
  const c = usePalette();
  const log = useEntries();
  const now = useNow(60_000);
  const [scale, setScale] = useState<S.Period>('day');
  const [anchor, setAnchor] = useState(() => Date.now());
  const { rhythmOnDay } = useSettings();
  // A topic's chart sends a day back here to open.
  const { day } = useLocalSearchParams<{ day?: string }>();
  const [opened, setOpened] = useState<string | undefined>(undefined);
  if (day !== opened) {
    setOpened(day);
    if (Number(day)) {
      setScale('day');
      setAnchor(Number(day));
    }
  }

  const interval = S.periodInterval(scale, anchor);
  const isCurrent = S.contains(interval, now);
  const trends = useTrends(log, scale, anchor, now);
  const step = (n: number) => {
    const next = S.shiftPeriod(scale, anchor, n);
    if (n > 0 && S.periodInterval(scale, next).start > now) return;
    Haptics.selectionAsync().catch(() => undefined);
    setAnchor(next);
  };
  const openDay = (d: number) => {
    Haptics.selectionAsync().catch(() => undefined);
    setScale('day');
    setAnchor(d);
  };
  const openTopic = (group: Group) => router.push({ pathname: '/trends', params: { group, period: scale, anchor: String(anchor) } });

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader
        title={S.periodTitle(scale, interval, now)}
        beside={
          <>
            <HeaderIcon glyph="previous" label={`Previous ${scale}`} onPress={() => step(-1)} />
            <HeaderIcon glyph="chevron" label={`Next ${scale}`} onPress={() => step(1)} disabled={isCurrent} />
          </>
        }
      >
        {!isCurrent && <HeaderPill title={scale === 'day' ? 'Today' : 'Now'} glyph="today" onPress={() => setAnchor(Date.now())} />}
      </ScreenHeader>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 }}>
        <Segmented label="Show" options={S.PERIODS} value={scale} onChange={setScale} />
      </View>
      <ScrollView key={`${scale}-${interval.start}`} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}>
        {scale === 'day' ? <DayStrip log={log} trends={trends} now={now} onOpen={openTopic} /> : <Summary log={log} trends={trends} period={scale} onOpen={openTopic} />}
        <Hairline />
        <View style={{ height: 18 }} />
        {scale === 'day' ? (
          <Day log={log} day={interval.start} now={now} guide={rhythmOnDay} />
        ) : (
          <>
            <SectionHead title={scale === 'week' ? 'The week' : 'The month'} sub="A column a day, midnight to midnight" />
            <PeriodCalendar log={log} interval={interval} now={now} openDay={openDay} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** The day itself, to scale, with the rhythm toggle on its heading. */
function Day({ log, day, now, guide }: { log: readonly Entry[]; day: number; now: number; guide: boolean }) {
  const model = useMemo(() => dayModel(log, day, now), [log, day, now]);
  return (
    <>
      <SectionHead title="The day" sub={model.items.length === 0 ? undefined : `${model.items.length} ${model.items.length === 1 ? 'entry' : 'entries'}`}>
        <HeaderIcon
          glyph="rhythm"
          label="Rhythm guide"
          selected={guide}
          onPress={() => {
            Haptics.selectionAsync().catch(() => undefined);
            updateSettings({ rhythmOnDay: !guide });
          }}
        />
      </SectionHead>
      {guide && <GuideNote />}
      <View style={{ paddingTop: 8 }}>
        <DayCanvas model={model} guide={guide} />
      </View>
    </>
  );
}

/** Says what the strip beside the hours is, and opens the rhythm in full. */
function GuideNote() {
  const c = usePalette();
  return (
    <Pressable onPress={() => router.push('/rhythm')} accessibilityRole="link" accessibilityHint="Opens the rhythm in full" style={({ pressed }) => ({ paddingBottom: 8, opacity: pressed ? 0.6 : 1 })}>
      <Text variant="footnote" tone="secondary">
        Beside the hours: a newborn’s rhythm. <Text variant="footnote" color={c.ink}>See it ›</Text>
      </Text>
    </Pressable>
  );
}
