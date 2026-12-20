// A week's or month's rhythm, for the Log: every day laid over one (how often asleep at each time of day, when
// feeds start, by side) and the nights one by one (bedtime, longest sleep, feeds). Pure, from the newest-first log.
//
// Honest by construction: a day counts only once it has started and has something logged; sleep shares count only
// days with sleep logged (a day without sleep logged isn't a day without sleep); a time of day still to come today
// isn't counted for today; a night that isn't over yet has no longest sleep or feed count.
import { eventIsRunning, isEvent, isFeed } from '../../data/model';
import { addDays, startOfDay } from '../../data/queries';
import type { Entry } from '../../data/schema';
import { nightHours } from '../../data/night';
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

type Span = { start: number; end: number; nap?: boolean };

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
      sleeps.push({
        start: e.at,
        end: eventIsRunning(e) ? now : e.at + (e.durationSeconds ?? 0) * 1000,
        nap: e.sleepType === 'nap',
      });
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
  const index = new Map(days.map((d, k) => [d, k]));
  const dayOf = (t: number) => index.get(startOfDay(t));

  // Which days have anything logged, which have sleep, and each day's quarter hours asleep: one pass over the
  // entries (a range can be months long), then one over the days.
  const logged = new Uint8Array(days.length);
  const slept = new Uint8Array(days.length);
  const asleepAt = days.map(() => new Uint8Array(SLOTS));
  for (const f of feeds) {
    const k = dayOf(f.at);
    if (k !== undefined) logged[k] = 1;
  }
  for (const sl of sleeps) {
    for (let t = Math.max(sl.start, i.start); t < Math.min(sl.end, i.end);) {
      const day = startOfDay(t);
      const k = index.get(day);
      const next = Math.min(sl.end, addDays(day, 1));
      if (k !== undefined) {
        logged[k] = slept[k] = 1;
        // A quarter hour is asleep when the sleep covers its middle.
        const from = Math.max(0, Math.ceil((t - day - SLOT / 2) / SLOT));
        const to = Math.min(SLOTS, Math.ceil((next - day - SLOT / 2) / SLOT));
        for (let q = from; q < to; q++) asleepAt[k][q] = 1;
      }
      t = next;
    }
  }

  // Asleep, how often: a quarter hour counts on a day with sleep logged once it's begun.
  const asleep: (number | null)[] = [];
  for (let q = 0; q < SLOTS; q++) {
    let n = 0;
    let of = 0;
    days.forEach((d, k) => {
      if (!slept[k] || d + q * SLOT + SLOT / 2 > now) return;
      of++;
      n += asleepAt[k][q];
    });
    asleep.push(of ? n / of : null);
  }

  // Feeds by hour, a day on average over the days with anything logged whose hour has begun.
  const sums: HourFeeds[] = Array.from({ length: 24 }, () => ({ left: 0, right: 0, bottle: 0 }));
  for (const f of feeds) {
    const k = dayOf(f.at);
    if (k === undefined || !logged[k]) continue;
    const h = new Date(f.at).getHours();
    sums[h].left += f.left;
    sums[h].right += f.right;
    sums[h].bottle += f.bottle;
  }
  const byHour = sums.map((sum, h) => {
    const of = days.filter((d, k) => logged[k] && d + h * HOUR <= now).length;
    return of
      ? { left: sum.left / of, right: sum.right / of, bottle: sum.bottle / of }
      : { left: 0, right: 0, bottle: 0 };
  });

  // The nights: each day's evening to the next morning, by the household's night hours.
  const hours = nightHours();
  const nights: Night[] = [];
  const beds: number[] = [];
  const wakes: number[] = [];
  for (let d = i.start; d < i.end; d = addDays(d, 1)) {
    const a = d + (hours.from / 60) * HOUR;
    const b = (hours.from > hours.until ? addDays(d, 1) : d) + (hours.until / 60) * HOUR;
    if (a > now) {
      nights.push({ day: d, bedtime: null, longestSec: null, feeds: null });
      continue;
    }
    const night = sleeps.filter((s) => s.start >= a && s.start < b);
    const over = now >= b;
    // Bedtime is when the night's sleep began: not a catnap in the evening (one marked a nap, or under an hour, when
    // a longer sleep follows), else the night's medians swing between the catnap and the real bedtime.
    const down = night.filter((s) => !s.nap);
    const settled = down.filter((s) => s.end - s.start >= HOUR);
    const bedSleeps = settled.length ? settled : down;
    const bed = bedSleeps.length ? Math.min(...bedSleeps.map((s) => s.start)) : null;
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
    days: logged.reduce((t, x) => t + x, 0),
    sleepDays: slept.reduce((t, x) => t + x, 0),
    asleep,
    feeds: byHour,
    bedtime: beds.length >= 3 ? median(beds) : null,
    wakeUp: wakes.length >= 3 ? median(wakes) : null,
    nights,
  };
}
