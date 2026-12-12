// One topic of the Log in full for the day or range the Log was showing: a day's Feeds, Diapers, Sleep or
// Care, every figure against the day before; or Health's entries, for a day or a range.
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View, ScrollView } from 'react-native';
import { GROUPS, inGroup, type Group } from '../data/groups';
import { useEntries } from '../data/log';
import type { Entry } from '../data/schema';
import { EntryRow, showEntry } from '../features/EntryRow';
import { LinkRow } from '../features/insights/charts';
import * as S from '../features/insights/stats';
import { Topic, useTrends, type Trends } from '../features/insights/Topics';
import { ScreenHeader } from '../features/timeline/Clock';
import { Hairline, useNow } from '../ui/components';
import { Text, usePalette } from '../ui/theme';

export default function TopicScreen() {
  const c = usePalette();
  const params = useLocalSearchParams<{ group?: string; start?: string; end?: string }>();
  const group = (GROUPS.find((g) => g.id === params.group)?.id ?? 'feeds') as Group;
  const log = useEntries();
  const now = useNow(60_000);
  const start = Number(params.start);
  const end = Number(params.end);
  const interval = useMemo(() => (start && end > start ? { start, end } : S.dayInterval(now)), [start, end, now]);
  const trends = useTrends(log, interval, now);
  const day = S.rangeDays(interval) === 1;

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader title={GROUPS.find((g) => g.id === group)!.title} />
      <Text variant="subheadline" tone="secondary" style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
        {day ? S.dayTitle(interval, now) : S.rangeTitle(interval, now)}
      </Text>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}>
        {group === 'health' ? (
          <Health log={log} trends={trends} day={day} now={now} />
        ) : (
          <Topic group={group} trends={trends} />
        )}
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
        <Text variant="subheadline" tone="secondary" style={{ paddingVertical: 24 }}>
          No medicine, temperatures or measurements {day ? 'this day' : 'in these days'}.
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
