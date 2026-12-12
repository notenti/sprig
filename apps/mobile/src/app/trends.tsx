// One topic of the Log in full (Feeds, Diapers, Sleep, Care or Health) for the period the Log was
// showing: every figure against the period before and, for a week or month, the charts. A day's bar
// goes back to the Log at that day.
import { router, useLocalSearchParams } from 'expo-router';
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
  const params = useLocalSearchParams<{ group?: string; period?: string; anchor?: string }>();
  const group = (GROUPS.find((g) => g.id === params.group)?.id ?? 'feeds') as Group;
  const period = (S.PERIODS.find((p) => p.value === params.period)?.value ?? 'week') as S.Period;
  const log = useEntries();
  const now = useNow(60_000);
  const anchor = Number(params.anchor) || now;
  const trends = useTrends(log, period, anchor, now);
  const openDay = (day: number) => router.dismissTo({ pathname: '/log', params: { day: String(day) } });

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader title={GROUPS.find((g) => g.id === group)!.title} />
      <Text variant="subheadline" tone="secondary" style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
        {S.periodTitle(period, trends.interval, now)}
      </Text>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}>
        {group === 'health' ? (
          <Health log={log} trends={trends} period={period} now={now} />
        ) : (
          <Topic group={group} period={period} trends={trends} openDay={openDay} />
        )}
      </ScrollView>
    </View>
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
