// A range hour by hour, day by day: each day as a row from noon to noon (up to a month of days), and how often asleep
// at each hour a week to a row (four weeks or more). Where "A typical day" lays the days over one, these keep them
// apart, so a drifting bedtime or a new long stretch shows.
import { useMemo } from 'react';
import { View } from 'react-native';
import type { Entry } from '../../data/schema';
import { Hairline, SectionHead } from '../../ui/components';
import { SPACE } from '../../ui/theme';
import { remember } from '../insights/cache';
import { AsleepHeat, DayByDay } from '../insights/SpreadCharts';
import { asleepByHour, dayRows } from '../insights/spread';
import * as S from '../insights/stats';

/** Past a month a row a day is too many rows to read. */
const MOST_ROWS = 31;
/** A heatmap of fewer than four weeks says no more than the rows. */
const LEAST_WEEKS = 4;

export function ByTheHour({
  log,
  interval,
  now,
  openDay,
}: {
  log: readonly Entry[];
  interval: S.Interval;
  now: number;
  openDay: (day: number) => void;
}) {
  const days = S.rangeDays(interval);
  const rows = useMemo(
    () => (days <= MOST_ROWS ? remember(log, 'dayRows', interval, now, () => dayRows(log, interval, now)) : []),
    [log, interval, now, days],
  );
  const weeks = useMemo(
    () =>
      days >= LEAST_WEEKS * 7
        ? remember(log, 'asleepByHour', interval, now, () => asleepByHour(log, interval, now))
        : [],
    [log, interval, now, days],
  );
  const logged = rows.some((r) => r.sleeps.length + r.feeds.length > 0);
  const slept = weeks.some((w) => w.hours.some((v) => v !== null));
  if (!logged && !slept) return null;
  return (
    <>
      {logged && (
        <>
          <SectionHead title="Day by day" sub="Each day noon to noon, so its night sits whole. Tap one to open it." />
          <DayByDay rows={rows} openDay={openDay} />
        </>
      )}
      {logged && slept && <View style={{ height: SPACE.group }} />}
      {slept && (
        <>
          <SectionHead
            title="Asleep, hour by hour"
            sub="A week to a row: the deeper, the more of its days asleep then"
          />
          <AsleepHeat weeks={weeks} />
        </>
      )}
      <Hairline />
      <View style={{ height: SPACE.section }} />
    </>
  );
}
