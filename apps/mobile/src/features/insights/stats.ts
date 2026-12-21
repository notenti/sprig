// Pure aggregation behind the Log: days and ranges, summaries, buckets by day. No UI.
// Times are ms.
import { elapsed, isDiaper, isEvent, isFeed, pumpedML } from '../../data/model';
import { addDays, splitFoods, startOfDay } from '../../data/queries';
import type { BottleContents, Entry, Side } from '../../data/schema';
import { isNight } from '../../data/sleep';
import { instantOf } from '../../data/zone';
import { range } from '../../data/format';

export type Interval = { start: number; end: number };
/** The Log shows a day, or a range of days. */
export type Mode = 'day' | 'range';
export const MODES: { value: Mode; title: string }[] = [
  { value: 'day', title: 'Day' },
  { value: 'range', title: 'Range' },
];

/**
 * The range the Log shows, as this phone remembers it: the last 7, 14 or 30 days (ending today), everything since
 * birth (or since the first entry, when that's later or there's no birth date), or two dates picked (the first day and the day after the
 * last, both midnights).
 */
export type RangeChoice = { last: 7 | 14 | 30 } | { since: 'birth' } | { start: number; end: number };
export const LAST_DAYS = [7, 14, 30] as const;

const HOUR = 3600_000;
const DAY = 86_400_000;

export const contains = (i: Interval, t: number) => t >= i.start && t < i.end;

export const dayInterval = (t: number): Interval => {
  const start = startOfDay(t);
  return { start, end: addDays(start, 1) };
};

/** Whole days in a range of midnights. */
export const rangeDays = (i: Interval) => Math.round((i.end - i.start) / DAY);

/** The range a choice stands for today. `first` is the day of the first entry, for Since birth with no birth date. */
export function rangeOf(choice: RangeChoice, now: number, birth: number | null, first: number | null): Interval {
  const end = addDays(startOfDay(now), 1);
  if ('last' in choice) return { start: addDays(end, -choice.last), end };
  // From birth, or from the first entry when logging began later: days before it would count as days with nothing
  // logged and pull every average down.
  if ('since' in choice)
    return {
      start: Math.min(startOfDay(Math.max(birth ?? 0, first ?? 0) || now), addDays(end, -1)),
      end,
    };
  return choice;
}

/** The same number of days, `n` ranges later (or earlier, negative). */
export const shiftRange = (i: Interval, n: number): Interval => {
  const days = rangeDays(i);
  return { start: addDays(i.start, days * n), end: addDays(i.end, days * n) };
};

/** "Dec 6 – Dec 12", with the years when it isn't all this year. */
export function rangeTitle(i: Interval, now = Date.now()) {
  const first = new Date(i.start);
  const last = new Date(i.end - 1);
  const year = first.getFullYear() !== new Date(now).getFullYear() || last.getFullYear() !== first.getFullYear();
  const f = (x: Date) =>
    x.toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
      ...(year ? { year: 'numeric' } : {}),
    });
  return i.end - i.start <= DAY ? f(first) : range(f(first), f(last));
}

