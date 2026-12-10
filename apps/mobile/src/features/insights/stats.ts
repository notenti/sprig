// Pure aggregation behind Insights: periods, summaries, buckets by day and by hour. No UI.
// Port of App/Stats.swift and the data half of App/InsightsView.swift. Times are ms.
import { getCalendars } from 'expo-localization';
import { elapsed, isDiaper, isEvent, isFeed, pumpedML } from '../../data/model';
import { addDays, startOfDay } from '../../data/queries';
import type { BottleContents, Entry, Side } from '../../data/schema';

export type Interval = { start: number; end: number };
export type Period = 'day' | 'week' | 'month';
export const PERIODS: { value: Period; title: string }[] = [
  { value: 'day', title: 'Day' },
  { value: 'week', title: 'Week' },
  { value: 'month', title: 'Month' },
];

const HOUR = 3600_000;
const DAY = 86_400_000;

export const contains = (i: Interval, t: number) => t >= i.start && t < i.end;

/** The phone's first day of the week, 0 = Sunday. */
function firstWeekday() {
  const first = getCalendars()[0]?.firstWeekday; // 1 = Sunday
  return first ? (first - 1) % 7 : 0;
}

export function periodInterval(period: Period, t: number): Interval {
  const d = new Date(t);
  if (period === 'day') {
    const start = startOfDay(t);
    return { start, end: addDays(start, 1) };
  }
  if (period === 'week') {
    const back = (d.getDay() - firstWeekday() + 7) % 7;
    const start = addDays(startOfDay(t), -back);
    return { start, end: addDays(start, 7) };
  }
  const start = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  return { start, end: new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() };
}

export function shiftPeriod(period: Period, t: number, n: number) {
  if (period === 'day') return addDays(t, n);
  if (period === 'week') return addDays(t, 7 * n);
  const d = new Date(t);
  // Clamp the day so Jan 31 + 1 month is the end of February, not March 3.
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), lastDay), d.getHours(), d.getMinutes()).getTime();
}

export function periodTitle(period: Period, i: Interval, now = Date.now()) {
  const start = new Date(i.start);
  if (period === 'day') {
    if (i.start === startOfDay(now)) return 'Today';
    if (i.start === addDays(startOfDay(now), -1)) return 'Yesterday';
    return start.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
  }
  if (period === 'week') {
    const last = new Date(i.end - 1);
    const f = (x: Date) => x.toLocaleDateString([], { month: 'short', day: 'numeric' });
    return `${f(start)} – ${f(last)}`;
  }
  return start.toLocaleDateString([], { month: 'long', year: 'numeric' });
}

export const previousName = (p: Period) => (p === 'day' ? 'yesterday' : p === 'week' ? 'last week' : 'last month');

/** Days covered so far: a period still in progress only counts the time elapsed. */
export const elapsedDays = (i: Interval, now: number) => Math.max(1, (Math.min(i.end, now) - i.start) / DAY);

// MARK: Records

export type SegmentRecord = { side: Side; start: number; end: number };
export type FeedRecord = { start: number; end: number; segments: SegmentRecord[]; totalSeconds: number; firstSide: Side | null };
export type DiaperRecord = { at: number; pee: boolean; poop: boolean };
export type VolumeRecord = { at: number; kind: 'bottle' | 'pump'; contents: BottleContents | null; ml: number };
export type CareRecord = { at: number; kind: 'tummyTime' | 'bath'; seconds: number };

/** The entries near the shown periods, reduced to what the charts need. */
export type InsightData = {
  feeds: FeedRecord[];
  diapers: DiaperRecord[];
  volumes: VolumeRecord[];
  care: CareRecord[];
  now: number;
};

