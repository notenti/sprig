// What the entry detail sheet says about one entry (its facts, context rows and week chart), kept
// free of UI.
import {
  contentsTitle,
  DIAPER_AMOUNTS,
  eventDetail,
  OUTCOME_TITLES,
  placeTitle,
  pottyWhat,
  QUALITY_TITLES,
  helpedLine,
  resettleSeconds,
  REACTION_TITLES,
  SOLIDS_AMOUNT_TITLES,
} from '../../data/describe';
import { sleepDays } from '../../data/sleep';
import { capitalize, duration, time, range } from '../../data/format';
import {
  elapsed,
  eventIsRunning,
  firstSide,
  isDiaper,
  isFeed,
  other,
  sideName,
  sideSeconds,
  totalSeconds,
} from '../../data/model';
import type { DiaperEntry, Entry, EventEntry, FeedEntry, PoopColor, Side } from '../../data/schema';
import { ounces, usesMillilitres, volume } from '../../data/units';
import { instantOf, otherZone, shortZone } from '../../data/zone';

export type Fact = { label: string; value: string; side?: Side; swatch?: PoopColor };
export type ContextRow = { label: string; value: string; note?: string };
export type WeekBar = { day: number; value: number; tracked: boolean };
export type WeekChart = {
  title: string;
  bars: WeekBar[];
  highlight: number;
  tint: 'left' | 'pee' | 'poop' | 'bottle' | 'sleep' | 'ink';
  format: (v: number) => string;
};