/** "Today", "Yesterday" or "Wednesday, Dec 9". */
export function dayTitle(i: Interval, now = Date.now()) {
  if (i.start === startOfDay(now)) return 'Today';
  if (i.start === addDays(startOfDay(now), -1)) return 'Yesterday';
  return new Date(i.start).toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

/** The Log's title for one day: its date, so the Log never reads "Today", the home screen's name. */
export const logDayTitle = (i: Interval) =>
  new Date(i.start).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

/** Days covered so far: a period still in progress only counts the time elapsed. */
export const elapsedDays = (i: Interval, now: number) => Math.max(1, (Math.min(i.end, now) - i.start) / DAY);

// MARK: Records

export type SegmentRecord = { side: Side; start: number; end: number };
export type FeedRecord = {
  start: number;
  end: number;
  segments: SegmentRecord[];
  totalSeconds: number;
  firstSide: Side | null;
  /**
   * How far its clock is moved from when it happened (data/zone.ts): 0 unless it was logged on another clock. Times
   * here are on the clock it was logged on, for days and hours; a gap between two is measured in real time.
   */
  shift?: number;
};
export type DiaperRecord = { at: number; pee: boolean; poop: boolean; shift?: number };
export type VolumeRecord = {
  at: number;
  shift?: number;
  kind: 'bottle' | 'pump';
  contents: BottleContents | null;
  ml: number;
};
export type CareRecord = { at: number; kind: 'tummyTime' | 'bath'; seconds: number };
export type SolidsRecord = { at: number; foods: string[] };
/** A sit on the potty or an accident, and what came of it. */
export type PottyRecord = { at: number; accident: boolean; pee: boolean; poop: boolean; shift?: number };

/** The entries near the shown periods, reduced to what the charts need. */
export type InsightData = {
  feeds: FeedRecord[];
  diapers: DiaperRecord[];
  volumes: VolumeRecord[];
  care: CareRecord[];
  solids: SolidsRecord[];
  potty: PottyRecord[];
  now: number;
};

export function insightData(log: readonly Entry[], window: Interval, now: number): InsightData {
  const data: InsightData = {
    feeds: [],
    diapers: [],
    volumes: [],
    care: [],
    solids: [],
    potty: [],
    now,
  };
  for (const e of log) {
    if (isFeed(e)) {
      const end = e.endAt ?? now;
      if (e.at >= window.end || end <= window.start) continue;
      const segments = e.segments.map((s) => ({
        side: s.side,
        start: s.start,
        end: s.end ?? now,
      }));
      data.feeds.push({
        start: e.at,
        end,
        segments,
        totalSeconds: segments.reduce((t, s) => t + Math.max(0, s.end - s.start) / 1000, 0),
        firstSide: e.segments[0]?.side ?? null,
        shift: e.at - instantOf(e),
      });
      continue;
    }
    if (e.at < window.start || e.at >= window.end) continue;
    if (isDiaper(e)) data.diapers.push({ at: e.at, pee: e.pee, poop: e.poop, shift: e.at - instantOf(e) });
    else if (isEvent(e)) {
      if (e.kind === 'bottle' && e.amountML !== null)
        data.volumes.push({
          at: e.at,
          shift: e.at - instantOf(e),
          kind: 'bottle',
          contents: e.contents,
          ml: e.amountML,
        });
      else if (e.kind === 'pump') data.volumes.push({ at: e.at, kind: 'pump', contents: null, ml: pumpedML(e) });
      else if (e.kind === 'tummyTime') data.care.push({ at: e.at, kind: 'tummyTime', seconds: elapsed(e, now) });
      else if (e.kind === 'bath') data.care.push({ at: e.at, kind: 'bath', seconds: 0 });
      else if (e.kind === 'solids') data.solids.push({ at: e.at, foods: splitFoods(e.foods) });
      else if (e.kind === 'potty')
        data.potty.push({
          at: e.at,
          shift: e.at - instantOf(e),
          accident: e.outcome === 'accident',
          pee: e.pee,
          poop: e.poop,
        });
    }
  }
  return data;
}

/** Bottles that were fed (a bottle still being timed has no amount and isn't a feed yet). */
export const bottleTimes = (d: InsightData) => d.volumes.filter((v) => v.kind === 'bottle').map((v) => v.at);

const overlap = (s: { start: number; end: number }, i: Interval) =>
  Math.max(0, Math.min(s.end, i.end) - Math.max(s.start, i.start));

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
  /** The gaps between feeds split by when the earlier feed started: by day, or at night (7 pm to 6 am). */
  dayIntervalSec: number | null;
  nightIntervalSec: number | null;
  longestStretchSec: number | null;
  /** When the longest stretch began: the end of the feed before it. */
  longestStretchAt: number | null;
  /** Longest run without a poop (in a diaper, the potty or an accident) that ends in the period (the current run counts too). */
  longestPoopGapSec: number | null;
};

export const totalSec = (s: Summary) => s.leftSec + s.rightSec;

