// How a range's figures spread, not only their averages: the gaps between feeds and the length of each sleep (for
// the histograms and the "at least" and "within" curves), week by week spreads, each day hour by hour, how often
// asleep at each hour week by week, and the range against the one before. Pure, from the newest-first log.
//
// Honest by construction: what's still running isn't a length yet; a week, night or day only counts once it has
// begun; an hour still to come today isn't counted; the range before is only compared when it was all logged.
import { eventIsRunning, isEvent, isFeed } from '../../data/model';
import { addDays, startOfDay } from '../../data/queries';
import type { Entry } from '../../data/schema';
import { isNight, isNightSleep, sleepTotals } from '../../data/sleep';
import { rhythm } from './rhythm';
import * as S from './stats';
import type { Interval } from './stats';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** The value at quantile `q` (0–1) of numbers sorted ascending, between the two nearest. */
export function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return NaN;
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}

export const sortedUp = (xs: readonly number[]) => [...xs].sort((a, b) => a - b);

/** The share (0–1) of sorted values at or under `x`. */
export function shareAtMost(sorted: readonly number[], x: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (sorted[m] <= x) lo = m + 1;
    else hi = m;
  }
  return sorted.length ? lo / sorted.length : 0;
}

/** Spread of some values: the usual one (median) and the middle half. */
export type Spread = { n: number; q1: number; median: number; q3: number; min: number; max: number };
export function spreadOf(xs: readonly number[]): Spread | null {
  if (xs.length === 0) return null;
  const s = sortedUp(xs);
  return {
    n: s.length,
    q1: quantile(s, 0.25),
    median: quantile(s, 0.5),
    q3: quantile(s, 0.75),
    min: s[0],
    max: s[s.length - 1],
  };
}

// MARK: Feeds

/** A gap between two feeds' starts, in real time, and whether it began in the night. */
export type Gap = { at: number; sec: number; night: boolean };

/**
 * The gaps between feeds (nursing and bottles) that end in the range, as History's Between feeds counts them: from
 * one start to the next, in real time.
 */
export function feedGaps(log: readonly Entry[], i: Interval, now: number): Gap[] {
  const d = S.insightData(log, { start: i.start - DAY, end: i.end }, now);
  const starts = [
    ...d.feeds.map((f) => ({ real: f.start - (f.shift ?? 0), at: f.start })),
    ...d.volumes.filter((v) => v.kind === 'bottle').map((v) => ({ real: v.at - (v.shift ?? 0), at: v.at })),
  ].sort((a, b) => a.real - b.real);
  const out: Gap[] = [];
  for (let k = 1; k < starts.length; k++) {
    if (!S.contains(i, starts[k].at)) continue;
    out.push({ at: starts[k].at, sec: (starts[k].real - starts[k - 1].real) / 1000, night: isNight(starts[k - 1].at) });
  }
  return out;
}

// MARK: Sleep

type Span = { start: number; end: number };

/** Every sleep overlapping `from`–`to`, a running one up to now. */
function sleepSpans(log: readonly Entry[], from: number, to: number, now: number): (Span & { done: boolean })[] {
  const out: (Span & { done: boolean })[] = [];
  for (const e of log) {
    if (!isEvent(e) || e.kind !== 'sleep' || e.at >= to) continue;
    const running = eventIsRunning(e);
    const end = running ? now : e.at + (e.durationSeconds ?? 0) * 1000;
    if (end <= from) continue;
    out.push({ start: e.at, end, done: !running });
  }
  return out;
}

/** Each finished sleep that began in the range: how long, and whether it was night sleep. */
export function sleepLengths(log: readonly Entry[], i: Interval): { sec: number; night: boolean }[] {
  const out: { sec: number; night: boolean }[] = [];
  for (const e of log) {
    if (!isEvent(e) || e.kind !== 'sleep' || !S.contains(i, e.at) || eventIsRunning(e)) continue;
    const sec = e.durationSeconds ?? 0;
    if (sec > 0) out.push({ sec, night: isNightSleep(e) });
  }
  return out;
}

/** Each night's longest sleep in the range, seconds: nights that are over and had sleep logged. */
export const longestByNight = (log: readonly Entry[], i: Interval, now: number) =>
  rhythm(log, i, now)
    .nights.map((n) => n.longestSec)
    .filter((s): s is number => s !== null);