const isBottle = (e: Entry): e is EventEntry & { kind: 'bottle' } => e.kind === 'bottle';
const startOfDay = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const addDays = (day: number, n: number) => {
  const d = new Date(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime();
};

/** The entry's day and the six before it, as local midnights. */
export const weekOf = (at: number) => Array.from({ length: 7 }, (_, i) => addDays(startOfDay(at), i - 6));

/** Start and end; an instant for a diaper, now for anything still running. */
export function span(e: Entry, now: number): [number, number] {
  if (isFeed(e)) return [e.at, e.endAt ?? now];
  if (isDiaper(e)) return [e.at, e.at];
  return [e.at, e.at + (eventIsRunning(e) ? now - e.at : (e.durationSeconds ?? 0) * 1000)];
}

/** "12:46 PM – 1:07 PM, today", "11:05 AM, Tuesday". Days before this week get the date. */
export function when(e: Entry, now: number) {
  const [start, end] = span(e, now);
  // Logged on another clock: its short name after the times ("11:41 AM EST, today").
  const zone = otherZone(e);
  const times =
    (end > start + 59_000 ? range(time(start), time(end)) : time(start)) +
    (zone ? ` ${shortZone(zone, instantOf(e))}` : '');
  const days = Math.round((startOfDay(now) - startOfDay(start)) / 86_400_000);
  const d = new Date(start);
  const day =
    days === 0
      ? 'today'
      : days === 1
        ? 'yesterday'
        : days > 1 && days < 7
          ? d.toLocaleDateString([], { weekday: 'long' })
          : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  return `${times}, ${day}`;
}

export const noun = (e: Entry) => (isFeed(e) ? 'feed' : isDiaper(e) ? 'diaper' : isBottle(e) ? 'bottle' : 'entry');

export function facts(e: Entry, now: number): Fact[] {
  if (isFeed(e)) {
    const first = firstSide(e) ?? 'left';
    const out: Fact[] = [first, other(first)].flatMap((side) => {
      const s = sideSeconds(e, side, now);
      return s > 0 ? [{ label: sideName(side), value: duration(s), side }] : [];
    });
    out.push({ label: 'Started on', value: sideName(first) });
    return out;
  }
  if (isDiaper(e)) {
    const out: Fact[] = [];
    if (e.pee && e.peeAmount !== null)
      out.push({ label: e.poop ? 'Pee' : 'Amount', value: DIAPER_AMOUNTS[e.peeAmount] });
    if (e.poop) {
      if (e.poopAmount !== null) out.push({ label: e.pee ? 'Poop' : 'Amount', value: DIAPER_AMOUNTS[e.poopAmount] });
      if (e.poopColor) out.push({ label: 'Color', value: capitalize(e.poopColor), swatch: e.poopColor });
      if (e.poopConsistency) out.push({ label: 'Consistency', value: capitalize(e.poopConsistency) });
    }
    return out;
  }
  if (isBottle(e)) {
    const out: Fact[] = [];
    if (e.contents) out.push({ label: 'Contents', value: contentsTitle(e.contents) });
    if (e.amountML !== null) out.push({ label: 'Amount', value: volume(e.amountML) });
    if (!eventIsRunning(e) && e.durationSeconds) out.push({ label: 'Took', value: duration(e.durationSeconds) });
    return out;
  }
  if (e.kind === 'sleep') {
    const out: Fact[] = [{ label: 'Slept', value: duration(elapsed(e, now)) }];
    if (eventIsRunning(e)) out[0] = { label: 'Asleep for', value: duration(elapsed(e, now)) };
    else if (e.durationSeconds !== null) out.push({ label: 'Woke', value: time(e.at + e.durationSeconds * 1000) });
    if (e.place) out.push({ label: 'Where', value: placeTitle(e.place) });
    if (e.sleepQuality)
      out.push({
        label: eventIsRunning(e) ? 'How it’s going' : 'How it went',
        value: QUALITY_TITLES[e.sleepQuality],
      });
    for (const r of e.resettles)
      out.push({
        label: `Resettled · ${time(r.start)}`,
        value: [helpedLine(r), r.end === null ? '' : duration(resettleSeconds(r))].filter(Boolean).join(' · '),
      });
    return out;
  }
  if (e.kind === 'solids') {
    const out: Fact[] = [];
    if (e.solidsAmount) out.push({ label: 'How much', value: SOLIDS_AMOUNT_TITLES[e.solidsAmount] });
    if (e.reaction) out.push({ label: 'Reaction', value: REACTION_TITLES[e.reaction] });
    if (e.possibleAllergy) out.push({ label: 'Possible allergic reaction', value: 'Yes' });
    return out;
  }
  if (e.kind === 'potty') {
    const out: Fact[] = [
      { label: 'Where', value: e.outcome ? OUTCOME_TITLES[e.outcome] : '—' },
      { label: 'What', value: pottyWhat(e) },
    ];
    if (e.prompted !== null) out.push({ label: 'Started by', value: e.prompted ? 'Prompted' : 'Asked to go' });
    return out;
  }
  const detail = eventDetail({ ...e, note: '' });
  return detail ? [{ label: 'Details', value: detail }] : [];
}

/** Every finished feed in the log, nursing and bottles alike, as start and end. */
function feedSpans(log: Entry[], now: number) {
  return (
    log
      .filter((x) => (isFeed(x) && x.endAt !== null) || (isBottle(x) && !eventIsRunning(x)))
      // `real`: when it happened, for gaps; `start` may be on the clock it was logged on (data/zone.ts).
      .map((x) => ({ id: x.id, start: span(x, now)[0], real: instantOf(x) }))
      .sort((a, b) => a.real - b.real)
  );
}

/** The middle nursing length of the seven days, so one long cluster feed doesn't skew it. */
function typicalNursing(log: Entry[], week: number[], now: number) {
  const end = addDays(week[6], 1);
  const lengths = log
    .filter((x): x is FeedEntry => isFeed(x) && x.endAt !== null && x.at >= week[0] && x.at < end)
    .map((f) => totalSeconds(f, now))
    .filter((s) => s > 0)
    .sort((a, b) => a - b);
  return lengths.length >= 3 ? lengths[Math.floor(lengths.length / 2)] : null;
}

const sameType = (poop: boolean) => (d: DiaperEntry) => (poop ? d.poop : d.pee);

/** The range of counts by the same time of day over the six days before, leaving out days with
 *  no diapers at all (most likely not tracked, not none). */
function usualByThen(diapers: DiaperEntry[], week: number[], poop: boolean, at: number) {
  const offset = at - startOfDay(at);
  const counts = week.slice(0, 6).flatMap((day) => {
    const end = addDays(day, 1);
    if (!diapers.some((d) => d.at >= day && d.at < end)) return [];
    return [diapers.filter((d) => d.at >= day && d.at <= day + offset && sameType(poop)(d)).length];
  });
  if (counts.length < 3) return undefined;
  const lo = Math.min(...counts);
  const hi = Math.max(...counts);
  return lo === hi ? `usually ${lo}` : `usually ${range(String(lo), String(hi))}`;
}

export function contextRows(e: Entry, log: Entry[], now: number): ContextRow[] {
  const week = weekOf(e.at);
  if (isFeed(e) || isBottle(e)) {
    // Before and after in real time: on a day the clocks changed, an earlier clock time can be later.
    const real = instantOf(e);
    const spans = feedSpans(log, now).filter((s) => s.id !== e.id);
    const prev = spans.filter((s) => s.real < real).at(-1);
    const next = spans.find((s) => s.real > real);
    const rows: ContextRow[] = [];
    if (prev)
      rows.push({
        label: 'Since the previous feed',
        value: duration((instantOf(e) - prev.real) / 1000),
      });
    if (next)
      rows.push({
        label: 'Until the next feed',
        value: duration((next.real - instantOf(e)) / 1000),
      });
    const typical = isFeed(e) ? typicalNursing(log, week, now) : null;
    if (typical !== null) rows.push({ label: 'Typical feed this week', value: duration(typical) });
    return rows;
  }
  if (isDiaper(e)) {
    const word = e.poop ? 'poop' : 'pee';
    const diapers = log.filter(isDiaper).sort((a, b) => instantOf(a) - instantOf(b));
    const same = diapers.filter(sameType(e.poop));
    const rows: ContextRow[] = [];
    const prev = same.filter((d) => instantOf(d) < instantOf(e)).at(-1);
    if (prev)
      rows.push({
        label: `Since the last ${word}`,
        value: duration((instantOf(e) - instantOf(prev)) / 1000),
      });
    const day = startOfDay(e.at);
    const soFar = same.filter((d) => d.at >= day && instantOf(d) <= instantOf(e)).length;
    rows.push({
      label: `${capitalize(word)}s by ${time(e.at)}${otherZone(e) ? ` ${shortZone(otherZone(e)!, instantOf(e))}` : ''}`,
      value: String(soFar),
      note: usualByThen(diapers, week, e.poop, e.at),
    });
    return rows;
  }
  return [];
}

export const footnote = (e: Entry) => (isBottle(e) ? 'Bottles don’t change which side is next.' : null);

/** The last seven days of the same thing, or null for kinds without one. */
export function weekChart(e: Entry, log: Entry[], now: number): WeekChart | null {
  const week = weekOf(e.at);
  const highlight = week[6];
  const inDay = (day: number) => (x: Entry) => x.at >= day && x.at < addDays(day, 1);
  // A day counts as tracked when any feed (nursing or bottle) or any diaper was logged.
  const fedOn = (day: number) => log.some((x) => (isFeed(x) || isBottle(x)) && inDay(day)(x));
  const changedOn = (day: number) => log.some((x) => isDiaper(x) && inDay(day)(x));
  const bars = (tracked: (day: number) => boolean, value: (day: number) => number) =>
    week.map((day) => ({ day, value: value(day), tracked: tracked(day) }));

  if (isFeed(e)) {
    return {
      title: 'Nursing time, last 7 days',
      bars: bars(
        fedOn,
        (day) =>
          log.filter((x): x is FeedEntry => isFeed(x) && inDay(day)(x)).reduce((s, f) => s + totalSeconds(f, now), 0) /
          60,
      ),
      highlight,
      tint: 'ink',
      format: (v) => duration(v * 60),
    };
  }
  if (isDiaper(e)) {
    return {
      title: e.poop ? 'Poops, last 7 days' : 'Pees, last 7 days',
      bars: bars(
        changedOn,
        (day) => log.filter((x): x is DiaperEntry => isDiaper(x) && inDay(day)(x) && sameType(e.poop)(x)).length,
      ),
      highlight,
      tint: e.poop ? 'poop' : 'pee',
      format: (v) => String(Math.round(v)),
    };
  }
  if (e.kind === 'sleep') {
    const sleptOn = (day: number) => log.some((x) => x.kind === 'sleep' && inDay(day)(x));
    const days = sleepDays(log, week[0], addDays(week[6], 1), now);
    return {
      title: 'Sleep, last 7 days',
      bars: week.map((day, i) => ({
        day,
        value: (days[i].nightSec + days[i].napSec) / 60,
        tracked: sleptOn(day),
      })),
      highlight,
      tint: 'sleep',
      format: (v) => duration(v * 60),
    };
  }
  if (isBottle(e)) {
    const metric = usesMillilitres();
    return {
      title: 'Bottle volume, last 7 days',
      bars: bars(fedOn, (day) => {
        const ml = log
          .filter((x): x is EventEntry => isBottle(x) && inDay(day)(x))
          .reduce((s, b) => s + (b.amountML ?? 0), 0);
        return metric ? ml : ounces(ml);
      }),
      highlight,
      tint: 'bottle',
      format: (v) =>
        metric ? `${Math.round(v)} mL` : `${v.toLocaleString(undefined, { maximumFractionDigits: 1 })} oz`,
    };
  }
  return null;
}

/** The six days before, leaving out days with nothing logged (most likely not tracked). */
export function average(chart: WeekChart) {
  const others = chart.bars.filter((b) => b.day < chart.highlight && b.tracked);
  return others.length >= 3 ? others.reduce((s, b) => s + b.value, 0) / others.length : null;
}

/** The entries of one day that open in the sheet, in time order: everything but a running feed. */
export const openable = (log: Entry[], at: number) => {
  const day = startOfDay(at);
  return log
    .filter((x) => x.at >= day && x.at < addDays(day, 1) && !(isFeed(x) && x.endAt === null))
    .sort((a, b) => a.at - b.at);
};