export function insightData(log: readonly Entry[], window: Interval, now: number): InsightData {
  const data: InsightData = { feeds: [], diapers: [], volumes: [], care: [], now };
  for (const e of log) {
    if (isFeed(e)) {
      const end = e.endAt ?? now;
      if (e.at >= window.end || end <= window.start) continue;
      const segments = e.segments.map((s) => ({ side: s.side, start: s.start, end: s.end ?? now }));
      data.feeds.push({
        start: e.at,
        end,
        segments,
        totalSeconds: segments.reduce((t, s) => t + Math.max(0, s.end - s.start) / 1000, 0),
        firstSide: e.segments[0]?.side ?? null,
      });
      continue;
    }
    if (e.at < window.start || e.at >= window.end) continue;
    if (isDiaper(e)) data.diapers.push({ at: e.at, pee: e.pee, poop: e.poop });
    else if (isEvent(e)) {
      if (e.kind === 'bottle' && e.amountML !== null) data.volumes.push({ at: e.at, kind: 'bottle', contents: e.contents, ml: e.amountML });
      else if (e.kind === 'pump') data.volumes.push({ at: e.at, kind: 'pump', contents: null, ml: pumpedML(e) });
      else if (e.kind === 'tummyTime') data.care.push({ at: e.at, kind: 'tummyTime', seconds: elapsed(e, now) });
      else if (e.kind === 'bath') data.care.push({ at: e.at, kind: 'bath', seconds: 0 });
    }
  }
  return data;
}

/** Bottles that were fed (a bottle still being timed has no amount and isn't a feed yet). */
export const bottleTimes = (d: InsightData) => d.volumes.filter((v) => v.kind === 'bottle').map((v) => v.at);

const overlap = (s: { start: number; end: number }, i: Interval) => Math.max(0, Math.min(s.end, i.end) - Math.max(s.start, i.start));

/** Splits a segment into minutes per clock hour. */
export function hourChunks(s: SegmentRecord): { hour: number; minutes: number }[] {
  const out: { hour: number; minutes: number }[] = [];
  let t = s.start;
  while (t < s.end) {
    const d = new Date(t);
    const hour = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()).getTime();
    const next = Math.min(hour + HOUR, s.end);
    out.push({ hour, minutes: (next - t) / 60_000 });
    t = next;
  }
  return out;
}

// MARK: Summary

export type Summary = {
  days: number;
  /** Nursing sessions plus bottles. */
  feeds: number;
  nursing: number;
  bottles: number;
  leftSec: number;
  rightSec: number;
  diapers: number;
  pee: number;
  poop: number;
  avgFeedSec: number | null;
  avgIntervalSec: number | null;
  longestStretchSec: number | null;
  /** Longest run without a poop diaper that ends in the period (the current run counts too). */
  longestPoopGapSec: number | null;
};

export const totalSec = (s: Summary) => s.leftSec + s.rightSec;

export function summary(i: Interval, d: InsightData): Summary {
  const now = d.now;
  const inPeriod = d.feeds.filter((f) => contains(i, f.start)).sort((a, b) => a.start - b.start);
  const bottlesIn = bottleTimes(d).filter((t) => contains(i, t));
  const s: Summary = {
    days: elapsedDays(i, now),
    nursing: inPeriod.length,
    bottles: bottlesIn.length,
    feeds: inPeriod.length + bottlesIn.length,
    leftSec: 0,
    rightSec: 0,
    diapers: 0,
    pee: 0,
    poop: 0,
    avgFeedSec: null,
    avgIntervalSec: null,
    longestStretchSec: null,
    longestPoopGapSec: null,
  };
  for (const f of d.feeds)
    for (const seg of f.segments) {
      const o = overlap(seg, i) / 1000;
      if (seg.side === 'left') s.leftSec += o;
      else s.rightSec += o;
    }
  const ds = d.diapers.filter((x) => contains(i, x.at));
  s.diapers = ds.length;
  s.pee = ds.filter((x) => x.pee).length;
  s.poop = ds.filter((x) => x.poop).length;
  if (inPeriod.length) s.avgFeedSec = inPeriod.reduce((t, f) => t + f.totalSeconds, 0) / inPeriod.length;
  // Every feed as a span; a bottle is an instant.
  const spans = [...inPeriod.map((f) => [f.start, f.end] as const), ...bottlesIn.map((t) => [t, t] as const)].sort((a, b) => a[0] - b[0]);
  if (spans.length > 1) {
    let gaps = 0;
    let longest = 0;
    for (let k = 1; k < spans.length; k++) {
      gaps += spans[k][0] - spans[k - 1][0];
      longest = Math.max(longest, spans[k][0] - spans[k - 1][1]);
    }
    s.avgIntervalSec = gaps / (spans.length - 1) / 1000;
    s.longestStretchSec = longest / 1000;
  }
  // Gaps that end in the period, starting from the last poop before it, plus the one still open.
  const poops = d.diapers.filter((x) => x.poop).map((x) => x.at).sort((a, b) => a - b);
  const gaps: number[] = [];
  for (let k = 1; k < poops.length; k++) if (contains(i, poops[k])) gaps.push(poops[k] - poops[k - 1]);
  const openEnd = Math.min(i.end, now);
  const last = [...poops].reverse().find((t) => t < openEnd);
  if (openEnd > i.start && last !== undefined) gaps.push(openEnd - last);
  if (gaps.length) s.longestPoopGapSec = Math.max(...gaps) / 1000;
  return s;
}

