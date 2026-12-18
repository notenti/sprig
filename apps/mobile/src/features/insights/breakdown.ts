// The range looked at more closely, for History's Summary: bottle sizes and what was in them, where and how the
// baby slept, and the range week by week. Pure, from the newest-first log and the range's buckets; no UI.
//
// Honest by construction, as the rest of History: shares say how many entries they're of, and a week's figures are a
// day's average over the days with that thing logged, so a day nobody logged doesn't read as a day of none.
import { isEvent } from '../../data/model';
import { addDays, startOfDay } from '../../data/queries';
import type { Entry, SleepPlace, SleepQuality } from '../../data/schema';
import type { SleepDay } from '../../data/sleep';
import * as S from './stats';

const DAY = 86_400_000;

// MARK: Bottles

export type Bottles = {
  /** Finished bottles with an amount. */
  count: number;
  /** A bottle's amount, mL: the average and the least and most. */
  avgML: number;
  minML: number;
  maxML: number;
  /** All the breast milk given in bottles (formula isn't from the stash), and all that was pumped, mL. */
  breastMilkML: number;
  /** Breast milk and formula in one bottle: counted on its own, never as either. */
  mixedML: number;
  formulaML: number;
  pumpedML: number;
};

export function bottles(i: S.Interval, d: S.InsightData): Bottles | null {
  const inside = d.volumes.filter((v) => S.contains(i, v.at));
  const given = inside.filter((v) => v.kind === 'bottle');
  const pumpedML = inside.filter((v) => v.kind === 'pump').reduce((t, v) => t + v.ml, 0);
  if (given.length === 0) return null;
  const ml = given.map((v) => v.ml);
  return {
    count: given.length,
    avgML: ml.reduce((a, b) => a + b, 0) / ml.length,
    minML: Math.min(...ml),
    maxML: Math.max(...ml),
    breastMilkML: given.filter((v) => v.contents !== 'formula' && v.contents !== 'mixed').reduce((t, v) => t + v.ml, 0),
    mixedML: given.filter((v) => v.contents === 'mixed').reduce((t, v) => t + v.ml, 0),
    formulaML: given.filter((v) => v.contents === 'formula').reduce((t, v) => t + v.ml, 0),
    pumpedML,
  };
}

// MARK: Where and how the baby slept

export type Share<K> = { key: K; count: number };
export type SleepShares = {
  /** Sleeps that started in the range with where they were set, most first, and how many in all. */
  places: Share<SleepPlace>[];
  placed: number;
  qualities: Share<SleepQuality>[];
  rated: number;
};

export function sleepShares(log: readonly Entry[], i: S.Interval): SleepShares {
  const places = new Map<SleepPlace, number>();
  const qualities = new Map<SleepQuality, number>();
  for (const e of log) {
    if (e.at >= i.end) continue;
    if (e.at < i.start) break;
    if (!isEvent(e) || e.kind !== 'sleep') continue;
    if (e.place) places.set(e.place, (places.get(e.place) ?? 0) + 1);
    if (e.sleepQuality) qualities.set(e.sleepQuality, (qualities.get(e.sleepQuality) ?? 0) + 1);
  }
  const sorted = <K>(m: Map<K, number>) =>
    [...m.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
  const sum = (m: Map<unknown, number>) => [...m.values()].reduce((a, b) => a + b, 0);
  return { places: sorted(places), placed: sum(places), qualities: sorted(qualities), rated: sum(qualities) };
}

// MARK: Week by week

export type Week = {
  /** Its first day (local midnight), and how many of its days are in the range. */
  day: number;
  length: number;
  /** Week of age (1 is the week of birth), or null without a birth date. */
  age: number | null;
  /** Days that have begun, whole days (over), and whole days with anything logged. */
  begun: number;
  whole: number;
  logged: number;
  /** A day's average over the whole days with that thing logged; null with none. */
  feeds: number | null;
  asleepSec: number | null;
  pee: number | null;
  poop: number | null;
  /** The longest sleep that started in the week, seconds. */
  longestSec: number | null;
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * The range in weeks: by week of age when there's a birth date (the first and last may be part weeks), else in
 * sevens from its first day.
 */
export function weeks(
  days: S.DayBucket[],
  sleep: SleepDay[],
  birth: number | null,
  first: number | null,
  now: number,
): Week[] {
  const began = first === null ? null : startOfDay(first);
  const born = birth === null ? null : startOfDay(birth);
  const start = days[0]?.day ?? 0;
  const key = (day: number) =>
    born === null ? Math.floor(Math.round((day - start) / DAY) / 7) : Math.floor(Math.round((day - born) / DAY) / 7);
  const groups = new Map<number, { d: S.DayBucket; s: SleepDay | undefined }[]>();
  days.forEach((d, k) => {
    const g = key(d.day);
    if (!groups.has(g)) groups.set(g, []);
    // The sleep days are the same days as the buckets, in the same order.
    groups.get(g)!.push({ d, s: sleep[k]?.day === d.day ? sleep[k] : undefined });
  });
  return [...groups.entries()].map(([g, list]) => {
    // Only whole days count: today so far, or the day logging began, would pull every average down.
    const whole = list.filter(({ d }) => addDays(d.day, 1) <= now && d.day !== began);
    const fed = whole.filter(({ d }) => d.feeds + d.bottles > 0);
    const changed = whole.filter(({ d }) => d.diapers + d.pee + d.poop + d.inPotty + d.accidents > 0);
    const slept = whole.filter(({ s }) => s !== undefined && s.napSec + s.nightSec > 0);
    const logged = whole.filter((x) => fed.includes(x) || changed.includes(x) || slept.includes(x));
    const longest = Math.max(0, ...slept.map(({ s }) => s!.longestSec));
    return {
      day: list[0].d.day,
      length: list.length,
      age: born === null ? null : g + 1,
      begun: list.filter(({ d }) => d.day <= now).length,
      whole: whole.length,
      logged: logged.length,
      feeds: avg(fed.map(({ d }) => d.feeds + d.bottles)),
      asleepSec: avg(slept.map(({ s }) => s!.napSec + s!.nightSec)),
      pee: avg(changed.map(({ d }) => d.pee)),
      poop: avg(changed.map(({ d }) => d.poop)),
      longestSec: longest > 0 ? longest : null,
    };
  });
}

/** The day after a week's last day, for opening it. */
export const weekEnd = (w: Week) => addDays(w.day, w.length);
