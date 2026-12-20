// What the widgets show, computed from the log. Times are epoch ms here; ios.ts converts them
// for Swift (targets/widget/WidgetSnapshot.swift).
import { lastSide, nextStartSide, runningSegment, runs, type SideRun } from '../data/model';
import {
  activeFeed,
  dayCounts,
  lastEvent,
  lastFinishedFeed,
  lastPee,
  lastPoop,
  onDay,
  runningEvent,
  startOfDay,
  toiletRow,
} from '../data/queries';
import { bottleUseBy } from '../data/milk';
import type { BottleContents, Entry, Side } from '../data/schema';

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
  /** What the last bottle held, so the watch's Bottle starts from it. */
  lastBottleContents: BottleContents | null;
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
  /** Potty training: the pee and poop buttons log a trip to the potty, and the strip says since pee. */
  potty: boolean;
  /** Where the last pee was, for "At 3:10 PM · in the potty". */
  lastPeeWhere: 'potty' | 'accident' | 'diaper' | null;
  /** When the running sleep began, or when the last one ended (`sleepEnd`), for the watch's Sleep page. */
  sleepStart: number | null;
  sleepEnd: number | null;
  /** The running pumping session, for its Live Activity on iPhone. */
  pumping: { id: string; at: number } | null;
  /** The running tummy time and timed bottle, for the Lock Screen (a bottle with when it's good until). */
  tummyStart: number | null;
  bottle: { id: string; at: number; useBy: number | null } | null;
};

export function makeWidgetState(log: Entry[], now = Date.now()): WidgetState {
  // The widgets follow Today's toilet row: in the potty, while the potty is its big tile.
  const row = toiletRow(log, now);
  const toilet = row.training && row.lead === 'potty' ? 'potty' : 'diaper';
  const day = startOfDay(now);
  const feed = lastFinishedFeed(log);
  const bottle = lastEvent(log, 'bottle');
  const counts = dayCounts(onDay(log, day));
  const active = activeFeed(log);
  const pee = lastPee(log);
  const sleep = runningEvent(log, 'sleep');
  const pump = runningEvent(log, 'pump');
  const tummy = runningEvent(log, 'tummyTime');
  const timedBottle = runningEvent(log, 'bottle');
  const slept = sleep ? null : lastEvent(log, 'sleep');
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
    lastBottleContents: bottle?.contents ?? null,
    lastPee: pee?.at ?? null,
    lastPoop: lastPoop(log)?.at ?? null,
    lastPump: lastEvent(log, 'pump')?.at ?? null,
    todayFeeds: counts.feeds,
    todayPee: counts.pee,
    todayPoop: counts.poop,
    nursing,
    nursingStart: active?.at ?? null,
    potty: toilet === 'potty',
    lastPeeWhere: !pee ? null : pee.kind === 'diaper' ? 'diaper' : pee.outcome === 'accident' ? 'accident' : 'potty',
    sleepStart: sleep?.at ?? null,
    sleepEnd: slept && slept.durationSeconds !== null ? slept.at + slept.durationSeconds * 1000 : null,
    pumping: pump ? { id: pump.id, at: pump.at } : null,
    tummyStart: tummy?.at ?? null,
    bottle: timedBottle ? { id: timedBottle.id, at: timedBottle.at, useBy: bottleUseBy(timedBottle) } : null,
  };
}

/** When the baby last ate, by breast or bottle. A bottle counts but never changes the next side. */
export function lastFedAt(s: WidgetState) {
  if (s.lastBottle !== null && s.lastBottle > (s.lastFeedStart ?? 0)) return s.lastBottle;
  return s.lastFeedStart;
}

/** "At 3:10 PM · in the potty": the strip's note while potty training. */
export function peeNote(s: WidgetState, time: (ms: number) => string) {
  if (s.lastPee === null) return 'No pee yet';
  const where = s.lastPeeWhere === 'diaper' ? 'diaper' : s.lastPeeWhere === 'accident' ? 'accident' : 'in the potty';
  return `At ${time(s.lastPee)}, ${where}`;
}

/** The last diaper, as Today's strip has it: when, which kind, and the other kind's time when it differs. */
export function lastDiaper(s: WidgetState): { at: number; kind: 'pee' | 'poop' | 'both'; other: number | null } | null {
  const { lastPee: pee, lastPoop: poop } = s;
  if (pee === null && poop === null) return null;
  if (pee === poop) return { at: pee!, kind: 'both', other: null };
  if (poop === null || (pee !== null && pee > poop)) return { at: pee!, kind: 'pee', other: poop };
  return { at: poop, kind: 'poop', other: pee };
}
