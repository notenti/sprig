// Questions Today, the editors, the widgets and the Tracker ask of the log. Pure: they take the
// newest-first entries list, so they work the same in the app and in the widget task.
import { eventIsRunning, feedIsActive, isDiaper, isEvent, isFeed, isFinishedBottle, nextStartSide } from './model';
import type { DiaperEntry, Entry, EventEntry, EventKind, FeedEntry, Side } from './schema';

export const startOfDay = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
export const addDays = (day: number, n: number) => {
  const d = new Date(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime();
};

export const activeFeed = (log: Entry[]) => log.find((e): e is FeedEntry => isFeed(e) && feedIsActive(e));
export const lastFinishedFeed = (log: Entry[]) => log.find((e): e is FeedEntry => isFeed(e) && !feedIsActive(e));

/** The side to offer first: where the last finished feed ended. Bottles never change it. */
export const suggestedSide = (log: Entry[]): Side => nextStartSide(lastFinishedFeed(log));

/** The latest finished entry of a kind; a timer still going isn't "last". */
export const lastEvent = (log: Entry[], kind: EventKind) =>
  log.find((e): e is EventEntry => e.kind === kind && !eventIsRunning(e as EventEntry));

export const runningEvent = (log: Entry[], kind: EventKind) =>
  log.find((e): e is EventEntry => e.kind === kind && eventIsRunning(e as EventEntry));

export const lastDiaper = (log: Entry[]) => log.find(isDiaper);
/** A pee or poop, in a diaper or the potty (an accident counts too): what "since pee" measures. */
const withPee = (e: Entry) => (isDiaper(e) || e.kind === 'potty') && (e as DiaperEntry | EventEntry).pee;
const withPoop = (e: Entry) => (isDiaper(e) || e.kind === 'potty') && (e as DiaperEntry | EventEntry).poop;
export const lastPee = (log: Entry[]) => log.find(withPee);
export const lastPoop = (log: Entry[]) => log.find(withPoop);

/** Entries that started on the day starting at `day` (local midnight). */
export function onDay(log: Entry[], day: number): Entry[] {
  const end = addDays(day, 1);
  const out: Entry[] = [];
  for (const e of log) {
    if (e.at >= end) continue;
    if (e.at < day) break;
    out.push(e);
  }
  return out;
}

export type DayCounts = { feeds: number; pee: number; poop: number };

/** Feeds count nursing and fed bottles together; a running bottle isn't a feed yet. */
export function dayCounts(entries: Entry[]): DayCounts {
  const c = { feeds: 0, pee: 0, poop: 0 };
  for (const e of entries) {
    if (isFeed(e) || isFinishedBottle(e)) c.feeds++;
    else if (isDiaper(e)) {
      if (e.pee) c.pee++;
      if (e.poop) c.poop++;
    }
  }
  return c;
}

/** Foods given before, newest first, one per food (a solids entry can list several). */
export function recentFoods(log: Entry[], limit = 8): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of log) {
    if (!isEvent(e) || e.kind !== 'solids') continue;
    for (const food of splitFoods(e.foods)) {
      const key = food.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(food);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/** "Avocado, banana" → ["Avocado", "banana"]. */
export const splitFoods = (foods: string) =>
  foods
    .split(/[,;\n]/)
    .map((f) => f.trim())
    .filter(Boolean);

/** Medicines given before, newest first, one per name. */
export function recentMedicines(log: Entry[], limit = 5): EventEntry[] {
  const seen = new Set<string>();
  const out: EventEntry[] = [];
  for (const e of log) {
    if (!isEvent(e) || e.kind !== 'medicine' || !e.name) continue;
    const key = e.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
    if (out.length >= limit) break;
  }
  return out;
}

/** The kinds Today can show a row for. Bottles live in the Feed section, so they are never a row of their own. */
export const TODAY_OPTIONAL_KINDS: EventKind[] = ['sleep', 'pump', 'tummyTime', 'solids', 'potty', 'bath', 'medicine', 'temperature', 'growth'];
const RECENT_DAYS = 7;

/**
 * Today's optional rows: sleep always, and any other kind logged in the last week or still running.
 * A row appears the first time something is logged from the + menu and goes after a quiet week.
 */
export function todayRows(log: Entry[], now: number): EventKind[] {
  const cutoff = now - RECENT_DAYS * 86_400_000;
  const shown = new Set<EventKind>(['sleep']);
  for (const e of log) {
    // Newest first: everything after the cutoff has been seen.
    if (e.at < cutoff) break;
    if (TODAY_OPTIONAL_KINDS.includes(e.kind as EventKind)) shown.add(e.kind as EventKind);
  }
  for (const k of TODAY_OPTIONAL_KINDS) if (runningEvent(log, k)) shown.add(k);
  return TODAY_OPTIONAL_KINDS.filter((k) => shown.has(k));
}
