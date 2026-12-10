import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { toCSV } from '../../data/csv';
import { dayTitle } from '../../data/format';
import { entries, useEntries } from '../../data/log';
import { dayCounts, startOfDay } from '../../data/queries';
import type { Entry } from '../../data/schema';
import { EntryRow } from '../../features/EntryRow';
import { DaySummary, Hairline, useNow } from '../../ui/components';
import { Icon, Text, usePalette } from '../../ui/theme';

const FILTERS = ['All', 'Feeds', 'Diapers', 'Pumping', 'Health', 'Care'] as const;
type Filter = (typeof FILTERS)[number];

function matches(e: Entry, f: Filter) {
  switch (f) {
    case 'All':
      return true;
    case 'Feeds':
      return e.kind === 'feed' || e.kind === 'bottle';
    case 'Diapers':
      return e.kind === 'diaper';
    case 'Pumping':
      return e.kind === 'pump';
    case 'Health':
      return e.kind === 'medicine' || e.kind === 'temperature' || e.kind === 'growth';
    case 'Care':
      return e.kind === 'tummyTime' || e.kind === 'bath';
  }
}

export default function History() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const log = useEntries();
  const now = useNow(60_000);
  const [filter, setFilter] = useState<Filter>('All');

  const sections = useMemo(() => {
    const out: { day: number; data: Entry[]; all: Entry[] }[] = [];
    let current: (typeof out)[number] | undefined;
    for (const e of log) {
      const day = startOfDay(e.at);
      if (!current || current.day !== day) {
        current = { day, data: [], all: [] };
        out.push(current);
      }
      current.all.push(e);
      if (matches(e, filter)) current.data.push(e);
    }
    return out.filter((s) => s.data.length);
  }, [log, filter]);

  return (
    <View style={{ flex: 1, backgroundColor: c.paper, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginBottom: 8 }}>
        <Text variant="largeTitle" weight={700} style={{ flex: 1 }} accessibilityRole="header">
          History
        </Text>
        <Pressable
          onPress={exportCSV}
          accessibilityRole="button"
          accessibilityLabel="Export CSV"
          accessibilityHint="Shares every entry as a spreadsheet file"
          style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: pressed ? c.hairline : c.wash, alignItems: 'center', justifyContent: 'center' })}
        >
          <Icon name="share" size={17} color={c.moss} />
        </Pressable>
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: 8 }}>
          {FILTERS.map((f) => {
            const selected = f === filter;
            return (
              <Pressable
                key={f}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setFilter(f)}
                style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: selected ? c.moss : c.wash }}
              >
                <Text variant="subheadline" weight={selected ? 600 : 400} color={selected ? c.paper : c.ink}>
                  {f}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <SectionList
        contentInsetAdjustmentBehavior="automatic"
        sections={sections}
        keyExtractor={(e) => e.id}
        stickySectionHeadersEnabled
        initialNumToRender={20}
        windowSize={11}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
        renderSectionHeader={({ section }) => {
          const counts = dayCounts(section.all);
          return (
            <Pressable
              onPress={() => router.push({ pathname: '/day', params: { day: String(section.day) } })}
              accessibilityRole="button"
              accessibilityHint="Opens the day's timeline"
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 18, paddingBottom: 6, backgroundColor: c.paper, opacity: pressed ? 0.6 : 1 })}
            >
              <Text variant="body" weight={600} style={{ flex: 1 }} accessibilityRole="header">
                {dayTitle(section.day, now)}
              </Text>
              <DaySummary {...counts} />
              <Icon name="chevron" size={12} color={c.tertiary} />
            </Pressable>
          );
        }}
        ItemSeparatorComponent={() => <Hairline inset={42} />}
        renderItem={({ item }) => <EntryRow e={item} now={now} />}
        ListEmptyComponent={
          <View style={{ alignItems: 'center', paddingTop: 80, gap: 8 }}>
            <Text variant="title3" weight={600}>
              {filter === 'All' ? 'Nothing logged yet' : `No ${filter.toLowerCase()} yet`}
            </Text>
            <Text variant="subheadline" tone="secondary">
              Everything you log shows up here.
            </Text>
          </View>
        }
      />
    </View>
  );
}

async function exportCSV() {
  try {
    const file = new File(Paths.cache, 'sprig-export.csv');
    if (file.exists) file.delete();
    file.create();
    file.write(toCSV(entries()));
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Sprig export', UTI: 'public.comma-separated-values-text' });
  } catch (error) {
    Alert.alert("Couldn't export", String(error));
  }
}