// MARK: Week by week

/** The range in weeks from its first day; the last may be short. Only weeks that have begun. */
export function weeksOf(i: Interval, now: number): Interval[] {
  const out: Interval[] = [];
  for (let d = i.start; d < i.end && d <= now; d = addDays(d, 7))
    out.push({ start: d, end: Math.min(addDays(d, 7), i.end) });
  return out;
}

/** Gaps between feeds and each night's longest sleep, a week at a time, in hours. */
export function weekly(log: readonly Entry[], i: Interval, now: number) {
  const gaps = feedGaps(log, i, now);
  const nights = rhythm(log, i, now).nights;
  // Only whole weeks that are over: a week still going, or a short one at the range's end, isn't a week to compare.
  return weeksOf(i, now)
    .filter((w) => w.end - w.start >= 7 * DAY - HOUR && w.end <= now)
    .map((w) => ({
      start: w.start,
      end: w.end,
      gaps: spreadOf(gaps.filter((g) => S.contains(w, g.at)).map((g) => g.sec / 3600)),
      longest: spreadOf(
        nights.filter((n) => S.contains(w, n.day) && n.longestSec !== null).map((n) => (n.longestSec as number) / 3600),
      ),
    }));
}

// MARK: Day by day

/** Where a row's day starts: noon, so a night sits whole in the middle of its row. */
export const ROW_FROM_HOUR = 12;

export type DayRow = {
  /** The day whose noon the row starts at (its evening's night is the row's middle). */
  day: number;
  /** Asleep, as hours from the row's noon (0–24). */
  sleeps: [number, number][];
  /** Feeds started, hours from the row's noon, and which: the side it began on, or a bottle. */
  feeds: { h: number; kind: 'left' | 'right' | 'bottle' }[];
  /** Up to where the row is in the range and not still to come, hours from its noon. */
  shownFrom: number;
  shownTo: number;
};

/** Each day of the range as a row from noon to noon (the morning of its first day is the row before's end). */
export function dayRows(log: readonly Entry[], i: Interval, now: number): DayRow[] {
  const until = Math.min(i.end, now);
  const first = addDays(i.start, -1);
  const sleeps = sleepSpans(log, first, until, now);
  const feeds: { at: number; kind: DayRow['feeds'][number]['kind'] }[] = [];
  for (const e of log) {
    if (e.at < i.start - DAY || e.at >= until) continue;
    if (isEvent(e) && e.kind === 'bottle') feeds.push({ at: e.at, kind: 'bottle' });
    else if (isFeed(e) && e.segments.length > 0) feeds.push({ at: e.segments[0].start, kind: e.segments[0].side });
  }
  const rows: DayRow[] = [];
  for (let d = first; d < until; d = addDays(d, 1)) {
    const from = d + ROW_FROM_HOUR * HOUR;
    const to = addDays(d, 1) + ROW_FROM_HOUR * HOUR;
    const lo = Math.max(from, i.start);
    const hi = Math.min(to, until);
    if (hi <= lo) continue;
    // Hours from the row's noon on a clock (a day with a clock change is still drawn as 24 hours).
    const h = (t: number) => ((t - from) / (to - from)) * 24;
    rows.push({
      day: d,
      sleeps: sleeps
        .map((s): [number, number] => [h(Math.max(s.start, lo)), h(Math.min(s.end, hi))])
        .filter(([a, b]) => b > a),
      feeds: feeds.filter((f) => f.at >= lo && f.at < hi).map((f) => ({ h: h(f.at), kind: f.kind })),
      shownFrom: h(lo),
      shownTo: h(hi),
    });
  }
  return rows;
}

/**
 * How often asleep at each hour, a week at a time: per week, per hour from noon, the share (0–1) of that week's
 * days with sleep logged that were asleep then (by minutes), or null where no day counts yet.
 */
