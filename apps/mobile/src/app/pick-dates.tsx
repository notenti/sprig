// The Log's own range: a month calendar (swipe or the arrows for another month), tap the first day and then the last,
// or hold a day and drag to the other end, then Show. Days still to come can't be picked. The range is saved as this phone's Log range, so the Log
// opens on it next time too. A small dot under a day says something was logged that day, so a gap shows before its
// averages do (History doesn't count days not logged as days the baby did less).
import { haptic } from '../ui/haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useEntries } from '../data/log';
import { addDays, loggedDays, startOfDay } from '../data/queries';
import { updateSettings } from '../data/settings';
import { Sheet } from '../features/editor/Form';
import { rangeTitle } from '../features/insights/stats';
import { DayGrid, Weekdays } from '../features/calendar/DayGrid';
import {
  dragRange,
  firstWeekday,
  monthDays,
  monthOf,
  type Picked,
  tapRange,
  weekdayNames,
} from '../features/calendar/days';
import { MonthPager } from '../features/calendar/MonthPager';
import { useNow } from '../ui/components';
import { Text, usePalette, SPACE } from '../ui/theme';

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
  const [month, setMonth] = useState(() => monthOf(last ?? today));
  const [dragging, setDragging] = useState(false);
  const fw = firstWeekday();

  const pick = (p: Picked) => {
    setFirst(p.length ? p[0] : null);
    setLast(p.length === 2 ? p[1] : null);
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
  const picked: Picked = first === null ? [] : last === null ? [first] : [first, last];

  return (
    <Sheet title="Pick dates" saveTitle="Show" canSave={first !== null} onSave={show}>
      <Text
        variant="footnote"
        tone="secondary"
        style={{ paddingTop: SPACE.part, paddingBottom: SPACE.group, textAlign: 'center' }}
      >
        {first === null
          ? 'Tap the first day, or hold one and drag'
          : last === null
            ? 'Now tap the last day'
            : 'Tap a day to start again'}
      </Text>
      <MonthPager
        month={month}
        onMonth={setMonth}
        latest={monthOf(today)}
        locked={dragging}
        above={<Weekdays names={weekdayNames(fw)} />}
      >
        {(m) => (
          <DayGrid
            days={monthDays(m, fw)}
            look={(d) => {
              const future = d > today;
              return {
                fill:
                  d === first || d === end
                    ? 'solid'
                    : first !== null && end !== null && d > first && d < end
                      ? 'wash'
                      : undefined,
                dot: logged.has(d),
                today: d === today,
                muted: future || monthOf(d) !== m,
                disabled: future,
              };
            }}
            onTap={(d) => {
              haptic.select();
              pick(tapRange(picked, d));
            }}
            onDrag={(held, at) => {
              setDragging(true);
              pick(dragRange(held, at));
            }}
            onDragEnd={() => setDragging(false)}
          />
        )}
      </MonthPager>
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
          : `${rangeTitle({ start: first, end: addDays(end, 1) }, now)}, ${days} ${days === 1 ? 'day' : 'days'}${empty ? `, ${empty} with nothing logged` : ''}`}
      </Text>
    </Sheet>
  );
}
