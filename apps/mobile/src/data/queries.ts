// Questions Today, the editors, the widgets and the Tracker ask of the log. Pure: they take the
// newest-first entries list, so they work the same in the app and in the widget task.
import { eventIsRunning, feedIsActive, isDiaper, isEvent, isFeed, isFinishedBottle, nextStartSide } from './model';
import type { DiaperEntry, Entry, EventEntry, EventKind, FeedEntry, Side } from './schema';
import type { Feeding } from './settings';

export const startOfDay = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
export const addDays = (day: number, n: number) => {
  const d = new Date(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime();
};

/** The days (their midnights) with anything logged, counted on the day each entry starts. */
export const loggedDays = (log: Entry[]) => new Set(log.map((e) => startOfDay(e.at)));

export const activeFeed = (log: Entry[]) => log.find((e): e is FeedEntry => isFeed(e) && feedIsActive(e));
export const lastFinishedFeed = (log: Entry[]) => log.find((e): e is FeedEntry => isFeed(e) && !feedIsActive(e));

/** The side to offer first: where the last finished feed ended. Bottles never change it. */
export const suggestedSide = (log: Entry[]): Side => nextStartSide(lastFinishedFeed(log));

/** How far back Today looks to see how the baby is being fed. */
export const FEEDING_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * How the baby has been fed lately, which shapes Today's Feed row: only bottles in the last day make Bottle the big
 * tap; any nursing brings the sides back. With nothing in the last day, it's what the parent said (Welcome's "How are
 * you feeding?"); a parent who said nursing still gets the Bottle tile back once a bottle shows up.
 */
export function recentFeeding(log: Entry[], now: number, said: Feeding): Feeding {
  let nursed = false;
  let bottles = false;
  for (const e of log) {
    if (e.at < now - FEEDING_WINDOW_MS) break;
    if (isFeed(e)) nursed = true;
    else if (e.kind === 'bottle') bottles = true;
    if (nursed && bottles) return 'both';
  }
  if (bottles) return 'bottles';
  if (nursed) return said === 'nursing' ? 'nursing' : 'both';
  return said;
}

/** The latest finished entry of a kind; a timer still going isn't "last". */
export const lastEvent = (log: Entry[], kind: EventKind) =>
  log.find((e): e is EventEntry => e.kind === kind && !eventIsRunning(e));

export const runningEvent = (log: Entry[], kind: EventKind) =>
  log.find((e): e is EventEntry => e.kind === kind && eventIsRunning(e));

/**
 * Whether a finished sleep can run again, the gap since it ended counted as asleep: it was stopped by mistake (Woke
 * up tapped, or a feed or diaper started while the baby slept on, Undo missed). Only the latest sleep, ended by `now`.
 * What was logged since stays as it is. Newest first, as the log is.
 */
export function canResumeSleep(log: Entry[], e: Entry, now: number): e is EventEntry {
  if (e.kind !== 'sleep' || e.durationSeconds === null) return false;
  if (e.at + e.durationSeconds * 1000 > now) return false;
  return log.find((x) => x.kind === 'sleep')?.id === e.id;
}

/** How long after Done a feed can still be kept going: past this, the gap is too long to count as fed. */
export const KEEP_FEEDING_MS = 30 * 60 * 1000;

/**
 * Whether a finished feed can run again (Done tapped by mistake, often while switching sides): the latest nursing
 * feed, ended in the last half hour, with no other feed running. Newest first, as the log is.
 */
export function canResumeFeed(log: Entry[], e: Entry, now: number): e is FeedEntry {
  if (!isFeed(e) || feedIsActive(e) || e.endAt === null || !e.segments.length) return false;
  if (e.endAt > now || now - e.endAt > KEEP_FEEDING_MS) return false;
  if (activeFeed(log)) return false;
  return log.find(isFeed)?.id === e.id;
}

export const lastDiaper = (log: Entry[]) => log.find(isDiaper);
/** A pee or poop, in a diaper or the potty (an accident counts too): what "since pee" measures. */
const withPee = (e: Entry) => (isDiaper(e) || e.kind === 'potty') && e.pee;
const withPoop = (e: Entry) => (isDiaper(e) || e.kind === 'potty') && e.poop;
export const lastPee = (log: Entry[]) => log.find((e): e is DiaperEntry | EventEntry => withPee(e));
export const lastPoop = (log: Entry[]) => log.find((e): e is DiaperEntry | EventEntry => withPoop(e));

/** How long after the last potty entry Today stops offering Accident: training is over, or on pause. */
export const TRAINING_MS = 30 * 24 * 60 * 60 * 1000;

/** Today's toilet row: which act is big (the last diaper change or sit on the potty; an accident never leads), and
 *  whether potty training is on (a potty entry in the last 30 days), which brings Accident. Newest first, as the log is. */
export function toiletRow(
  log: Entry[],
  now = Date.now(),
): { lead: 'diaper' | 'potty'; training: boolean; last: DiaperEntry | EventEntry | undefined } {
  const last = log.find((e): e is DiaperEntry | EventEntry => isDiaper(e) || e.kind === 'potty');
  const lastLead = log.find((e) => isDiaper(e) || (e.kind === 'potty' && e.outcome !== 'accident'));
  const lastPotty = log.find((e) => e.kind === 'potty');
  return {
    lead: lastLead?.kind === 'potty' ? 'potty' : 'diaper',
    training: !!lastPotty && now - lastPotty.at < TRAINING_MS,
    last,
  };
}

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

/** `pee` and `poop` count every pee and poop, in a diaper or the potty, as "since pee" does. `inPotty` counts trips
 * to the potty that came to something; `accidents` counts accidents. */
export type DayCounts = {
  feeds: number;
  pee: number;
  poop: number;
  inPotty: number;
  accidents: number;
};
/** What a Today so far tile counts (sleep is time, not a count: `sleepsOn`). */
export type Counted = keyof DayCounts;
/** What a Today so far tile opens: its own count, or Sleep. */
export type CountedView = Counted | 'sleep';

/** Whether an entry counts toward a Today so far tile. One rule for the count and for the list a tile opens. */
export function countsAs(e: Entry, k: Counted): boolean {
  if (k === 'feeds') return isFeed(e) || isFinishedBottle(e);
  if (!isDiaper(e) && e.kind !== 'potty') return false;
  if (k === 'pee') return e.pee;
  if (k === 'poop') return e.poop;
  if (k === 'accidents') return e.kind === 'potty' && e.outcome === 'accident';
  return e.kind === 'potty' && e.outcome !== 'accident' && (e.pee || e.poop);
}

export function dayCounts(entries: Entry[]): DayCounts {
  const c = { feeds: 0, pee: 0, poop: 0, inPotty: 0, accidents: 0 };
  for (const e of entries) for (const k of Object.keys(c) as Counted[]) if (countsAs(e, k)) c[k]++;
  return c;
}

/** Foods given before, newest first, one per food (a solids entry can list several). */
/** A name for something else, compared without case or outside spaces: "nails" is "Nails ". */
export const otherKey = (name: string) => name.trim().toLowerCase();

/**
 * The names given to something else, the most recently logged first, each once (as last written): "Nails",
 * "Sunscreen". The + sheet lists them so each can be logged, and held onto Today, like a kind of its own.
 */
export function otherNames(log: readonly Entry[], limit = 6): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of log) {
    if (e.kind !== 'other' || !isEvent(e) || !e.name.trim() || seen.has(otherKey(e.name))) continue;
    seen.add(otherKey(e.name));
    out.push(e.name.trim());
    if (out.length === limit) break;
  }
  return out;
}

/** The last time something else of this name was logged. */
export const lastOther = (log: readonly Entry[], name: string) =>
  log.find((e): e is EventEntry => e.kind === 'other' && isEvent(e) && otherKey(e.name) === otherKey(name));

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