export function asleepByHour(
  log: readonly Entry[],
  i: Interval,
  now: number,
): { start: number; hours: (number | null)[] }[] {
  const until = Math.min(i.end, now);
  const sleeps = sleepSpans(log, i.start, until, now);
  // Minutes asleep per day and clock hour, and which days have any sleep logged.
  const days: number[] = [];
  for (let d = i.start; d < until; d = addDays(d, 1)) days.push(d);
  const index = new Map(days.map((d, k) => [d, k]));
  const asleep = days.map(() => new Float64Array(24));
  const slept = new Uint8Array(days.length);
  for (const s of sleeps) {
    for (let t = Math.max(s.start, i.start); t < Math.min(s.end, until);) {
      const day = startOfDay(t);
      const hour = Math.min(23, Math.floor((t - day) / HOUR));
      const next = Math.min(s.end, until, day + (hour + 1) * HOUR, addDays(day, 1));
      const k = index.get(day);
      if (k !== undefined) {
        slept[k] = 1;
        asleep[k][hour] += (next - t) / HOUR;
      }
      t = next;
    }
  }
  return weeksOf(i, now).map((w) => {
    const hours: (number | null)[] = [];
    for (let col = 0; col < 24; col++) {
      const hour = (ROW_FROM_HOUR + col) % 24;
      let sum = 0;
      let of = 0;
      days.forEach((d, k) => {
        if (d < w.start || d >= w.end || !slept[k] || d + (hour + 1) * HOUR > now) return;
        of++;
        sum += Math.min(1, asleep[k][hour]);
      });
      hours.push(of ? sum / of : null);
    }
    return { start: w.start, hours };
  });
}

// MARK: Against the range before

/** The range just before, the same number of days, when it was all logged (it starts after the day logging began). */
export function rangeBefore(i: Interval, first: number | null): Interval | null {
  const before = S.shiftRange(i, -1);
  return first === null || before.start <= startOfDay(first) ? null : before;
}

export type Versus = {
  /** The range before, the same number of days. */
  before: Interval;
  feeds: [number, number] | null;
  betweenSec: [number, number] | null;
  longestSec: [number, number] | null;
  asleepSec: [number, number] | null;
};

const median = (xs: number[]) => (xs.length ? quantile(sortedUp(xs), 0.5) : null);
const pair = (a: number | null, b: number | null): [number, number] | null =>
  a === null || b === null ? null : [a, b];

/**
 * This range's figures, a day on average, beside the range just before it: only when that range was all logged (it
 * starts after the day logging began), so a stretch not logged never reads as a baby who fed or slept less.
 */
export function versus(log: readonly Entry[], i: Interval, now: number, first: number | null): Versus | null {
  const before = rangeBefore(i, first);
  if (!before) return null;
  const figures = (r: Interval) => {
    const data = S.insightData(log, { start: r.start - DAY, end: r.end }, now);
    const s = S.summary(r, data);
    const days = S.elapsedDays(r, now);
    const sleep = sleepTotals(log, r.start, Math.min(r.end, now), now);
    return {
      feeds: s.feeds > 0 ? s.feeds / days : null,
      between: s.avgIntervalSec,
      longest: median(longestByNight(log, r, now)),
      asleep: sleep.totalSec > 0 ? sleep.totalSec / days : null,
    };
  };
  const a = figures(i);
  const b = figures(before);
  return {
    before,
    feeds: pair(a.feeds, b.feeds),
    betweenSec: pair(a.between, b.between),
    longestSec: pair(a.longest, b.longest),
    asleepSec: pair(a.asleep, b.asleep),
  };
}

// MARK: All of it

/** Everything the range's spread charts need, in hours, worked out once per range (`cache.ts`). */
export function spreadFigures(log: readonly Entry[], i: Interval, now: number, first: number | null) {
  const before = rangeBefore(i, first);
  const hours = (gaps: Gap[], night: boolean) => gaps.filter((g) => g.night === night).map((g) => g.sec / 3600);
  const gaps = feedGaps(log, i, now);
  const long = S.rangeDays(i) >= 28;
  return {
    before,
    dayGaps: hours(gaps, false),
    nightGaps: hours(gaps, true),
    beforeDayGaps: before ? hours(feedGaps(log, before, now), false) : [],
    sleeps: sleepLengths(log, i),
    longest: longestByNight(log, i, now).map((s) => s / 3600),
    beforeLongest: before ? longestByNight(log, before, now).map((s) => s / 3600) : [],
    weeks: long ? weekly(log, i, now) : [],
    versus: versus(log, i, now, first),
  };
}
