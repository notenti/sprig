// The Log's own range: a month calendar, tap the first day and then the last (tap a day before the first to start
// over), then Show. Days still to come can't be picked. The range is saved as this phone's Log range, so the Log
// opens on it next time too. A small dot under a day says something was logged that day, so a gap shows before its
// averages do (History doesn't count days not logged as days the baby did less).
import { haptic } from '../ui/haptics';
import { getCalendars } from 'expo-localization';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useEntries } from '../data/log';
import { addDays, loggedDays, startOfDay } from '../data/queries';
import { updateSettings } from '../data/settings';
import { Sheet } from '../features/editor/Form';
import { rangeTitle } from '../features/insights/stats';
import { HeaderIcon } from '../features/timeline/Clock';
import { useNow } from '../ui/components';
import { solid, Text, usePalette, SPACE } from '../ui/theme';

/** A seventh of the row, a hair under so seven always fit on one line. */
const CELL = '14.28%';

export default function PickDates() {
  const c = usePalette();
  const now = useNow(60_000);
  const today = startOfDay(now);
  const params = useLocalSearchParams<{ start?: string; end?: string }>();
  const [first, setFirst] = useState<number | null>(() =>
    Number(params.start) ? startOfDay(Number(params.start)) : null,
  );
  const [last, setLast] = useState<number | null>(() =>
    Number(params.end) ? Math.min(addDays(startOfDay(Number(params.end)), -1), today) : null,
  );
  const log = useEntries();
  const logged = useMemo(() => loggedDays(log), [log]);
  const [month, setMonth] = useState(() => {
    const d = new Date(last ?? today);
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  });

  const pick = (d: number) => {
    haptic.select();
    if (first === null || last !== null || d < first) {
      setFirst(d);
      setLast(null);
    } else setLast(d);
  };
  const end = last ?? first;
  const days = first !== null && end !== null ? Math.round((addDays(end, 1) - first) / 86_400_000) : 0;
  let empty = 0;
  for (let d = first ?? 0; first !== null && end !== null && d <= end; d = addDays(d, 1)) if (!logged.has(d)) empty++;
  const show = () => {
    if (first === null || end === null) return;
    updateSettings({ logRange: { start: first, end: addDays(end, 1) } });
    router.dismissTo({ pathname: '/log', params: { picked: String(Date.now()) } });
  };

  const m = new Date(month);
  const step = (n: number) => setMonth(new Date(m.getFullYear(), m.getMonth() + n, 1).getTime());
  const lead = (m.getDay() - firstWeekday() + 7) % 7;
  const count = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(lead).fill(null),
    ...Array.from({ length: count }, (_, k) => new Date(m.getFullYear(), m.getMonth(), k + 1).getTime()),
  ];
  const weekdays = Array.from({ length: 7 }, (_, k) =>
    new Date(2023, 0, 1 + ((k + firstWeekday()) % 7)).toLocaleDateString([], {
      weekday: 'narrow',
    }),
  );
  const on = solid(c, c.ink);

  return (
    <Sheet title="Pick dates" saveTitle="Show" canSave={first !== null} onSave={show}>
      <Text
        variant="footnote"
        tone="secondary"
        style={{ paddingTop: SPACE.part, paddingBottom: SPACE.group, textAlign: 'center' }}
      >
        {first === null ? 'Tap the first day' : last === null ? 'Now tap the last day' : 'Tap a day to start again'}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingBottom: SPACE.inset }}>
        <Text variant="body" weight={600} style={{ flex: 1 }}>
          {m.toLocaleDateString([], { month: 'long', year: 'numeric' })}
        </Text>
        <View style={{ flexDirection: 'row', gap: SPACE.near }}>
          <HeaderIcon glyph="previous" label="Previous month" onPress={() => step(-1)} />
          <HeaderIcon
            glyph="chevron"
            label="Next month"
            onPress={() => step(1)}
            disabled={new Date(m.getFullYear(), m.getMonth() + 1, 1).getTime() > now}
          />
        </View>
      </View>
      <View
        style={{ flexDirection: 'row' }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {weekdays.map((w, k) => (
          <Text
            key={k}
            variant="caption"
            tone="secondary"
            style={{ flex: 1, textAlign: 'center', paddingBottom: SPACE.near }}
          >
            {w}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((d, k) => {
          if (d === null) return <View key={`x${k}`} style={{ width: CELL, height: 44 }} />;
          const future = d > today;
          const ends = d === first || d === end;
          const inside = first !== null && end !== null && d > first && d < end;
          const has = logged.has(d);
          return (
            <View key={d} style={{ width: CELL, height: 44, padding: SPACE.part }}>
              <Pressable
                disabled={future}
                onPress={() => pick(d)}
                accessibilityRole="button"
                accessibilityState={{ selected: ends || inside, disabled: future }}
                accessibilityLabel={`${new Date(d).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}${has || future ? '' : ', nothing logged'}`}
                style={({ pressed }) => ({
                  flex: 1,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: ends ? on.fill : inside ? c.wash : pressed ? c.hairline : 'transparent',
                })}
              >
                <Text
                  variant="subheadline"
                  figures
                  weight={ends || d === today ? 600 : 400}
                  color={ends ? on.ink : future ? c.stone : c.ink}
                >
                  {new Date(d).getDate()}
                </Text>
                {has && (
                  <View
                    style={{
                      position: 'absolute',
                      bottom: 5,
                      width: 4,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor: ends ? on.ink : c.secondary,
                    }}
                  />
                )}
              </Pressable>
            </View>
          );
        })}
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: SPACE.near,
          paddingTop: SPACE.inset,
        }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c.secondary }} />
        <Text variant="caption" tone="secondary">
          Something logged
        </Text>
      </View>
      <Text variant="subheadline" tone="secondary" figures style={{ paddingTop: SPACE.group, textAlign: 'center' }}>
        {first === null || end === null
          ? ' '
          : `${rangeTitle({ start: first, end: addDays(end, 1) }, now)} · ${days} ${days === 1 ? 'day' : 'days'}${empty ? ` · ${empty} with nothing logged` : ''}`}
      </Text>
    </Sheet>
  );
}

/** The phone's first day of the week, 0 = Sunday. */
function firstWeekday() {
  const first = getCalendars()[0]?.firstWeekday; // 1 = Sunday
  return first ? (first - 1) % 7 : 0;
}
