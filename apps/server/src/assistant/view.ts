// What an assistant reads: entries described plainly, Today's status, and daily totals. Pure: they take one baby's
// entries (deleted ones already left out) and the clock, so the tests can drive them directly.
//
// Honest figures (CLAUDE.md): every amount carries its unit in its name, every total its period, and a day with
// nothing logged says so instead of counting as zero.
import type { Entry, Side, UserId } from '@sprig/shared';
import { ago, dayIn, isoIn, nextDay, span, startOfDayIn, weekdayIn } from './time.ts';

/** Cells an assistant gets in a form of its own (times, who), or not at all. */
const OWN = new Set(['id', 'kind', 'at', 'deleted', 'note', 'loggedBy', 'loggedByName', 'zone', 'segments', 'endAt']);

/** The household's first baby has no id: `null` stands for it. */
export type BabyInfo = {
  id: string | null;
  name: string | null;
  birthDate: string | null;
  dueDate: string | null;
  sex: string | null;
};

const minutes = (ms: number) => Math.round(ms / 6_000) / 10;

/** Who logged it, as the caller would say it. The server keeps no names for household members. */
function who(e: Entry, caller: UserId): string | undefined {
  if (e.loggedByName) return e.loggedByName;
  if (!e.loggedBy) return undefined;
  return e.loggedBy === caller ? 'you' : 'another household member';
}

export const feedIsRunning = (e: Entry) => e.kind === 'feed' && e.endAt === undefined;
/** As the app's eventIsRunning: a sleep or tummy time with no length yet, a bottle with no amount yet. */
const timerIsRunning = (e: Entry) =>
  ((e.kind === 'sleep' || e.kind === 'tummyTime') && e.durationSeconds === undefined) ||
  (e.kind === 'bottle' && e.amountML === undefined);
/** A bottle being timed has no amount yet, and isn't a feed until it has one. */
const isFinishedBottle = (e: Entry) => e.kind === 'bottle' && e.amountML !== undefined;

/** One entry, for an assistant. */
export function describe(e: Entry, zone: string, now: number, caller: UserId): Record<string, unknown> {
  const out: Record<string, unknown> = { id: e.id, kind: e.kind === 'feed' ? 'nursing' : e.kind };
  out.time = isoIn(e.at, zone);
  out.ago = ago(e.at, now);
  if (e.kind === 'feed') {
    const sides = e.segments.map((s) => ({
      side: s.side,
      minutes: minutes((s.end ?? now) - s.start),
      ...(s.end === undefined ? { running: true } : {}),
    }));
    out.sides = sides;
    out.totalMinutes = minutes(sides.reduce((t, s) => t + s.minutes * 60_000, 0));
    if (e.endAt === undefined) out.running = true;
    else out.endTime = isoIn(e.endAt, zone);
    if (e.nextSide) out.nextSidePicked = e.nextSide;
  }
  for (const [key, value] of Object.entries(e)) {
    if (OWN.has(key) || value === undefined) continue;
    if (key === 'durationSeconds' && typeof value === 'number') out.durationMinutes = minutes(value * 1000);
    else if (key === 'askedAt' && typeof value === 'number') out.askedTime = isoIn(value, zone);
    else out[key] = value;
  }
  if (e.kind === 'sleep' || e.kind === 'tummyTime') {
    if (e.durationSeconds === undefined) out.running = true;
    else out.endTime = isoIn(e.at + e.durationSeconds * 1000, zone);
  }
  if (e.kind === 'bottle' && e.amountML === undefined) out.running = true;
  if (e.note) out.note = e.note;
  const by = who(e, caller);
  if (by) out.loggedBy = by;
  return out;
}

/** Where the last finished feed left off, as Today offers it: a picked side, else the side it didn't end on when
 *  only one side was fed, else the side it ended on. Bottles never change it. */
export function nextSide(entries: readonly Entry[]): Side {
  const last = entries.find((e) => e.kind === 'feed' && e.endAt !== undefined);
  if (!last || last.kind !== 'feed') return 'left';
  if (last.nextSide) return last.nextSide;
  const lastSide = last.segments.at(-1)?.side;
  if (!lastSide) return 'left';
  return last.segments.every((s) => s.side === lastSide) ? (lastSide === 'left' ? 'right' : 'left') : lastSide;
}