// MARK: Buckets

export type DayBucket = { day: number; leftMin: number; rightMin: number; feeds: number; bottles: number; pee: number; poop: number };

function dayKeys(i: Interval) {
  const keys: number[] = [];
  for (let d = i.start; d < i.end; d = addDays(d, 1)) keys.push(d);
  return keys;
}

export function days(i: Interval, d: InsightData): DayBucket[] {
  const map = new Map(dayKeys(i).map((day) => [day, { day, leftMin: 0, rightMin: 0, feeds: 0, bottles: 0, pee: 0, poop: 0 }]));
  for (const f of d.feeds) {
    if (contains(i, f.start)) map.get(startOfDay(f.start))!.feeds++;
    for (const seg of f.segments)
      for (const { hour, minutes } of hourChunks(seg)) {
        if (!contains(i, hour)) continue;
        const b = map.get(startOfDay(hour))!;
        if (seg.side === 'left') b.leftMin += minutes;
        else b.rightMin += minutes;
      }
  }
  for (const t of bottleTimes(d)) if (contains(i, t)) map.get(startOfDay(t))!.bottles++;
  for (const x of d.diapers)
    if (contains(i, x.at)) {
      const b = map.get(startOfDay(x.at))!;
      if (x.pee) b.pee++;
      if (x.poop) b.poop++;
    }
  return [...map.values()];
}

export type HourBucket = { hour: number; leftMin: number; rightMin: number; feeds: number; pee: number; poop: number };

const hourStart = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()).getTime();
};

/** 24 hourly buckets for one day. */
export function hours(day: Interval, d: InsightData): HourBucket[] {
  const map = new Map<number, HourBucket>();
  for (let h = 0; h < 24; h++) {
    const t = new Date(day.start);
    const hour = new Date(t.getFullYear(), t.getMonth(), t.getDate(), h).getTime();
    map.set(hour, { hour, leftMin: 0, rightMin: 0, feeds: 0, pee: 0, poop: 0 });
  }
  for (const f of d.feeds) {
    if (contains(day, f.start)) {
      const b = map.get(hourStart(f.start));
      if (b) b.feeds++;
    }
    for (const seg of f.segments)
      for (const { hour, minutes } of hourChunks(seg)) {
        const b = map.get(hour);
        if (!b) continue;
        if (seg.side === 'left') b.leftMin += minutes;
        else b.rightMin += minutes;
      }
  }
  for (const x of d.diapers)
    if (contains(day, x.at)) {
      const b = map.get(hourStart(x.at));
      if (!b) continue;
      if (x.pee) b.pee++;
      if (x.poop) b.poop++;
    }
  return [...map.values()];
}

/** Average per hour of the day across a period ("a typical day"). */
export function hourProfile(i: Interval, d: InsightData): HourBucket[] {
  const ref = startOfDay(i.start);
  const b: HourBucket[] = Array.from({ length: 24 }, (_, h) => ({ hour: ref + h * HOUR, leftMin: 0, rightMin: 0, feeds: 0, pee: 0, poop: 0 }));
  const idx = (t: number) => new Date(t).getHours();
  for (const f of d.feeds) {
    if (contains(i, f.start)) b[idx(f.start)].feeds++;
    for (const seg of f.segments)
      for (const { hour, minutes } of hourChunks(seg)) {
        if (!contains(i, hour)) continue;
        if (seg.side === 'left') b[idx(hour)].leftMin += minutes;
        else b[idx(hour)].rightMin += minutes;
      }
  }
  for (const x of d.diapers)
    if (contains(i, x.at)) {
      if (x.pee) b[idx(x.at)].pee++;
      if (x.poop) b[idx(x.at)].poop++;
    }
  const n = Math.max(1, Math.ceil(elapsedDays(i, d.now) - 0.0001));
  return b.map((x) => ({ ...x, leftMin: x.leftMin / n, rightMin: x.rightMin / n, feeds: x.feeds / n, pee: x.pee / n, poop: x.poop / n }));
}

