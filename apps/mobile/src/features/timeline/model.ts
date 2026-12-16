// One day, midnight to midnight: its entries clamped to the day, for the Log's day list. And the hour scale the
// rhythm screen is drawn on. Pure data, no views.
import { endOf, eventIsRunning, feedIsActive, isDiaper, isEvent, isFeed } from '../../data/model';
import { uses24Hour } from '../../data/format';
import { addDays } from '../../data/queries';
import type { Entry } from '../../data/schema';
import { instantOf, original } from '../../data/zone';

/** What happened first: a stretch from the day before opens the day, then the instants. */
const order = (i: Item) => (i.start > i.entry.at ? -Infinity : instantOf(i.entry));

/** The hour scale shared by the day timeline and the rhythm. */
export const CLOCK = {
  /** Points per hour at the default text size. */
  hourHeight: 72,
  /** Night hours, shaded: midnight to 6 am and 7 pm to midnight. */
  night: [
    [0, 6],
    [19, 24],
  ] as const,
  /** Row heights, at the default text size: a 44 pt badge (36 nested) and a little air. */
  shortRow: 52,
  tallRow: 60,
  subRow: 44,
  /** The hour labels' column, then the rail, then the rows. */
  gutter: 44,
  barWidth: 8,
};

export const railX = (gutter: number) => gutter + 12;
export const textX = (gutter: number) => railX(gutter) + 18;

/** "12 am", "3", "noon" (or "00", "03", "12"). */
export function hourLabel(h: number) {
  if (uses24Hour()) return String(h % 24).padStart(2, '0');
  if (h === 0 || h === 24) return '12 am';
  if (h === 12) return 'noon';
  return String(h % 12);
}

export type Item = {
  entry: Entry;
  /** When it started and ended, clamped to the day. Equal for instant entries. */
  start: number;
  end: number;
  running: boolean;
  hasDuration: boolean;
};

export type DayModel = {
  dayStart: number;
  dayEnd: number;
  now: number;
  items: Item[];
  isToday: boolean;
  feeds: number;
  pee: number;
  poop: number;
  nursingSeconds: number;
};

/** How far before midnight to look for a feed, session or night's sleep that ran into the day. */
const LOOK_BACK = 16 * 3600_000;

/** Every entry that shows on the day starting at `dayStart`, from the newest-first log. */
export function dayModel(log: readonly Entry[], dayStart: number, now: number): DayModel {
  const dayEnd = addDays(dayStart, 1);
  const contains = (t: number) => t >= dayStart && t < dayEnd;
  const clampEnd = Math.min(now, dayEnd);
  const items: Item[] = [];
  let feeds = 0;
  let pee = 0;
  let poop = 0;
  let nursing = 0;

  for (const e of log) {
    if (e.at >= dayEnd) continue;
    if (e.at < dayStart - LOOK_BACK) break;
    if (isDiaper(e)) {
      if (!contains(e.at)) continue;
      items.push({ entry: e, start: e.at, end: e.at, running: false, hasDuration: false });
      if (e.pee) pee++;
      if (e.poop) poop++;
      continue;
    }
    const running = isFeed(e) ? feedIsActive(e) : isEvent(e) && eventIsRunning(e);
    const end = Math.min(running ? clampEnd : (endOf(e) ?? e.at), dayEnd);
    if (!contains(e.at) && end <= dayStart) continue;
    const start = Math.max(e.at, dayStart);
    const clamped = Math.max(end, start);
    items.push({
      entry: e,
      start,
      end: clamped,
      running,
      hasDuration: clamped > start || running,
    });
    if (isFeed(e)) {
      if (contains(e.at)) feeds++;
      for (const s of e.segments) {
        const a = Math.max(s.start, dayStart);
        const b = Math.min(s.end ?? clampEnd, dayEnd);
        if (b > a) nursing += (b - a) / 1000;
      }
    } else if (e.kind === 'bottle' && !running && contains(e.at)) feeds++;
  }

  // In the order they happened: on a day the clocks went back, a later entry can read an earlier time.
  items.sort((a, b) => a.start - b.start || instantOf(a.entry) - instantOf(b.entry));
  if (items.some((i) => i.entry !== original(i.entry))) items.sort((a, b) => order(a) - order(b));
  return {
    dayStart,
    dayEnd,
    now,
    items,
    isToday: contains(now),
    feeds,
    pee,
    poop,
    nursingSeconds: nursing,
  };
}
