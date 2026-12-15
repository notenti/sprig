// Adding to a past day from History: where a carried chip would land among the rows, and the night's sleep a
// parent forgot to log. Pure data, no views.
import { endOf, type DiaperKind } from '../../data/model';
import { addDays } from '../../data/queries';
import type { BottleContents, Entry, Side } from '../../data/schema';

const MIN = 60_000;
const HOUR = 60 * MIN;
/** Times carried into the list land on the 5 minutes. */
const STEP = 5 * MIN;
/** The shortest sleep there is: a cat nap is still a sleep. */
export const SHORTEST_SLEEP = 5 * MIN;

/**
 * Something being added to a past day, before it's saved: a card in the list at its start, unfolded to what it needs.
 * A sleep has both ends; a feed which side came first and each side's minutes; a bottle what was in it and how much;
 * a diaper what was in it.
 */
export type Draft =
  | { kind: 'sleep'; start: number; end: number }
  | { kind: 'feed'; start: number; first: Side; left: number; right: number }
  | { kind: 'bottle'; start: number; ml: number; contents: BottleContents }
  | { kind: 'diaper'; start: number; type: DiaperKind };
export type AddKind = Draft['kind'];

/** How long a draft lasts from its start: a sleep to its end, a feed its sides one after the other, else a moment. */
export const draftLength = (d: Draft) =>
  d.kind === 'sleep' ? d.end - d.start : d.kind === 'feed' ? (d.left + d.right) * MIN : 0;

/** A draft moved whole to start at `at`, ending by `now`. */
export function startAt(d: Draft, at: number, now: number): Draft {
  const len = draftLength(d);
  const start = Math.min(at, now - len);
  return d.kind === 'sleep' ? { ...d, start, end: start + len } : { ...d, start };
}

const snap = (t: number) => Math.round(t / STEP) * STEP;

/** A row as it stood when the carry began: its time and its middle, in the list's own points. */
export type Spot = { at: number; mid: number };

/**
 * Where a point `y` falls among `spots` (in time order): the slot it opens (0 is before the first row) and the time it
 * would get there. The slot is sticky: with `was` (the slot open now, `gap` points tall, pushing the rows after it
 * down), it only moves once the finger passes the middle of a row as it's drawn, so the gap never flickers between
 * two places. The time runs across the gap from the row above to the row below; past the first or last row it goes
 * an hour back or an hour and a half on.
 */
export function place(
  spots: readonly Spot[],
  y: number,
  o: { was?: number | null; gap: number; lo: number; hi: number },
) {
  const n = spots.length;
  if (n === 0) return { slot: 0, at: snap((o.lo + o.hi) / 2) };
  let slot = o.was ?? spots.filter((s) => s.mid < y).length;
  slot = Math.max(0, Math.min(n, slot));
  while (slot > 0 && y < spots[slot - 1].mid) slot--;
  while (slot < n && y > spots[slot].mid + o.gap) slot++;
  const prev = slot > 0 ? spots[slot - 1] : { at: spots[0].at - HOUR, mid: spots[0].mid - 60 };
  const next =
    slot < n
      ? { at: spots[slot].at, mid: spots[slot].mid + o.gap }
      : { at: spots[n - 1].at + 1.5 * HOUR, mid: spots[n - 1].mid + o.gap + 60 };
  const span = next.mid - prev.mid;
  const f = span > 0 ? Math.min(1, Math.max(0, (y - prev.mid) / span)) : 0;
  const at = snap(prev.at + f * (next.at - prev.at));
  return { slot, at: Math.min(o.hi, Math.max(o.lo, at)) };
}

/** A night's sleep: it started in the evening (5 pm to 2 am) and lasted at least four hours. */
function isNight(e: Entry) {
  if (e.kind !== 'sleep') return false;
  const end = endOf(e);
  if (end === null || end - e.at < 4 * HOUR) return false;
  const h = new Date(e.at).getHours();
  return h >= 17 || h < 2;
}

/** Minutes after noon, so an evening and the small hours after midnight sort as one night. */
const afterNoon = (t: number) => {
  const d = new Date(t);
  return (((d.getHours() - 12 + 24) % 24) * 60 + d.getMinutes()) % 1440;
};
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/**
 * The night before `day` (its midnight) as this baby usually sleeps it: the middle start and end of the nights
 * logged in the two weeks before it, on the 5 minutes. Only from three or more of them: fewer is a guess, not a habit.
 */
export function usualNight(log: readonly Entry[], day: number): { start: number; end: number } | null {
  const from = addDays(day, -15);
  const nights = log.filter((e) => e.at >= from && e.at < addDays(day, -1) + 12 * HOUR && isNight(e));
  if (nights.length < 3) return null;
  const starts = nights.map((e) => afterNoon(e.at));
  const ends = nights.map((e) => afterNoon(endOf(e)!));
  const noon = addDays(day, -1) + 12 * HOUR;
  const start = snap(noon + median(starts) * MIN);
  let end = snap(noon + median(ends) * MIN);
  if (end <= start) end += 24 * HOUR;
  return { start, end };
}

/**
 * Whether the night before `day` looks forgotten: it's over, something else was logged in it (so someone was up and
 * logging), and no sleep covers any of 9 pm to 5 am.
 */
export function nightMissed(log: readonly Entry[], day: number, now: number) {
  const from = day - 3 * HOUR;
  const to = day + 5 * HOUR;
  if (now < day + 9 * HOUR) return false;
  let logged = false;
  for (const e of log) {
    if (e.at >= to) continue;
    if (e.at < from - 16 * HOUR) break; // The log is newest first.
    if (e.kind === 'sleep') {
      const end = endOf(e) ?? now;
      if (end > from && e.at < to) return false;
    } else if (e.at >= from && e.at < to) logged = true;
  }
  return logged;
}