/** What Today shows, newest-first entries in. */
export function status(
  entries: readonly Entry[],
  baby: BabyInfo,
  zone: string,
  now: number,
  caller: UserId,
): Record<string, unknown> {
  const d = (e: Entry | undefined) => (e ? describe(e, zone, now, caller) : null);
  const running = entries.filter((e) => feedIsRunning(e) || timerIsRunning(e));
  const lastFeed = entries.find((e) => (e.kind === 'feed' && !feedIsRunning(e)) || isFinishedBottle(e));
  const lastSleep = entries.find((e) => e.kind === 'sleep' && e.durationSeconds !== undefined);
  const withPee = entries.find((e) => (e.kind === 'diaper' || e.kind === 'potty') && e.pee);
  const withPoop = entries.find((e) => (e.kind === 'diaper' || e.kind === 'potty') && e.poop);
  const since = (e: Entry | undefined, end?: number) => (e ? span(now - (end ?? e.at)) : null);
  const feedEnd = lastFeed?.kind === 'feed' ? lastFeed.endAt : undefined;
  const sleepEnd = lastSleep?.kind === 'sleep' ? lastSleep.at + (lastSleep.durationSeconds ?? 0) * 1000 : undefined;
  return {
    now: isoIn(now, zone),
    timeZone: zone,
    baby: { ...baby, age: baby.birthDate ? ageOf(baby.birthDate, now, zone) : null },
    running: running.map((e) => describe(e, zone, now, caller)),
    nextNursingSide: nextSide(entries),
    sinceLastFeed: since(lastFeed),
    lastFeed: d(lastFeed),
    sinceLastSleepEnded: since(lastSleep, sleepEnd),
    lastSleep: d(lastSleep),
    lastDiaper: d(entries.find((e) => e.kind === 'diaper' || e.kind === 'potty')),
    sinceLastPee: since(withPee),
    sinceLastPoop: since(withPoop),
    sinceLastFeedEnded: feedEnd !== undefined ? span(now - feedEnd) : null,
    looksBackDays: STATUS_DAYS,
  };
}

/** How far back status looks: anything older isn't "last" for Today either. */
export const STATUS_DAYS = 30;

/** "3 months, 2 weeks" from a yyyy-mm-dd birth date. */
export function ageOf(birthDate: string, now: number, zone: string): string {
  const today = dayIn(now, zone);
  const [by, bm, bd] = birthDate.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
  const days = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(by, bm - 1, bd)) / 86_400_000);
  if (days < 0) return 'not born yet';
  if (days < 14) return `${days} day${days === 1 ? '' : 's'}`;
  let months = (ty - by) * 12 + (tm - bm) - (td < bd ? 1 : 0);
  if (months < 2) return `${Math.floor(days / 7)} weeks`;
  const years = Math.floor(months / 12);
  months %= 12;
  if (years === 0) return `${months} months`;
  return months ? `${years} year${years > 1 ? 's' : ''}, ${months} month${months > 1 ? 's' : ''}` : `${years} years`;
}

type Day = {
  date: string;
  weekday: string;
  logged: boolean;
  nursing: { feeds: number; minutesLeft: number; minutesRight: number };
  bottles: { count: number; totalML: number; breastMilkML: number; formulaML: number };
  pumpedML: number;
  diapers: { changes: number; wet: number; dirty: number };
  potty: { sits: number; accidents: number };
  sleep: { minutes: number; sleeps: number; longestMinutes: number };
  solids: number;
  tummyTimeMinutes: number;
};

const blank = (date: string, zone: string): Day => ({
  date,
  weekday: weekdayIn(startOfDayIn(date, zone) + 12 * 3600_000, zone),
  logged: false,
  nursing: { feeds: 0, minutesLeft: 0, minutesRight: 0 },
  bottles: { count: 0, totalML: 0, breastMilkML: 0, formulaML: 0 },
  pumpedML: 0,
  diapers: { changes: 0, wet: 0, dirty: 0 },
  potty: { sits: 0, accidents: 0 },
  sleep: { minutes: 0, sleeps: 0, longestMinutes: 0 },
  solids: 0,
  tummyTimeMinutes: 0,
});

