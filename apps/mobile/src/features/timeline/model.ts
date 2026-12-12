// One day, midnight to midnight, laid out to scale for the day timeline. Pure layout, no views.
import { endOf, eventIsRunning, feedIsActive, isDiaper, isEvent, isFeed } from '../../data/model';
import { addDays } from '../../data/queries';
import type { Entry } from '../../data/schema';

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

export function hourLabel(h: number) {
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
    items.push({ entry: e, start, end: clamped, running, hasDuration: clamped > start || running });
    if (isFeed(e)) {
      if (contains(e.at)) feeds++;
      for (const s of e.segments) {
        const a = Math.max(s.start, dayStart);
        const b = Math.min(s.end ?? clampEnd, dayEnd);
        if (b > a) nursing += (b - a) / 1000;
      }
    } else if (e.kind === 'bottle' && !running && contains(e.at)) feeds++;
  }

  items.sort((a, b) => a.start - b.start);
  return { dayStart, dayEnd, now, items, isToday: contains(now), feeds, pee, poop, nursingSeconds: nursing };
}

/** The hour to start scrolled to: a couple of hours before now today, or just before the first entry. */
export function initialHour(m: DayModel) {
  if (m.isToday) return Math.max(new Date(m.now).getHours() - 2, 0);
  const first = m.items[0];
  return first ? Math.max(new Date(first.start).getHours() - 1, 0) : 6;
}

// MARK: Scale and rows

/** Time to points. Durations are always to scale; when rows crowd, the empty time before an
 * entry stretches to make room, never the inside of a feed, bottle or session. */
export class Scale {
  /** (ms since midnight, extra points from there on), in order. */
  stretches: { at: number; extra: number }[] = [];
  constructor(
    readonly dayStart: number,
    readonly perMs: number,
  ) {}

  y(t: number) {
    const since = Math.min(Math.max(t - this.dayStart, 0), 86_400_000);
    let extra = 0;
    for (const s of this.stretches) if (s.at <= since) extra = s.extra;
    return since * this.perMs + extra;
  }

  /** The height of a span, to scale. */
  length(from: number, to: number) {
    return Math.max(0, to - from) * this.perMs;
  }
}

export type Row = {
  item: Item;
  /** The y of the entry's start on the rail. */
  anchor: number;
  top: number;
  height: number;
  /** Started while the entry above was still going: listed under it, smaller. */
  nested: boolean;
  /** 1 for a span that began while another was still going, drawn beside it. */
  lane: 0 | 1;
};

export type Sizes = { hourHeight: number; shortRow: number; tallRow: number; subRow: number };

/** Rows sit level with their entry's start (`fit` is the height a row's text needs when large
 * text wraps it, as measured); when the row above is in the way, the empty time
 * before the entry grows. Anything that started while a feed or session was still going is
 * listed under that row instead, so spans are never stretched. */
export function layout(m: DayModel, sizes: Sizes, hasDetail: (e: Entry) => boolean, fit: (e: Entry) => number = () => 0) {
  const scale = new Scale(m.dayStart, sizes.hourHeight / 3600_000);
  const rows: Row[] = [];
  let floor = -Infinity;
  let extra = 0;
  let busyUntil = -Infinity;
  for (const item of m.items) {
    const overlaps = item.start < busyUntil;
    if (overlaps && !item.hasDuration) {
      const height = Math.max(sizes.subRow, fit(item.entry));
      rows.push({ item, anchor: floor, top: floor, height, nested: true, lane: 0 });
      floor += height + 2;
      continue;
    }
    const height = Math.max(hasDetail(item.entry) || item.running ? sizes.tallRow : sizes.shortRow, fit(item.entry));
    let anchor = scale.y(item.start);
    let top = anchor - sizes.shortRow / 2;
    if (top < floor) {
      if (overlaps) {
        // Can't stretch the inside of a span: the row moves down, the bar stays put.
        top = floor;
      } else {
        const need = floor - top;
        extra += need;
        scale.stretches.push({ at: item.start - m.dayStart, extra });
        anchor += need;
        top = floor;
      }
    }
    rows.push({ item, anchor, top, height, nested: false, lane: overlaps ? 1 : 0 });
    floor = top + height + 2;
    busyUntil = Math.max(busyUntil, item.end);
  }
  const last = rows.at(-1);
  const height = Math.max(scale.y(m.dayEnd), last ? last.top + last.height : 0) + 12;
  return { scale, rows, height };
}
