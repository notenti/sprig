// `useTrends`: a day's or a range's totals for the Log (Summary, PeriodRhythm). They aren't compared with the time
// before: a day or days not logged would read as a baby who fed less.
import { useMemo } from 'react';
import type { Entry } from '../../data/schema';
import { longestSleep, sleepDays, sleepTotals, wakeWindowsIn, type SleepDay, type SleepTotals } from '../../data/sleep';
import { remember } from './cache';
import * as S from './stats';

const DAY = 86_400_000;

export type Trends = {
  interval: S.Interval;
  data: S.InsightData;
  totals: Period;
  /** Sleep in the period, and by day; its longest sleep with when it began, and the daytime wake windows (minutes). */
  sleep: { current: SleepTotals; days: SleepDay[]; longest: { at: number; sec: number } | null; wake: number[] };
  /** The small charts' days. */
  days: S.DayBucket[];
  careDays: S.CareDay[];
  volumeDays: S.VolumeDay[];
};

/** A day or a range of days: its data and totals, worked out once per log and range (`cache.ts`). */
export function useTrends(log: readonly Entry[], interval: S.Interval, now: number): Trends {
  return useMemo(
    () =>
      remember(log, 'trends', interval, now, () => {
        // From the day before, for the first feed's gap and sleeps that began the evening before.
        const data = S.insightData(log, { start: interval.start - DAY, end: interval.end }, now);
        return {
          interval,
          data,
          sleep: {
            current: sleepTotals(log, interval.start, Math.min(interval.end, Math.max(now, interval.start)), now),
            days: sleepDays(log, interval.start, interval.end, now),
            longest: longestSleep(log, interval.start, interval.end, now),
            wake: wakeWindowsIn(log, interval.start, Math.min(interval.end, now)),
          },
          totals: new Period(S.rangeDays(interval) > 1, S.totals(interval, data)),
          days: S.days(interval, data),
          careDays: S.careDays(interval, data),
          volumeDays: S.volumeDays(interval, data),
        };
      }),
    [log, interval, now],
  );
}

/** A period's totals; a range's figures are a day's average. */
export class Period {
  constructor(
    readonly perDay: boolean,
    readonly current: S.Totals,
  ) {}
  get div() {
    return this.perDay ? this.current.summary.days : 1;
  }
}
