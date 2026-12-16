// Well-child checkups at the AAP's visit ages (Bright Futures: 3 to 5 days, then 1, 2, 4, 6, 9, 12, 15, 18, 24 and
// 30 months), worked out from the birth date. Nothing is stored for the schedule: a visit is done once a growth
// entry marked as a well visit is logged in its window, so both phones agree and nothing needs clearing.
import { isEvent } from './model';
import { addDays, startOfDay } from './queries';
import type { Entry, EventEntry } from './schema';

/** Each visit: its name, and the age it's for (days after birth, or months). */
const VISITS: readonly { name: string; days?: number; months?: number }[] = [
  { name: '3–5 day checkup', days: 3 },
  { name: '1-month checkup', months: 1 },
  { name: '2-month checkup', months: 2 },
  { name: '4-month checkup', months: 4 },
  { name: '6-month checkup', months: 6 },
  { name: '9-month checkup', months: 9 },
  { name: '12-month checkup', months: 12 },
  { name: '15-month checkup', months: 15 },
  { name: '18-month checkup', months: 18 },
  { name: '2-year checkup', months: 24 },
  { name: '30-month checkup', months: 30 },
];

/** Shown on Today from a week before the visit's age. */
const LEAD_DAYS = 7;
/** A visit logged up to two weeks early counts for it; earlier counts for the one before. */
const EARLY_DAYS = 14;
/** Shown at most four weeks past the visit's age, so a visit never logged doesn't stay forever. */
const LATE_DAYS = 28;

export type WellVisit = { name: string; at: number; done: EventEntry | null };

/** The day of each visit for a baby born on `birth` (local midnight), in order. */
function visitDays(birth: number): { name: string; at: number }[] {
  return VISITS.map((v) => {
    if (v.days !== undefined) return { name: v.name, at: addDays(startOfDay(birth), v.days) };
    const d = new Date(birth);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + v.months!);
    // The same day of the month, or the month's last day (born on the 31st: the 30th of a 30-day month).
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return { name: v.name, at: startOfDay(d.getTime()) };
  });
}

export const isWellVisit = (e: Entry): e is EventEntry => isEvent(e) && e.kind === 'growth' && e.wellVisit === true;

/** Every visit with the logged visit that took care of it, if any. */
export function wellVisits(log: readonly Entry[], birth: number): WellVisit[] {
  const visits = log.filter(isWellVisit);
  const days = visitDays(birth);
  return days.map((v, i) => {
    const from = i === 0 ? startOfDay(birth) : addDays(v.at, -EARLY_DAYS);
    const until = i + 1 < days.length ? addDays(days[i + 1].at, -EARLY_DAYS) : Infinity;
    return {
      ...v,
      done: visits.find((e) => e.at >= from && e.at < until) ?? null,
    };
  });
}

/** The visit to show on Today now: from a week before its age until it's logged, the next one's window opens, or four weeks pass. */
export function dueWellVisit(log: readonly Entry[], birth: number | null, now: number): WellVisit | null {
  if (birth === null) return null;
  const all = wellVisits(log, birth);
  return (
    all.find((v, i) => {
      const next = all[i + 1];
      const shownUntil = Math.min(next ? addDays(next.at, -EARLY_DAYS) : Infinity, addDays(v.at, LATE_DAYS + 1));
      return !v.done && now >= addDays(v.at, -LEAD_DAYS) && now < shownUntil;
    }) ?? null
  );
}

/** The visit for the doctor report: the one Today shows (late ones too), else the next not yet logged whose day hasn't passed. */
export function nextWellVisit(log: readonly Entry[], birth: number | null, now: number): WellVisit | null {
  if (birth === null) return null;
  return (
    dueWellVisit(log, birth, now) ?? wellVisits(log, birth).find((v) => !v.done && v.at >= startOfDay(now)) ?? null
  );
}
