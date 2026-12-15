// One day as a plain list, grouped by part of the day (night, morning, afternoon, evening): each entry one row with
// its time, its badge, what it was and, where it helps, when a sleep ended or how long after the last feed it came. Not to
// scale and with nothing to measure against: what was logged, in order, readable at a glance. Tap a row to open it in place.
import { memo, useMemo } from 'react';
import { View } from 'react-native';
import { entryDetail, entryTitle } from '../../data/describe';
import { duration, time } from '../../data/format';
import { endOf, isFeed } from '../../data/model';
import { addDays } from '../../data/queries';
import type { Entry } from '../../data/schema';
import { Hairline } from '../../ui/components';
import { Text } from '../../ui/theme';
import { EntryBadge } from '../EntryRow';
import { OpenRow, useOpenRows } from '../OpenRow';
import { dayModel, type Item } from './model';

const HOUR = 3600_000;
/** A longer gap between feeds is more likely a feed not logged than a long stretch: it isn't shown. */
const LONGEST_GAP = 6 * HOUR;
const PARTS = [
  { title: 'Night', from: 0 },
  { title: 'Morning', from: 6 },
  { title: 'Afternoon', from: 12 },
  { title: 'Evening', from: 18 },
] as const;
/** Where a row's words start (its time's column, the badge and their gaps): the open half and the hairlines line up there. */
const INSET = 126;
const isFeeding = (e: Entry) => isFeed(e) || e.kind === 'bottle';

export function DayList({ log, day, now }: { log: readonly Entry[]; day: number; now: number }) {
  // A row opens in place (`OpenRow`); a new day (this list is drawn afresh) starts with them all folded.
  const opens = useOpenRows();
  const model = useMemo(() => dayModel(log, day, now), [log, day, now]);
  // Feed starts from the day before too, for the first feed's gap.
  const feedStarts = useMemo(
    () =>
      log
        .filter((e) => isFeeding(e) && e.at >= addDays(day, -1) && e.at < addDays(day, 1))
        .map((e) => e.at)
        .sort((a, b) => a - b),
    [log, day],
  );
  const asleep = model.items.filter((i) => i.entry.kind === 'sleep').reduce((t, i) => t + (i.end - i.start), 0) / 1000;
  const diapers = model.items.filter((i) => i.entry.kind === 'diaper').length;
  // Sits on the potty and accidents, named only on days that have them.
  const potty = model.items.filter((i) => i.entry.kind === 'potty');
  const accidents = potty.filter((i) => (i.entry as { outcome?: string }).outcome === 'accident').length;
  const sits = potty.length - accidents;

  const counts = [
    `${model.feeds} ${model.feeds === 1 ? 'feed' : 'feeds'}`,
    `${diapers} ${diapers === 1 ? 'diaper' : 'diapers'}`,
    sits > 0 ? `${sits} on the potty` : null,
    accidents > 0 ? `${accidents} ${accidents === 1 ? 'accident' : 'accidents'}` : null,
    asleep > 0 ? `${duration(asleep)} asleep` : null,
  ].filter(Boolean);

  if (model.items.length === 0) {
    return (
      <Text variant="subheadline" tone="secondary" style={{ paddingVertical: 16 }}>
        {model.isToday ? 'Nothing logged yet today.' : 'Nothing logged this day.'}
      </Text>
    );
  }

  const partOf = (i: Item) => {
    if (i.entry.at < day) return 0; // From the night before: it opens the night.
    const h = new Date(i.start).getHours();
    return PARTS.reduce((k, p, n) => (h >= p.from ? n : k), 0);
  };

  return (
    <View>
      <Text variant="subheadline" tone="secondary" figures style={{ paddingTop: 12, paddingBottom: 4 }}>
        {counts.join(' · ')}
      </Text>
      {PARTS.map((part, n) => {
        const items = model.items.filter((i) => partOf(i) === n);
        if (items.length === 0) return null;
        return (
          <View key={part.title}>
            <Text variant="footnote" weight={600} tone="secondary" accessibilityRole="header" style={{ paddingTop: 18, paddingBottom: 2 }}>
              {part.title}
            </Text>
            {items.map((i, k) => (
              <View key={i.entry.id}>
                {/* Inset to the text, so the times and badges read as one column. */}
                {k > 0 && (
                  <View style={{ marginLeft: INSET }}>
                    <Hairline />
                  </View>
                )}
                <DayRow
                  item={i}
                  log={log}
                  day={day}
                  now={now}
                  feedStarts={feedStarts}
                  open={opens.openId === i.entry.id}
                  onToggle={opens.toggle}
                />
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

// Memoized: a day can hold a hundred rows, and opening one should redraw only the rows that change.
const DayRow = memo(function DayRow({
  item,
  log,
  day,
  now,
  feedStarts,
  open,
  onToggle,
}: {
  item: Item;
  log: readonly Entry[];
  day: number;
  now: number;
  feedStarts: number[];
  open: boolean;
  onToggle: (id: string) => void;
}) {
  const e = item.entry;
  const title = entryTitle(e, now);
  const notes: string[] = [];
  let gap: string | null = null;
  const detail = entryDetail(e, now);
  if (detail) notes.push(detail);
  if (e.kind === 'sleep' || e.kind === 'tummyTime') {
    if (item.running) notes.push(`Since ${time(e.at)}`);
    else if (endOf(e) !== null) notes.push(`Until ${time(endOf(e)!)}`);
  }
  if (isFeeding(e)) {
    const before = feedStarts.filter((t) => t < e.at).pop();
    if (before !== undefined && e.at - before <= LONGEST_GAP) gap = duration((e.at - before) / 1000); // Since the last feed started.
  }
  const yesterday = e.at < day;
  // No-break spaces: "after 2h 25m" moves to the next line whole rather than splitting.
  const shown = gap ? [...notes, `after ${gap}`.replace(/ /g, '\u00a0')] : notes;
  return (
    <OpenRow
      e={e}
      log={log}
      now={now}
      open={open}
      // Under the badge: the words' column (INSET) is too narrow for the fields.
      inset={78}
      onToggle={() => onToggle(e.id)}
      label={[yesterday ? `${time(e.at)} yesterday` : time(e.at), title, ...notes, gap && `${gap} after the last feed`].filter(Boolean).join(', ')}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 12 }}
      face={
        <>
          <View style={{ width: 66 }}>
            <Text variant="subheadline" weight={600} figures numberOfLines={1} adjustsFontSizeToFit>
              {time(e.at)}
            </Text>
            {yesterday && (
              <Text variant="caption" tone="secondary">
                Yesterday
              </Text>
            )}
          </View>
          <EntryBadge e={e} size={36} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="subheadline" weight={600} figures numberOfLines={2}>
              {title}
            </Text>
            {shown.length > 0 && (
              <Text variant="footnote" tone="secondary" figures numberOfLines={3}>
                {shown.join(' · ')}
              </Text>
            )}
          </View>
        </>
      }
    />
  );
});
