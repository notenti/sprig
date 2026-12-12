// A usual day, to set one day against: the average of the seven days before it. For a day still in
// progress, each of those days counts only up to the same time of day, so a morning is compared with
// mornings. Pure: takes the newest-first log.
import { addDays } from '../../data/queries';
import type { Entry } from '../../data/schema';
import { sleepTotals } from '../../data/sleep';
import { insightData, summary } from './stats';

export type DayFigures = { feeds: number; pee: number; poop: number; sleepSec: number };

/** How many days before to average over, and how many of them must have something logged. */
export const USUAL_DAYS = 7;
const AT_LEAST = 3;

/**
 * The average of the days before `dayStart` that had anything logged, or null with fewer than three
 * of them (a first week has no usual yet). Sleep is averaged only over days with sleep logged, and is
 * null when fewer than three had any: a day without sleep logged isn't a day without sleep.
 */
export function usualDay(log: readonly Entry[], dayStart: number, now: number): (Omit<DayFigures, 'sleepSec'> & { sleepSec: number | null }) | null {
  const span = Math.min(now, addDays(dayStart, 1)) - dayStart;
  if (span <= 0) return null;
  const data = insightData(log, { start: addDays(dayStart, -USUAL_DAYS - 1), end: dayStart }, now);
  const logged: DayFigures[] = [];
  for (let k = 1; k <= USUAL_DAYS; k++) {
    const start = addDays(dayStart, -k);
    const window = { start, end: start + span };
    const s = summary(window, data);
    const sleepSec = sleepTotals(log, window.start, window.end, now).totalSec;
    if (s.feeds + s.diapers === 0 && sleepSec === 0) continue;
    logged.push({ feeds: s.feeds, pee: s.pee, poop: s.poop, sleepSec });
  }
  if (logged.length < AT_LEAST) return null;
  const mean = (xs: number[]) => xs.reduce((t, x) => t + x, 0) / xs.length;
  const slept = logged.filter((d) => d.sleepSec > 0).map((d) => d.sleepSec);
  return {
    feeds: mean(logged.map((d) => d.feeds)),
    pee: mean(logged.map((d) => d.pee)),
    poop: mean(logged.map((d) => d.poop)),
    sleepSec: slept.length >= AT_LEAST ? mean(slept) : null,
  };
}