export function summary(i: Interval, d: InsightData): Summary {
  const now = d.now;
  const inPeriod = d.feeds.filter((f) => contains(i, f.start)).sort((a, b) => a.start - b.start);
  const bottlesIn = d.volumes.filter((v) => v.kind === 'bottle' && contains(i, v.at));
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
    dayIntervalSec: null,
    nightIntervalSec: null,
    longestStretchSec: null,
    longestStretchAt: null,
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
  // Pee and poop count every one, in a diaper, the potty or an accident, as Today does; Diapers counts diapers.
  const all = wetsAndDirties(d).filter((x) => contains(i, x.at));
  s.pee = all.filter((x) => x.pee).length;
  s.poop = all.filter((x) => x.poop).length;
  // How long a feed lasts, over the feeds whose sides were timed (a feed logged with when alone says nothing of it).
  const timed = inPeriod.filter((f) => f.segments.length);
  if (timed.length) s.avgFeedSec = timed.reduce((t, f) => t + f.totalSeconds, 0) / timed.length;
  // Every feed as a span in real time (a bottle is an instant), with where its clock put it for day or night.
  const spans = [
    ...inPeriod.map((f) => [f.start - (f.shift ?? 0), f.end - (f.shift ?? 0), f.start] as const),
    ...bottlesIn.map((v) => [v.at - (v.shift ?? 0), v.at - (v.shift ?? 0), v.at] as const),
  ].sort((a, b) => a[0] - b[0]);
  if (spans.length > 1) {
    let gaps = 0;
    let longest = 0;
    let longestAt = spans[0][1];
    const by = { day: [0, 0], night: [0, 0] };
    for (let k = 1; k < spans.length; k++) {
      const gap = spans[k][0] - spans[k - 1][0];
      gaps += gap;
      const part = by[isNight(spans[k - 1][2]) ? 'night' : 'day'];
      part[0] += gap;
      part[1]++;
      if (spans[k][0] - spans[k - 1][1] > longest) {
        longest = spans[k][0] - spans[k - 1][1];
        longestAt = spans[k - 1][1] + (spans[k - 1][2] - spans[k - 1][0]);
      }
    }
    s.avgIntervalSec = gaps / (spans.length - 1) / 1000;
    s.dayIntervalSec = by.day[1] ? by.day[0] / by.day[1] / 1000 : null;
    s.nightIntervalSec = by.night[1] ? by.night[0] / by.night[1] / 1000 : null;
    s.longestStretchSec = longest / 1000;
    s.longestStretchAt = longestAt;
  }
  // Gaps that end in the period, starting from the last poop before it, plus the one still open.
  // In real time, each kept with where its clock put it, for which period it ends in.
  const poops = wetsAndDirties(d)
    .filter((x) => x.poop)
    .map((x) => ({ real: x.at - (x.shift ?? 0), at: x.at }))
    .sort((a, b) => a.real - b.real);
  const gaps: number[] = [];
  for (let k = 1; k < poops.length; k++) if (contains(i, poops[k].at)) gaps.push(poops[k].real - poops[k - 1].real);
  const openEnd = Math.min(i.end, now);
  const last = [...poops].reverse().find((t) => t.at < openEnd);
  // The run still open is measured to now, in real time.
  if (openEnd > i.start && last !== undefined) gaps.push(openEnd - (openEnd === now ? last.real : last.at));
  if (gaps.length) s.longestPoopGapSec = Math.max(...gaps) / 1000;
  return s;
}

// MARK: Buckets

/** Every pee and poop: diapers, potty sits and accidents. */
const wetsAndDirties = (d: InsightData): { at: number; pee: boolean; poop: boolean; shift?: number }[] => [
  ...d.diapers,
  ...d.potty,
];
/** A sit counts as in the potty when something came of it; a sit with nothing isn't one. */
const inThePotty = (r: PottyRecord) => !r.accident && (r.pee || r.poop);

export type DayBucket = {
  day: number;
  leftMin: number;
  rightMin: number;
  feeds: number;
  /** Nursing feeds by the side they started on. */
  feedsLeft: number;
  feedsRight: number;
  bottles: number;
  diapers: number;
  pee: number;
  poop: number;
  inPotty: number;
  accidents: number;
};

function dayKeys(i: Interval) {
  const keys: number[] = [];
  for (let d = i.start; d < i.end; d = addDays(d, 1)) keys.push(d);
  return keys;
}

