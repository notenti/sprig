// Sleep: naps and night sleep, the baby's own wake windows, the next nap from them, and the sleep plan. Pure: every
// function takes the newest-first log, so the app, the widget task and the reminders compute the same thing.
//
// Nothing here comes from age norms or a sleep-training method: predictions are the baby's own recent sleep, and
// the plan is the parent's targets, filled in from that sleep where they haven't set one.
import { elapsed, eventIsRunning, isEvent } from './model';
import { clockOptions } from './format';
import { addDays, startOfDay } from './queries';
import { inNight, nightHours } from './night';
import type { Entry, EventEntry } from './schema';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const hourOf = (t: number) => new Date(t).getHours();
const minuteOfDay = (t: number) => {
  const d = new Date(t);
  return d.getHours() * 60 + d.getMinutes();
};
/** In the household's night (7 pm to 6 am unless set, src/data/night.ts): a sleep starting then is night sleep. */
export const isNight = (start: number) => inNight(minuteOfDay(start));

export const isSleep = (e: Entry): e is EventEntry => e.kind === 'sleep';

/** A sleep the night or a nap: as the parent marked it, else by when it started. */
export const isNightSleep = (e: Pick<EventEntry, 'at' | 'sleepType'>) =>
  e.sleepType ? e.sleepType === 'night' : isNight(e.at);

/** Finished sleeps, oldest first, that ended after `since`. */
function finishedSleeps(log: readonly Entry[], since: number): { start: number; end: number; night: boolean }[] {
  const out: { start: number; end: number; night: boolean }[] = [];
  for (const e of log) {
    if (!isEvent(e) || e.kind !== 'sleep' || eventIsRunning(e) || e.durationSeconds === null) continue;
    const end = e.at + e.durationSeconds * 1000;
    if (end < since) {
      // The log is newest first by start; a sleep can't have started more than a day before it ended here.
      if (e.at < since - DAY) break;
      continue;
    }
    out.push({ start: e.at, end, night: isNightSleep(e) });
  }
  return out.sort((a, b) => a.start - b.start);
}

export const runningSleep = (log: readonly Entry[]) =>
  log.find((e): e is EventEntry => isSleep(e) && eventIsRunning(e));
export const lastSleep = (log: readonly Entry[]) => log.find((e): e is EventEntry => isSleep(e) && !eventIsRunning(e));

/** When the baby last woke: the end of the last finished sleep. */
export function lastWake(log: readonly Entry[]): number | null {
  const s = lastSleep(log);
  return s && s.durationSeconds !== null ? s.at + s.durationSeconds * 1000 : null;
}

// MARK: Totals

export type SleepDay = {
  day: number;
  napSec: number;
  nightSec: number;
  naps: number;
  longestSec: number;
};

/** Sleep in each day of [start, end), split at midnight; a nap counts on the day it started. */
export function sleepDays(log: readonly Entry[], start: number, end: number, now = Date.now()): SleepDay[] {
  const days: SleepDay[] = [];
  for (let d = start; d < end; d = addDays(d, 1)) days.push({ day: d, napSec: 0, nightSec: 0, naps: 0, longestSec: 0 });
  const at = (t: number) => days.find((d) => t >= d.day && t < addDays(d.day, 1));
  for (const e of log) {
    if (!isSleep(e)) continue;
    const to = e.at + elapsed(e, now) * 1000;
    if (to <= start) {
      if (e.at < start - DAY) break;
      continue;
    }
    if (e.at >= end) continue;
    const night = isNightSleep(e);
    const first = at(e.at);
    if (first && !night) first.naps++;
    if (first) first.longestSec = Math.max(first.longestSec, (to - e.at) / 1000);
    // Split at midnight, so a night's sleep is counted on each day it touched.
    for (let t = Math.max(e.at, start); t < Math.min(to, end);) {
      const day = at(t);
      const next = Math.min(addDays(startOfDay(t), 1), to, end);
      if (day) {
        if (night) day.nightSec += (next - t) / 1000;
        else day.napSec += (next - t) / 1000;
      }
      t = next;
    }
  }
  return days;
}

/** The sleeps that touched [start, end), newest first: those `sleepDays` counts time from, including one that began
 * the night before (only its part after `start` is counted). */
export function sleepsOn(log: readonly Entry[], start: number, end: number, now = Date.now()): EventEntry[] {
  const out: EventEntry[] = [];
  for (const e of log) {
    if (!isSleep(e)) continue;
    if (e.at + elapsed(e, now) * 1000 <= start) {
      if (e.at < start - DAY) break;
      continue;
    }
    if (e.at < end) out.push(e);
  }
  return out;
}