export type HeatMetric = 'nursing' | 'diapers';

/** Day × hour-of-day grid, keyed by "day-hour". */
export function heatmap(i: Interval, d: InsightData, metric: HeatMetric) {
  const cells = new Map<string, { day: number; hour: number; value: number }>();
  const add = (t: number, value: number) => {
    const day = startOfDay(t);
    const hour = new Date(t).getHours();
    const key = `${day}-${hour}`;
    const c = cells.get(key) ?? { day, hour, value: 0 };
    c.value += value;
    cells.set(key, c);
  };
  if (metric === 'nursing') {
    for (const f of d.feeds) for (const seg of f.segments) for (const { hour, minutes } of hourChunks(seg)) if (contains(i, hour)) add(hour, minutes);
  } else for (const x of d.diapers) if (contains(i, x.at)) add(x.at, 1);
  return [...cells.values()];
}

// MARK: Volumes and care

export type VolumeTotals = { bottleML: number; pumpedML: number; bottles: number; pumps: number };
export type VolumeDay = { day: number; breastMilkML: number; formulaML: number; pumpedML: number; bottles: number; pumps: number };

export function volumes(i: Interval, d: InsightData): VolumeTotals {
  const t = { bottleML: 0, pumpedML: 0, bottles: 0, pumps: 0 };
  for (const r of d.volumes)
    if (contains(i, r.at)) {
      if (r.kind === 'bottle') {
        t.bottleML += r.ml;
        t.bottles++;
      } else {
        t.pumpedML += r.ml;
        t.pumps++;
      }
    }
  return t;
}

export function volumeDays(i: Interval, d: InsightData): VolumeDay[] {
  const map = new Map(dayKeys(i).map((day) => [day, { day, breastMilkML: 0, formulaML: 0, pumpedML: 0, bottles: 0, pumps: 0 }]));
  for (const r of d.volumes) {
    if (!contains(i, r.at)) continue;
    const b = map.get(startOfDay(r.at))!;
    if (r.kind === 'pump') {
      b.pumpedML += r.ml;
      b.pumps++;
    } else if (r.contents === 'formula') {
      b.formulaML += r.ml;
      b.bottles++;
    } else {
      b.breastMilkML += r.ml;
      b.bottles++;
    }
  }
  return [...map.values()];
}

export type CareTotals = { tummySec: number; tummySessions: number; longestTummySec: number; baths: number };
export type CareDay = { day: number; tummySec: number; tummySessions: number; baths: number };

export function care(i: Interval, d: InsightData): CareTotals {
  const t = { tummySec: 0, tummySessions: 0, longestTummySec: 0, baths: 0 };
  for (const r of d.care)
    if (contains(i, r.at)) {
      if (r.kind === 'tummyTime') {
        t.tummySec += r.seconds;
        t.tummySessions++;
        t.longestTummySec = Math.max(t.longestTummySec, r.seconds);
      } else t.baths++;
    }
  return t;
}

export function careDays(i: Interval, d: InsightData): CareDay[] {
  const map = new Map(dayKeys(i).map((day) => [day, { day, tummySec: 0, tummySessions: 0, baths: 0 }]));
  for (const r of d.care) {
    if (!contains(i, r.at)) continue;
    const b = map.get(startOfDay(r.at))!;
    if (r.kind === 'tummyTime') {
      b.tummySec += r.seconds;
      b.tummySessions++;
    } else b.baths++;
  }
  return [...map.values()];
}

// MARK: Comparison

export type Totals = { summary: Summary; volumes: VolumeTotals; care: CareTotals };
export const totals = (i: Interval, d: InsightData): Totals => ({ summary: summary(i, d), volumes: volumes(i, d), care: care(i, d) });
