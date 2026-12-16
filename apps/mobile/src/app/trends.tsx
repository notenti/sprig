// Health's entries for the day or range the Log was showing (the Log's Health › See all).
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View, ScrollView } from 'react-native';
import { GROUPS, inGroup } from '../data/groups';
import { useEntries } from '../data/log';
import { useOnClocks } from '../data/zone';
import type { Entry } from '../data/schema';
import { EntryRow, showEntry } from '../features/EntryRow';
import { LinkRow } from '../features/insights/charts';
import * as S from '../features/insights/stats';
import { useTrends, type Trends } from '../features/insights/Topics';
import { ScreenHeader, useHeaderDivider } from '../features/timeline/Clock';
import { Hairline, useNow } from '../ui/components';
import { Text, usePalette, SPACE, ROW_TEXT } from '../ui/theme';

export default function TopicScreen() {
  const { divider, scrollProps } = useHeaderDivider();
  const c = usePalette();
  const params = useLocalSearchParams<{ start?: string; end?: string }>();
  const log = useOnClocks(useEntries());
  const now = useNow(60_000);
  const start = Number(params.start);
  const end = Number(params.end);
  const interval = useMemo(() => (start && end > start ? { start, end } : S.dayInterval(now)), [start, end, now]);
  const trends = useTrends(log, interval, now);
  const day = S.rangeDays(interval) === 1;

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader divider={divider} title={GROUPS.find((g) => g.id === 'health')!.title} />
      <Text
        variant="subheadline"
        tone="secondary"
        style={{ paddingHorizontal: SPACE.screen, paddingBottom: SPACE.inset }}
      >
        {day ? S.dayTitle(interval, now) : S.rangeTitle(interval, now)}
      </Text>
      <ScrollView
        {...scrollProps}
        contentContainerStyle={{ paddingHorizontal: SPACE.screen, paddingBottom: SPACE.end }}
      >
        <Health log={log} trends={trends} day={day} now={now} />
      </ScrollView>
    </View>
  );
}

/** Medicine, temperatures and measurements in the period, newest first: too few to chart honestly. */
function Health({ log, trends, day, now }: { log: readonly Entry[]; trends: Trends; day: boolean; now: number }) {
  const entries = log.filter((e) => inGroup(e, 'health') && S.contains(trends.interval, e.at));
  return (
    <View>
      {entries.length === 0 ? (
        <Text variant="subheadline" tone="secondary" style={{ paddingVertical: SPACE.apart }}>
          No medicine, temperatures or measurements {day ? 'this day' : 'in these days'}.
        </Text>
      ) : (
        entries.map((e, i) => (
          <View key={e.id}>
            {i > 0 && <Hairline inset={ROW_TEXT} />}
            <EntryRow e={e} now={now} open={showEntry} />
          </View>
        ))
      )}
      <View style={{ paddingTop: SPACE.group }}>
        <Hairline />
        <View style={{ paddingTop: SPACE.group }}>
          <LinkRow
            title="Growth charts"
            subtitle="Weight, length and head against the WHO curves"
            onPress={() => router.push('/baby')}
          />
        </View>
      </View>
    </View>
  );
}
