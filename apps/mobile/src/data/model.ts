// What an entry means: running or done, which side is next, how long. Pure functions, no UI.
import type { DiaperEntry, Entry, EventEntry, EventKind, FeedEntry, Segment, Side } from './schema';

export const other = (side: Side): Side => (side === 'left' ? 'right' : 'left');
export const sideName = (side: Side) => (side === 'left' ? 'Left' : 'Right');

export const isFeed = (e: Entry): e is FeedEntry => e.kind === 'feed';
export const isDiaper = (e: Entry): e is DiaperEntry => e.kind === 'diaper';
export const isEvent = (e: Entry): e is EventEntry => e.kind !== 'feed' && e.kind !== 'diaper';
export const isKind = <K extends EventKind>(e: Entry, kind: K): e is EventEntry & { kind: K } => e.kind === kind;

// MARK: Nursing

const segmentSeconds = (s: Segment, now: number) => Math.max(0, ((s.end ?? now) - s.start) / 1000);

export const feedIsActive = (f: FeedEntry) => f.endAt === null;
export const runningSegment = (f: FeedEntry) => (feedIsActive(f) ? f.segments.find((s) => s.end === null) : undefined);
export const runningSide = (f: FeedEntry) => runningSegment(f)?.side ?? null;
export const isPaused = (f: FeedEntry) => feedIsActive(f) && !runningSegment(f);
export const firstSide = (f: FeedEntry) => f.segments[0]?.side ?? null;
export const lastSide = (f: FeedEntry) => f.segments.at(-1)?.side ?? null;

/** What a running feed is called everywhere Sprig shows one (Today, the Log, widgets, the
 * notification, the Live Activity): "Feeding · Left", or "Feeding · paused". The iPhone widget's
 * copy is `feedingLabel` in targets/widget/AccessoryViews.swift. */
export const FEEDING_PAUSED = 'Feeding paused';
export const feedingTitle = (running: Side | null) =>
  running ? `Feeding ${sideName(running).toLowerCase()}` : FEEDING_PAUSED;
export const feedingLabel = (f: FeedEntry) => feedingTitle(runningSide(f));

/** Where the next feed should start: the side picked after Done, if one was; otherwise the side this one finished
 * on, since that side usually got the shorter turn. A feed on one side only hands the next feed to the other side. */
export function nextStartSide(f: FeedEntry | undefined): Side {
  if (f?.nextSide) return f.nextSide;
  return leftOffSide(f);
}

/** The side the next feed starts on by the rule alone, without a pick: where this one left off. */
export function leftOffSide(f: FeedEntry | undefined): Side {
  const last = f && lastSide(f);
  if (!last) return 'left';
  return f.segments.every((s) => s.side === last) ? other(last) : last;
}

export function sideSeconds(f: FeedEntry, side: Side, now = Date.now()) {
  return f.segments.filter((s) => s.side === side).reduce((t, s) => t + segmentSeconds(s, now), 0);
}

export const totalSeconds = (f: FeedEntry, now = Date.now()) =>
  sideSeconds(f, 'left', now) + sideSeconds(f, 'right', now);

export type SideRun = { side: Side; seconds: number };

/** The sides in the order they were fed, with back-to-back turns on one side merged. */
export function runs(f: FeedEntry, now = Date.now()): SideRun[] {
  const out: SideRun[] = [];
  for (const s of f.segments) {
    const last = out.at(-1);
    if (last && last.side === s.side) last.seconds += segmentSeconds(s, now);
    else out.push({ side: s.side, seconds: segmentSeconds(s, now) });
  }
  return out;
}

// MARK: Diapers

/** A dry diaper is neither pee nor poop (both cells false): a change with nothing in it. */
export type DiaperKind = 'pee' | 'poop' | 'both' | 'dry';
export const DIAPER_KINDS: DiaperKind[] = ['pee', 'poop', 'both', 'dry'];
export const diaperKind = (d: { pee: boolean; poop: boolean }): DiaperKind =>
  d.pee && d.poop ? 'both' : d.poop ? 'poop' : d.pee ? 'pee' : 'dry';
export const hasPee = (k: DiaperKind) => k === 'pee' || k === 'both';
export const hasPoop = (k: DiaperKind) => k === 'poop' || k === 'both';
export const diaperTitle = (k: DiaperKind) =>
  k === 'both' ? 'Pee + poop' : k === 'pee' ? 'Pee' : k === 'poop' ? 'Poop' : 'Dry';
export const diaperShortTitle = (k: DiaperKind) => (k === 'both' ? 'Both' : diaperTitle(k));

// MARK: Events

/** Tummy time, sleep or a bottle with its timer still going. A running bottle has no amount yet. */
export function eventIsRunning(e: EventEntry) {
  if (e.kind === 'tummyTime' || e.kind === 'sleep') return e.durationSeconds === null;
  if (e.kind === 'bottle') return e.amountML === null;
  // A pumping timer: started, with nothing pumped or timed yet. Done on Today asks how much.
  if (e.kind === 'pump') return e.durationSeconds === null && e.leftML === null && e.rightML === null;
  return false;
}

/** Kinds timed with Start and Stop, whose entry has no length until it stops. */
export const TIMER_KINDS = ['tummyTime', 'sleep', 'bottle'] as const;

/** How long a tummy time, sleep or timed bottle lasted, or has lasted so far, in seconds. */
export const elapsed = (e: EventEntry, now = Date.now()) => e.durationSeconds ?? Math.max(0, (now - e.at) / 1000);

/** 38 °C (100.4 °F) or higher is a fever for a baby. */
export const isFever = (e: EventEntry) => (e.temperatureC ?? 0) >= 38;

export const pumpedML = (e: EventEntry) => (e.leftML ?? 0) + (e.rightML ?? 0);

/** A bottle that was fed (not one still being timed) counts as a feed everywhere. */
export const isFinishedBottle = (e: Entry) => e.kind === 'bottle' && !eventIsRunning(e);

/** When an entry ended, for entries with a length. */
export function endOf(e: Entry): number | null {
  if (isFeed(e)) return e.endAt;
  if (isEvent(e) && e.durationSeconds !== null) return e.at + e.durationSeconds * 1000;
  return null;
}