export type SleepTotals = {
  totalSec: number;
  napSec: number;
  nightSec: number;
  naps: number;
  sleeps: number;
  longestSec: number;
};

/** The longest sleep that started in [start, end) (a running one so far), with when it started; null if none. */
export function longestSleep(
  log: readonly Entry[],
  start: number,
  end: number,
  now = Date.now(),
): { at: number; sec: number } | null {
  let best: { at: number; sec: number } | null = null;
  for (const e of log) {
    if (e.at < start) break;
    if (!isSleep(e) || e.at >= end) continue;
    const sec = elapsed(e, now);
    if (!best || sec > best.sec) best = { at: e.at, sec };
  }
  return best;
}

export function sleepTotals(log: readonly Entry[], start: number, end: number, now = Date.now()): SleepTotals {
  const days = sleepDays(log, start, end, now);
  let sleeps = 0;
  for (const e of log) if (isSleep(e) && e.at >= start && e.at < end) sleeps++;
  return {
    napSec: days.reduce((t, d) => t + d.napSec, 0),
    nightSec: days.reduce((t, d) => t + d.nightSec, 0),
    totalSec: days.reduce((t, d) => t + d.napSec + d.nightSec, 0),
    naps: days.reduce((t, d) => t + d.naps, 0),
    sleeps,
    longestSec: Math.max(0, ...days.map((d) => d.longestSec)),
  };
}

// MARK: Wake windows and the next nap

/** How many days of sleep the predictions look back on, and how much they need. */
export const LOOK_BACK_DAYS = 7;
const MIN_WINDOWS = 4;

const quantile = (sorted: number[], q: number) => {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (i - lo);
};
const median = (xs: number[]) =>
  xs.length
    ? quantile(
        [...xs].sort((a, b) => a - b),
        0.5,
      )
    : null;

/** Daytime wake windows (minutes awake between a sleep ending by day and the next one starting), last 7 days. */
export const wakeWindows = (log: readonly Entry[], now = Date.now()): number[] =>
  wakeWindowsIn(log, now - LOOK_BACK_DAYS * DAY, now);

/** Daytime wake windows, in minutes, that began (the baby woke) in [from, to). History's Sleep averages these. */
export function wakeWindowsIn(log: readonly Entry[], from: number, to: number): number[] {
  const sleeps = finishedSleeps(log, from);
  const out: number[] = [];
  for (let i = 1; i < sleeps.length; i++) {
    const woke = sleeps[i - 1].end;
    if (woke >= to) break;
    const gap = sleeps[i].start - woke;
    // Only the day's windows: a night waking isn't a wake window, and a gap of hours is a missing entry.
    // Nor is the evening before bedtime: that one ends in night sleep, not a nap.
    if (isNight(woke) || sleeps[i].night || gap < 15 * MIN || gap > 6 * HOUR) continue;
    out.push(gap / MIN);
  }
  return out;
}

export type NapGuess = {
  /** The likely window for the next sleep, from the baby's own recent wake windows. */
  from: number;
  to: number;
  /** The typical wake window it came from, in minutes (25th to 75th percentile). */
  shortMin: number;
  longMin: number;
  /** How many wake windows it's based on, over the last LOOK_BACK_DAYS days. */
  windows: number;
};

/** The next nap, if the baby is awake by day and there are enough recent wake windows to go on. */
export function nextNap(log: readonly Entry[], now = Date.now()): NapGuess | null {
  if (runningSleep(log)) return null;
  const woke = lastWake(log);
  if (woke === null || now - woke > 6 * HOUR || isNight(woke)) return null;
  const windows = wakeWindows(log, now).sort((a, b) => a - b);
  if (windows.length < MIN_WINDOWS) return null;
  const shortMin = quantile(windows, 0.25);
  const longMin = quantile(windows, 0.75);
  const from = woke + shortMin * MIN;
  const to = woke + longMin * MIN;
  // By evening it's bedtime, not a nap.
  if (isNight(from)) return null;
  return { from, to, shortMin, longMin, windows: windows.length };
}

// MARK: The baby's own day, and the plan

/** Minutes since midnight. */
export type ClockTime = number;
const minutesOf = (t: number) => (t - startOfDay(t)) / MIN;

export type TypicalDay = {
  /** When night sleep ended (the morning wake-up), median, or null with too little to go on. */
  wakeUp: ClockTime | null;
  /** When night sleep started, median. */
  bedtime: ClockTime | null;
  /** Naps a day, median over days with any sleep logged. */
  naps: number | null;
  /** Median nap length, minutes. */
  napMin: number | null;
};

