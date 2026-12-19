// Sprig's calendar, worked out as plain data before anything is drawn: a month is a list of 42 days (six whole weeks,
// with the neighbouring months' days at either end, so a week row is always complete and the grid never changes
// height). `DayGrid` then draws the list in one pass and takes every touch itself, so a day is a description, not a
// button of its own. All days are the start of a day on the phone's clock.
import { getCalendars } from 'expo-localization';
import { addDays, startOfDay } from '../../data/queries';

export const WEEKS = 6;

/** The phone's first day of the week, 0 = Sunday. */
export function firstWeekday() {
  const first = getCalendars()[0]?.firstWeekday; // 1 = Sunday
  return first ? (first - 1) % 7 : 0;
}

/** The first of the month a day is in. */
export const monthOf = (day: number) => {
  const d = new Date(day);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
};

/** The first of the month `n` months from `month`. */
export const addMonths = (month: number, n: number) => {
  const d = new Date(month);
  return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime();
};

/** The day a week starts on, for the week holding `day`. */
export const weekOf = (day: number, first = firstWeekday()) => {
  const d = startOfDay(day);
  return addDays(d, -((new Date(d).getDay() - first + 7) % 7));
};

/** A month's six weeks, a day for each cell, starting on the week that holds its first. */
export function monthDays(month: number, first = firstWeekday()): number[] {
  const start = weekOf(month, first);
  return Array.from({ length: WEEKS * 7 }, (_, k) => addDays(start, k));
}

/** Which of a month's six rows holds `day` (0 when it isn't in them). */
export function rowOf(month: number, day: number, first = firstWeekday()) {
  const k = monthDays(month, first).indexOf(startOfDay(day));
  return k < 0 ? 0 : Math.floor(k / 7);
}

/** The narrow weekday names, from the phone's first day. */
export const weekdayNames = (first = firstWeekday()) =>
  Array.from({ length: 7 }, (_, k) =>
    new Date(2023, 0, 1 + ((k + first) % 7)).toLocaleDateString([], { weekday: 'narrow' }),
  );

/** A range being picked: nothing, its first day, or both ends (the same day twice for one day). */
export type Picked = readonly [] | readonly [number] | readonly [number, number];

/** A tap while picking a range: the first tap starts it, the second closes it (either way round), a third starts over. */
export function tapRange(picked: Picked, day: number): Picked {
  if (picked.length !== 1) return [day];
  const [a] = picked;
  return day < a ? [day, a] : [a, day];
}

/** A range dragged out from where the finger was held to where it is now, either way round. */
export const dragRange = (held: number, at: number): Picked => (at < held ? [at, held] : [held, at]);