/** Spreads [start, end) over the days it touches, as minutes per day. */
function spread(start: number, end: number, zone: string, add: (day: string, minutes: number) => void) {
  let t = start;
  while (t < end) {
    const day = dayIn(t, zone);
    const dayEnd = Math.min(end, startOfDayIn(nextDay(day), zone));
    add(day, (dayEnd - t) / 60_000);
    if (dayEnd <= t) break;
    t = dayEnd;
  }
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Totals per day from `from` to `to` (yyyy-mm-dd, both included) on the zone's calendar. Counts (feeds, bottles,
 * diapers, sleeps) go to the day each started; minutes of nursing and sleep are split at midnight. A day with nothing
 * logged has `logged: false`, and averages skip it.
 */
export function summary(entries: readonly Entry[], from: string, to: string, zone: string, now: number) {
  const days = new Map<string, Day>();
  for (let day = from; day <= to; day = nextDay(day)) days.set(day, blank(day, zone));
  const at = (day: string) => days.get(day);
  for (const e of entries) {
    const start = at(dayIn(e.at, zone));
    if (start) start.logged = true;
    switch (e.kind) {
      case 'feed': {
        if (start) start.nursing.feeds++;
        for (const s of e.segments)
          spread(s.start, s.end ?? now, zone, (day, m) => {
            const d = at(day);
            if (!d) return;
            if (s.side === 'left') d.nursing.minutesLeft += m;
            else d.nursing.minutesRight += m;
          });
        break;
      }
      case 'bottle':
        if (start && e.amountML !== undefined) {
          start.bottles.count++;
          start.bottles.totalML += e.amountML;
          if (e.contents === 'breastMilk') start.bottles.breastMilkML += e.amountML;
          if (e.contents === 'formula') start.bottles.formulaML += e.amountML;
        }
        break;
      case 'pump':
        if (start) start.pumpedML += (e.leftML ?? 0) + (e.rightML ?? 0);
        break;
      case 'diaper':
        if (start) {
          start.diapers.changes++;
          if (e.pee) start.diapers.wet++;
          if (e.poop) start.diapers.dirty++;
        }
        break;
      case 'potty':
        if (start) {
          if (e.outcome === 'accident') start.potty.accidents++;
          else start.potty.sits++;
          if (e.pee) start.diapers.wet++;
          if (e.poop) start.diapers.dirty++;
        }
        break;
      case 'sleep': {
        const end = e.durationSeconds === undefined ? now : e.at + e.durationSeconds * 1000;
        if (start) {
          start.sleep.sleeps++;
          start.sleep.longestMinutes = Math.max(start.sleep.longestMinutes, (end - e.at) / 60_000);
        }
        spread(e.at, end, zone, (day, m) => {
          const d = at(day);
          if (d) d.sleep.minutes += m;
        });
        break;
      }
      case 'solids':
        if (start) start.solids++;
        break;
      case 'tummyTime':
        if (start) start.tummyTimeMinutes += (e.durationSeconds ?? (now - e.at) / 1000) / 60;
        break;
    }
  }
  const list = [...days.values()].map((d) => ({
    ...d,
    nursing: { ...d.nursing, minutesLeft: round1(d.nursing.minutesLeft), minutesRight: round1(d.nursing.minutesRight) },
    sleep: { ...d.sleep, minutes: round1(d.sleep.minutes), longestMinutes: round1(d.sleep.longestMinutes) },
    tummyTimeMinutes: round1(d.tummyTimeMinutes),
  }));
  const logged = list.filter((d) => d.logged);
  const avg = (pick: (d: Day) => number) =>
    logged.length ? round1(logged.reduce((t, d) => t + pick(d), 0) / logged.length) : null;
  return {
    period: { from, to, timeZone: zone, days: list.length, daysWithEntries: logged.length },
    note:
      'Counts go to the day each entry started; nursing and sleep minutes are split at midnight. Averages are per day ' +
      'with entries and skip days with nothing logged. A day with logged: false had nothing recorded, which is not ' +
      'the same as none happening. Today, if included, is still in progress.',
    averagePerDay: {
      feeds: avg((d) => d.nursing.feeds + d.bottles.count),
      nursingMinutes: avg((d) => d.nursing.minutesLeft + d.nursing.minutesRight),
      bottleML: avg((d) => d.bottles.totalML),
      wetDiapers: avg((d) => d.diapers.wet),
      dirtyDiapers: avg((d) => d.diapers.dirty),
      sleepMinutes: avg((d) => d.sleep.minutes),
    },
    days: list,
  };
}