export function typicalDay(log: readonly Entry[], now = Date.now()): TypicalDay {
  const since = startOfDay(now) - LOOK_BACK_DAYS * DAY;
  const sleeps = finishedSleeps(log, since);
  const wakes: number[] = [];
  const beds: number[] = [];
  const napLengths: number[] = [];
  // Night sleeps grouped by the evening they belong to (after midnight counts as the evening before), so a night
  // waking and back to sleep doesn't add a second bedtime or an early wake-up.
  const nights = new Map<number, { bed: number; woke: number }>();
  for (const s of sleeps) {
    if (s.night) {
      const evening = startOfDay(s.start - 12 * HOUR);
      const n = nights.get(evening);
      if (!n) nights.set(evening, { bed: s.start, woke: s.end });
      else {
        n.bed = Math.min(n.bed, s.start);
        n.woke = Math.max(n.woke, s.end);
      }
    } else napLengths.push((s.end - s.start) / MIN);
  }
  for (const n of nights.values()) {
    if (minuteOfDay(n.bed) >= nightHours().from) beds.push(minutesOf(n.bed));
    const h = hourOf(n.woke);
    if (h >= 4 && h < 11) wakes.push(minutesOf(n.woke));
  }
  const days = sleepDays(log, startOfDay(now) - LOOK_BACK_DAYS * DAY, startOfDay(now), now).filter(
    (d) => d.napSec + d.nightSec > 0,
  );
  const enough = (xs: unknown[]) => xs.length >= 3;
  return {
    wakeUp: enough(wakes) ? median(wakes) : null,
    bedtime: enough(beds) ? median(beds) : null,
    naps: enough(days) ? Math.round(median(days.map((d) => d.naps))!) : null,
    napMin: enough(napLengths) ? median(napLengths) : null,
  };
}

/** What the parent set; anything left null comes from the baby's own sleep. */
export type SleepTargets = {
  wakeUp: ClockTime | null;
  bedtime: ClockTime | null;
  naps: number | null;
};

export type PlanBlock = { kind: 'wake' | 'nap' | 'bed'; start: ClockTime; end: ClockTime };
export type SleepPlan = {
  wakeUp: ClockTime;
  bedtime: ClockTime;
  naps: number;
  napMin: number;
  /** Each wake window of the day, minutes. */
  windowMin: number;
  blocks: PlanBlock[];
  /** Where each number came from: the parent's target or the baby's own last 7 days. */
  from: {
    wakeUp: 'target' | 'baby';
    bedtime: 'target' | 'baby';
    naps: 'target' | 'baby';
    napMin: 'baby' | 'none';
  };
};

/**
 * A day laid out from the wake-up, bedtime and nap count, with even wake windows between them. Null until both
 * times and the nap count are known (set, or seen in the log). Nap length comes from the baby's own naps, or an
 * hour when there are none to go on.
 */
export function sleepPlan(targets: SleepTargets, typical: TypicalDay): SleepPlan | null {
  const wakeUp = targets.wakeUp ?? typical.wakeUp;
  const bedtime = targets.bedtime ?? typical.bedtime;
  const naps = targets.naps ?? typical.naps;
  if (wakeUp === null || bedtime === null || naps === null || bedtime <= wakeUp) return null;
  const napMin = typical.napMin ?? 60;
  const day = bedtime - wakeUp;
  const windowMin = (day - naps * napMin) / (naps + 1);
  if (windowMin < 15) return null;
  const blocks: PlanBlock[] = [];
  let t = wakeUp;
  for (let i = 0; i < naps; i++) {
    blocks.push({ kind: 'wake', start: t, end: t + windowMin });
    t += windowMin;
    blocks.push({ kind: 'nap', start: t, end: t + napMin });
    t += napMin;
  }
  blocks.push({ kind: 'wake', start: t, end: bedtime });
  blocks.push({ kind: 'bed', start: bedtime, end: bedtime });
  return {
    wakeUp,
    bedtime,
    naps,
    napMin,
    windowMin,
    blocks,
    from: {
      wakeUp: targets.wakeUp !== null ? 'target' : 'baby',
      bedtime: targets.bedtime !== null ? 'target' : 'baby',
      naps: targets.naps !== null ? 'target' : 'baby',
      napMin: typical.napMin !== null ? 'baby' : 'none',
    },
  };
}

/** "7:30 AM" or "07:30" for minutes since midnight (past 24:00 wraps to the next morning). */
export function clockTime(m: ClockTime) {
  const d = new Date(2000, 0, 1, 0, Math.round(m) % (24 * 60));
  return d.toLocaleTimeString([], clockOptions());
}
