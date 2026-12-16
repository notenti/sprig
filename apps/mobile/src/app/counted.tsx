// What a Today so far tile counted: tap Pee and see today's pee, newest first. Each list is exactly what its tile
// counts (`countsAs`, the same rule), so the figure here always matches the tile; Sleep lists every sleep that
// touched today, and says so when one began the night before, since only its part after midnight is counted.
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { duration } from '../data/format';
import { useEntries } from '../data/log';
import { useOnClocks } from '../data/zone';
import { addDays, countsAs, onDay, startOfDay, type CountedView } from '../data/queries';
import { sleepsOn, sleepTotals } from '../data/sleep';
import { EntryRow, showEntry } from '../features/EntryRow';
import { ScreenHeader, useHeaderDivider } from '../features/timeline/Clock';
import { Hairline, useNow } from '../ui/components';
import { Press } from '../ui/press';
import { Icon, Text, usePalette, SPACE, ROW_TEXT } from '../ui/theme';

const TITLES: Record<CountedView, { title: string; none: string }> = {
  feeds: { title: 'Feeds', none: 'No feeds yet today.' },
  pee: { title: 'Pee', none: 'No pee yet today.' },
  poop: { title: 'Poop', none: 'No poop yet today.' },
  sleep: { title: 'Sleep', none: 'No sleep yet today.' },
  inPotty: { title: 'In the potty', none: 'Nothing in the potty yet today.' },
  accidents: { title: 'Accidents', none: 'No accidents today.' },
};

export default function CountedScreen() {
  const c = usePalette();
  const { divider, scrollProps } = useHeaderDivider();
  const params = useLocalSearchParams<{ what?: string }>();
  const what: CountedView = params.what && params.what in TITLES ? (params.what as CountedView) : 'feeds';
  // On the clock each was logged on, so the day's list is the day it was where the baby was.
  const log = useOnClocks(useEntries());
  const now = useNow(30_000);
  const day = startOfDay(now);

  const { entries, figure, overnight } = useMemo(() => {
    if (what === 'sleep') {
      const sleeps = sleepsOn(log, day, addDays(day, 1), now);
      const total = sleepTotals(log, day, addDays(day, 1), now).totalSec;
      return {
        entries: sleeps,
        figure: total > 0 ? duration(total) : null,
        overnight: sleeps.some((e) => e.at < day),
      };
    }
    const list = onDay(log, day).filter((e) => countsAs(e, what));
    return {
      entries: list,
      figure: list.length ? String(list.length) : null,
      overnight: false,
    };
  }, [log, day, now, what]);

  const { title, none } = TITLES[what];
  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader divider={divider} title={title} />
      <Text
        variant="subheadline"
        tone="secondary"
        figures
        style={{ paddingHorizontal: SPACE.screen, paddingBottom: SPACE.inset }}
      >
        {figure ? `${figure} since midnight` : 'Since midnight'}
      </Text>
      <ScrollView
        {...scrollProps}
        contentContainerStyle={{ paddingHorizontal: SPACE.screen, paddingBottom: SPACE.end }}
      >
        {entries.length === 0 ? (
          <Text variant="subheadline" tone="secondary" style={{ paddingVertical: SPACE.apart }}>
            {none}
          </Text>
        ) : (
          entries.map((e, i) => (
            <View key={e.id}>
              {i > 0 && <Hairline inset={ROW_TEXT} />}
              <EntryRow e={e} now={now} open={showEntry} />
            </View>
          ))
        )}
        {overnight && (
          <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.near }}>
            The sleep from last night counts from midnight.
          </Text>
        )}
        <View style={{ paddingTop: SPACE.group }}>
          <Hairline />
          <Press
            give="fade"
            onPress={() => router.push('/log')}
            accessibilityRole="button"
            accessibilityHint="Opens History at today"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.part,
              minHeight: 44,
              marginTop: SPACE.near,
            }}
          >
            <Text variant="subheadline" weight={600} color={c.ink}>
              Whole day in History
            </Text>
            <Icon name="chevron" text="footnote" color={c.ink} />
          </Press>
        </View>
      </ScrollView>
    </View>
  );
}
