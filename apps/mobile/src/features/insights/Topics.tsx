// `useTrends`: a day's or a range's totals for the Log (Summary, PeriodRhythm). They aren't compared with the time
// before: a day or days not logged would read as a baby who fed less.
import { useMemo } from 'react';
import type { Entry } from '../../data/schema';
import { sleepDays, sleepTotals, type SleepDay, type SleepTotals } from '../../data/sleep';
import * as S from './stats';

const DAY = 86_400_000;

export type Trends = {
  interval: S.Interval;
  data: S.InsightData;
  totals: Period;
  /** Sleep in the period, and by day. */
  sleep: { current: SleepTotals; days: SleepDay[] };
};

/** A day or a range of days: its data and totals. */
export function useTrends(log: readonly Entry[], interval: S.Interval, now: number): Trends {
  return useMemo(() => {
    // From the day before, for the first feed's gap and sleeps that began the evening before.
    const data = S.insightData(log, { start: interval.start - DAY, end: interval.end }, now);
    return {
      interval,
      data,
      sleep: {
        current: sleepTotals(log, interval.start, Math.min(interval.end, Math.max(now, interval.start)), now),
        days: sleepDays(log, interval.start, interval.end, now),
      },
      totals: new Period(S.rangeDays(interval) > 1, S.totals(interval, data)),
    };
  }, [log, interval, now]);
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
