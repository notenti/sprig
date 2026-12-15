// When a medicine on a schedule is due: its times of day (8 AM and 8 PM, say), from the course's first day for the
// number of days it lasts, or for as long as it's in use. Pure and in local time, so both phones and the tests agree.
//
// Each due time has a window that reaches halfway to the times either side of it. A dose given in that window,
// early or late, is that time's dose: a 7:30 AM dose covers 8 AM, and a dose at 1 PM still counts for 8 AM, not 8 PM.
import type { Medicine } from './entries.ts';

const DAY_MINUTES = 24 * 60;
const HOUR = 3600_000;

/** A medicine's times of day, as minutes after midnight, sorted, from its `times` cell. Anything unreadable is left out. */
export function readTimes(cell: string | null | undefined): number[] {
  if (!cell) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(cell);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const times = parsed.filter((m): m is number => Number.isInteger(m) && m >= 0 && m < DAY_MINUTES);
  return [...new Set(times)].sort((a, b) => a - b);
}

/** The `times` cell for these times of day, or null for none (as needed). */
export function timesCell(times: readonly number[]): string | null {
  const sorted = readTimes(JSON.stringify(times));
  return sorted.length ? JSON.stringify(sorted) : null;
}

export type Schedule = {
  /** Minutes after midnight, sorted. */
  times: number[];
  /** The local midnight of the course's first day. */
  startDay: number;
  /** How many days it lasts, or null when it's ongoing. */
  days: number | null;
};

const startOfDay = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const addDays = (day: number, n: number) => {
  const d = new Date(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime();
};
/** The time `minutes` after the midnight that starts `day`, by the clock (so a DST change doesn't move 8 AM). */
const atMinutes = (day: number, minutes: number) => {
  const d = new Date(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes).getTime();
};

/** A medicine's schedule, or null when it's given as needed. A course with no first day starts the day it was set up. */
export function scheduleOf(m: Pick<Medicine, 'times' | 'startDay' | 'days' | 'createdAt'>): Schedule | null {
  const times = readTimes(m.times);
  if (!times.length) return null;
  const days = typeof m.days === 'number' && m.days >= 1 ? Math.round(m.days) : null;
  return { times, startDay: startOfDay(m.startDay ?? m.createdAt), days };
}

/** When the course is over (the midnight after its last day), or null when it's ongoing. */
export const courseEnd = (s: Schedule): number | null => (s.days === null ? null : addDays(s.startDay, s.days));

/** Whether the course has run its days. */
export const courseIsOver = (s: Schedule, now: number) => {
  const end = courseEnd(s);
  return end !== null && now >= end;
};

/** Which day of the course `now` is on, as "day 3 of 10", or null when it's ongoing or not on one. */
export function courseDay(s: Schedule, now: number): { day: number; of: number } | null {
  if (s.days === null) return null;
  const day = Math.round((startOfDay(now) - s.startDay) / (24 * HOUR)) + 1;
  return day >= 1 && day <= s.days ? { day, of: s.days } : null;
}

/** The due times from `from` up to `to`, oldest first, inside the course. */
export function dueTimes(s: Schedule, from: number, to: number): number[] {
  const end = courseEnd(s);
  const out: number[] = [];
  for (
    let day = Math.max(startOfDay(from), s.startDay);
    day < to && (end === null || day < end);
    day = addDays(day, 1)
  ) {
    for (const m of s.times) {
      const at = atMinutes(day, m);
      if (at >= from && at < to) out.push(at);
    }
  }
  return out;
}

/** A due time, the window a dose counts for it in, and the dose that did (the first in the window), if any. */
export type Slot = { due: number; from: number; to: number; given: number | null };

/**
 * The due time whose window holds `now` (`current`), with the ones before and after it. Before the course starts
 * there's no current one and `next` is the first; once it's over, `previous` is the last. `doses` are when it was given.
 */
export function slotsAround(
  s: Schedule,
  doses: readonly number[],
  now: number,
): { previous: Slot | null; current: Slot | null; next: Slot | null } {
  // Three days either side is enough: one dose a day puts the next due time a day away.
  const due = dueTimes(s, now - 3 * 24 * HOUR, now + 3 * 24 * HOUR);
  const slots: Slot[] = due.map((at, i) => {
    // Halfway to the due times either side; the first and last reach as far as their other side does.
    const before = i > 0 ? (at - due[i - 1]) / 2 : i + 1 < due.length ? (due[i + 1] - at) / 2 : 12 * HOUR;
    const after = i + 1 < due.length ? (due[i + 1] - at) / 2 : before;
    const from = at - before;
    const to = at + after;
    const inWindow = doses.filter((t) => t >= from && t < to);
    return { due: at, from, to, given: inWindow.length ? Math.min(...inWindow) : null };
  });
  const i = slots.findIndex((x) => x.from <= now && now < x.to);
  if (i >= 0) return { previous: slots[i - 1] ?? null, current: slots[i], next: slots[i + 1] ?? null };
  if (slots.length && now < slots[0].from) return { previous: null, current: null, next: slots[0] };
  return { previous: slots.at(-1) ?? null, current: null, next: null };
}
