// One day, midnight to midnight, as a timeline drawn to scale. Opened from Today's Log header and
// from History's day headers. Port of DayTimelineView in App/DayTimeline.swift.
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';
import { entryDetail } from '../data/describe';
import { dayTitle, duration } from '../data/format';
import { useEntries } from '../data/log';
import { addDays, startOfDay } from '../data/queries';
import { DaySummary, Hairline, useNow } from '../ui/components';
import { Text, usePalette } from '../ui/theme';
import { HeaderIcon, HeaderPill, ScreenHeader, useClockSizes } from '../features/timeline/Clock';
import { DayCanvas } from '../features/timeline/DayCanvas';
import { dayModel, initialHour, layout } from '../features/timeline/model';

export default function Day() {
  const c = usePalette();
  const params = useLocalSearchParams<{ day?: string }>();
  const now = useNow(60_000);
  const [day, setDay] = useState(() => startOfDay(params.day ? Number(params.day) : Date.now()));
  const log = useEntries();
  const model = useMemo(() => dayModel(log, day, now), [log, day, now]);
  const isToday = day === startOfDay(now);

  const step = (n: number) => {
    const next = addDays(day, n);
    if (next > now) return;
    Haptics.selectionAsync().catch(() => undefined);
    setDay(next);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader
        title={dayTitle(day, now)}
        beside={
          <>
            <HeaderIcon glyph="previous" label="Previous day" onPress={() => step(-1)} />
            <HeaderIcon glyph="chevron" label="Next day" onPress={() => step(1)} disabled={isToday} />
          </>
        }
      >
        <HeaderPill title="Rhythm" glyph="rhythm" onPress={() => router.push('/rhythm')} />
      </ScreenHeader>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 }}>
        <DaySummary feeds={model.feeds} pee={model.pee} poop={model.poop} />
        {model.nursingSeconds > 0 && (
          <Text variant="footnote" tone="secondary" figures>
            {duration(model.nursingSeconds)} nursing
          </Text>
        )}
      </View>
      <Hairline />
      {/* A new day starts at its own first hour, so the ScrollView is rebuilt per day. */}
      <DayScroll key={day} model={model} />
    </View>
  );
}

function DayScroll({ model }: { model: ReturnType<typeof dayModel> }) {
  const sizes = useClockSizes();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrolled = useRef(false);
  return (
    <ScrollView
      ref={scroll}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32 }}
      onContentSizeChange={() => {
        if (scrolled.current) return;
        scrolled.current = true;
        // Where the first hour to show sits once rows have pushed the empty time apart.
        const { scale } = layout(model, sizes, (e) => entryDetail(e, model.now) !== null);
        scroll.current?.scrollTo({ y: Math.max(0, scale.y(model.dayStart + initialHour(model) * 3600_000)), animated: false });
      }}
    >
      <DayCanvas model={model} />
    </ScrollView>
  );
}