export function days(i: Interval, d: InsightData): DayBucket[] {
  const map = new Map(
    dayKeys(i).map((day) => [
      day,
      {
        day,
        leftMin: 0,
        rightMin: 0,
        feeds: 0,
        feedsLeft: 0,
        feedsRight: 0,
        bottles: 0,
        diapers: 0,
        pee: 0,
        poop: 0,
        inPotty: 0,
        accidents: 0,
      },
    ]),
  );
  for (const f of d.feeds) {
    if (contains(i, f.start)) {
      const b = map.get(startOfDay(f.start))!;
      b.feeds++;
      if (f.firstSide === 'right') b.feedsRight++;
      else b.feedsLeft++;
    }
    for (const seg of f.segments)
      for (const { hour, minutes } of hourChunks(seg)) {
        if (!contains(i, hour)) continue;
        const b = map.get(startOfDay(hour))!;
        if (seg.side === 'left') b.leftMin += minutes;
        else b.rightMin += minutes;
      }
  }
  for (const t of bottleTimes(d)) if (contains(i, t)) map.get(startOfDay(t))!.bottles++;
  for (const x of wetsAndDirties(d))
    if (contains(i, x.at)) {
      const b = map.get(startOfDay(x.at))!;
      if (x.pee) b.pee++;
      if (x.poop) b.poop++;
    }
  for (const x of d.diapers) if (contains(i, x.at)) map.get(startOfDay(x.at))!.diapers++;
  for (const r of d.potty)
    if (contains(i, r.at)) {
      const b = map.get(startOfDay(r.at))!;
      if (r.accident) b.accidents++;
      else if (inThePotty(r)) b.inPotty++;
    }
  return [...map.values()];
}

// MARK: Volumes and care

export type VolumeTotals = { bottleML: number; pumpedML: number; bottles: number; pumps: number };
export type VolumeDay = {
  day: number;
  breastMilkML: number;
  formulaML: number;
  /** Breast milk and formula in one bottle. */
  mixedML: number;
  pumpedML: number;
  bottles: number;
  pumps: number;
};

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
  const map = new Map(
    dayKeys(i).map((day) => [
      day,
      { day, breastMilkML: 0, formulaML: 0, mixedML: 0, pumpedML: 0, bottles: 0, pumps: 0 },
    ]),
  );
  for (const r of d.volumes) {
    if (!contains(i, r.at)) continue;
    const b = map.get(startOfDay(r.at))!;
    if (r.kind === 'pump') {
      b.pumpedML += r.ml;
      b.pumps++;
    } else if (r.contents === 'formula') {
      b.formulaML += r.ml;
      b.bottles++;
    } else if (r.contents === 'mixed') {
      b.mixedML += r.ml;
      b.bottles++;
    } else {
      b.breastMilkML += r.ml;
      b.bottles++;
    }
  }
  return [...map.values()];
}

export type CareTotals = {
  tummySec: number;
  tummySessions: number;
  longestTummySec: number;
  baths: number;
};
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

// MARK: Solids and potty

export type SolidsTotals = { meals: number; foods: number };
export function solids(i: Interval, d: InsightData): SolidsTotals {
  const inside = d.solids.filter((r) => contains(i, r.at));
  return {
    meals: inside.length,
    foods: new Set(inside.flatMap((r) => r.foods.map((f) => f.toLowerCase()))).size,
  };
}

/** Sits and accidents: `inPotty` only counts the sits that came to something, as Today does. */
export type PottyTotals = { tries: number; inPotty: number; accidents: number };
export function potty(i: Interval, d: InsightData): PottyTotals {
  const inside = d.potty.filter((r) => contains(i, r.at));
  const accidents = inside.filter((r) => r.accident).length;
  return { tries: inside.length, inPotty: inside.filter(inThePotty).length, accidents };
}

// MARK: Comparison

export type Totals = {
  summary: Summary;
  volumes: VolumeTotals;
  care: CareTotals;
  solids: SolidsTotals;
  potty: PottyTotals;
};
export const totals = (i: Interval, d: InsightData): Totals => ({
  summary: summary(i, d),
  volumes: volumes(i, d),
  care: care(i, d),
  solids: solids(i, d),
  potty: potty(i, d),
});
