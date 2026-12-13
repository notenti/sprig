// What the widgets show, computed from the log. Times are epoch ms here; ios.ts converts them
// for Swift (targets/widget/WidgetSnapshot.swift).
import { lastSide, nextStartSide, runningSegment, runs, type SideRun } from '../data/model';
import { activeFeed, dayCounts, lastEvent, lastFinishedFeed, lastPee, lastPoop, onDay, startOfDay } from '../data/queries';
import type { Entry, Side } from '../data/schema';

export type Nursing = {
  runningSide: Side | null;
  runningSince: number | null;
  /** Seconds on each side, not counting the running turn. */
  leftBefore: number;
  rightBefore: number;
  lastSide: Side | null;
};

export type WidgetState = {
  day: number;
  nextSide: Side;
  lastFeedStart: number | null;
  lastFeedSide: Side | null;
  lastFeedRuns: SideRun[] | null;
  lastBottle: number | null;
  lastBottleML: number | null;
  lastPee: number | null;
  lastPoop: number | null;
  /** The last pumping session, for the Lock Screen (shown only while it's recent). */
  lastPump: number | null;
  todayFeeds: number;
  todayPee: number;
  todayPoop: number;
  nursing: Nursing | null;
  /** When the running feed began. */
  nursingStart: number | null;
};

export function makeWidgetState(log: Entry[], now = Date.now()): WidgetState {
  const day = startOfDay(now);
  const feed = lastFinishedFeed(log);
  const bottle = lastEvent(log, 'bottle');
  const counts = dayCounts(onDay(log, day));
  const active = activeFeed(log);
  let nursing: Nursing | null = null;
  if (active) {
    const running = runningSegment(active);
    let left = 0;
    let right = 0;
    for (const s of active.segments) {
      if (s.end === null) continue;
      if (s.side === 'left') left += (s.end - s.start) / 1000;
      else right += (s.end - s.start) / 1000;
    }
    nursing = {
      runningSide: running?.side ?? null,
      runningSince: running?.start ?? null,
      leftBefore: left,
      rightBefore: right,
      lastSide: lastSide(active),
    };
  }
  return {
    day,
    nextSide: nextStartSide(feed),
    lastFeedStart: feed?.at ?? null,
    lastFeedSide: feed ? lastSide(feed) : null,
    lastFeedRuns: feed ? runs(feed) : null,
    lastBottle: bottle?.at ?? null,
    lastBottleML: bottle?.amountML ?? null,
    lastPee: lastPee(log)?.at ?? null,
    lastPoop: lastPoop(log)?.at ?? null,
    lastPump: lastEvent(log, 'pump')?.at ?? null,
    todayFeeds: counts.feeds,
    todayPee: counts.pee,
    todayPoop: counts.poop,
    nursing,
    nursingStart: active?.at ?? null,
  };
}

/** When the baby last ate, by breast or bottle. A bottle counts but never changes the next side. */
export function lastFedAt(s: WidgetState) {
  if (s.lastBottle !== null && s.lastBottle > (s.lastFeedStart ?? 0)) return s.lastBottle;
  return s.lastFeedStart;
}

/** The last diaper, as Today's strip has it: when, which kind, and the other kind's time when it differs. */
export function lastDiaper(s: WidgetState): { at: number; kind: 'pee' | 'poop' | 'both'; other: number | null } | null {
  const { lastPee: pee, lastPoop: poop } = s;
  if (pee === null && poop === null) return null;
  if (pee === poop) return { at: pee!, kind: 'both', other: null };
  if (poop === null || (pee !== null && pee > poop)) return { at: pee!, kind: 'pee', other: poop };
  return { at: poop, kind: 'poop', other: pee };
}
