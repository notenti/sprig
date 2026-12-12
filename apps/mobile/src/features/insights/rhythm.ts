// A week's or month's rhythm, for the Log: every day laid over one (how often asleep at each time of day, when
// feeds start, by side) and the nights one by one (bedtime, longest sleep, feeds). Pure, from the newest-first log.
//
// Honest by construction: a day counts only once it has started and has something logged; sleep shares count only
// days with sleep logged (a day without sleep logged isn't a day without sleep); a time of day still to come today
// isn't counted for today; a night that isn't over yet has no longest sleep or feed count.
import { eventIsRunning, isEvent, isFeed } from '../../data/model';
import { addDays } from '../../data/queries';
import type { Entry } from '../../data/schema';
import { NIGHT_FROM, NIGHT_UNTIL } from '../../data/sleep';
import type { Interval } from './stats';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** A day in quarter hours. */
export const SLOTS = 96;
const SLOT = DAY / SLOTS;

export type HourFeeds = { left: number; right: number; bottle: number };

export type Night = {
  /** The day whose evening it is. */
  day: number;
  /** When night sleep started, minutes since that day's midnight (past 24 h when after midnight); null if none. */
  bedtime: number | null;
  /** The longest single sleep that night, seconds; null when none was logged or the night isn't over. */
  longestSec: number | null;
  /** Feeds and bottles started 7 pm to 6 am; null when nothing was logged that night or it isn't over. */
  feeds: number | null;
};

export type Rhythm = {
  /** Days counted: started, with something logged. */
  days: number;
  /** Days counted for sleep: those with sleep logged. */
  sleepDays: number;
  /** Per quarter hour, the share (0–1) of sleep days asleep then, or null where none counts. */
  asleep: (number | null)[];
  /** Per hour, feeds started then, a day on average, split by side (a two-sided feed by time on each). */
  feeds: HourFeeds[];
  /** Median bedtime (past 24 h when after midnight) and wake-up over the nights, minutes since midnight; null with
   * fewer than 3. */
  bedtime: number | null;
  wakeUp: number | null;
  nights: Night[];
};

type Span = { start: number; end: number };

const median = (xs: number[]) => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function rhythm(log: readonly Entry[], i: Interval, now: number): Rhythm {
  // Everything from the evening before the period to the morning after it (a night runs past midnight).
  const from = i.start - DAY;
  const to = i.end + DAY;
  const sleeps: Span[] = [];
  const feeds: { at: number; left: number; right: number; bottle: number }[] = [];
  for (const e of log) {
    if (e.at >= to) continue;
    if (e.at < from) break;
    if (isEvent(e) && e.kind === 'sleep') {
      sleeps.push({ start: e.at, end: eventIsRunning(e) ? now : e.at + (e.durationSeconds ?? 0) * 1000 });
    } else if (isEvent(e) && e.kind === 'bottle') {
      feeds.push({ at: e.at, left: 0, right: 0, bottle: 1 });
    } else if (isFeed(e) && e.segments.length > 0) {
      const ms = { left: 0, right: 0 };
      for (const s of e.segments) ms[s.side] += Math.max(0, (s.end ?? now) - s.start);
      const total = ms.left + ms.right;
      const left = total > 0 ? ms.left / total : e.segments[0].side === 'left' ? 1 : 0;
      feeds.push({ at: e.segments[0].start, left, right: 1 - left, bottle: 0 });
    }
  }

  const days: number[] = [];
  for (let d = i.start; d < i.end && d <= now; d = addDays(d, 1)) days.push(d);
  const within = (t: number, d: number) => t >= d && t < addDays(d, 1);
  const logged = days.filter((d) => feeds.some((f) => within(f.at, d)) || sleeps.some((s) => s.start < addDays(d, 1) && s.end > d));
  const slept = logged.filter((d) => sleeps.some((s) => s.start < addDays(d, 1) && s.end > d));

  // Asleep, how often: a quarter hour counts on a day once it's begun.
  const asleep: (number | null)[] = [];
  for (let k = 0; k < SLOTS; k++) {
    let n = 0;
    let of = 0;
    for (const d of slept) {
      const mid = d + k * SLOT + SLOT / 2;
      if (mid > now) continue;
      of++;
      if (sleeps.some((s) => s.start <= mid && s.end > mid)) n++;
    }
    asleep.push(of ? n / of : null);
  }

  // Feeds by hour, a day on average over the days whose hour has begun.
  const byHour: HourFeeds[] = [];
  for (let h = 0; h < 24; h++) {
    const sum = { left: 0, right: 0, bottle: 0 };
    let of = 0;
    for (const d of logged) {
      const a = d + h * HOUR;
      if (a > now) continue;
      of++;
      for (const f of feeds) {
        if (f.at >= a && f.at < a + HOUR) {
          sum.left += f.left;
          sum.right += f.right;
          sum.bottle += f.bottle;
        }
      }
    }
    byHour.push(of ? { left: sum.left / of, right: sum.right / of, bottle: sum.bottle / of } : { left: 0, right: 0, bottle: 0 });
  }

  // The nights: each day's evening, 7 pm to 6 am the next morning.
  const nights: Night[] = [];
  const beds: number[] = [];
  const wakes: number[] = [];
  for (let d = i.start; d < i.end; d = addDays(d, 1)) {
    const a = d + NIGHT_FROM * HOUR;
    const b = addDays(d, 1) + NIGHT_UNTIL * HOUR;
    if (a > now) {
      nights.push({ day: d, bedtime: null, longestSec: null, feeds: null });
      continue;
    }
    const night = sleeps.filter((s) => s.start >= a && s.start < b);
    const over = now >= b;
    const bed = night.length ? Math.min(...night.map((s) => s.start)) : null;
    const nightFeeds = feeds.filter((f) => f.at >= a && f.at < b).length;
    const bedtime = bed === null ? null : (bed - d) / MIN;
    nights.push({
      day: d,
      bedtime,
      longestSec: over && night.length ? Math.max(...night.map((s) => s.end - s.start)) / 1000 : null,
      feeds: over && (night.length || nightFeeds) ? nightFeeds : null,
    });
    if (bedtime !== null) beds.push(bedtime);
    if (over && night.length) {
      const woke = Math.max(...night.map((s) => s.end));
      const h = new Date(woke).getHours();
      if (h >= 4 && h < 11) wakes.push((woke - addDays(d, 1)) / MIN);
    }
  }

  return {
    days: logged.length,
    sleepDays: slept.length,
    asleep,
    feeds: byHour,
    bedtime: beds.length >= 3 ? median(beds) : null,
    wakeUp: wakes.length >= 3 ? median(wakes) : null,
    nights,
  };
}
