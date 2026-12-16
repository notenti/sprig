// A timer left running: a feed, bottle, sleep or tummy time that has gone on far longer than it
// plausibly does, usually because nobody pressed Done. Today asks about it; the log is never
// changed on its own.
import { activeFeed, runningEvent } from './queries';
import { runningSegment } from './model';
import type { Entry } from './schema';

const MIN = 60_000;
const HOUR = 60 * MIN;

/** How long each timer runs before Today asks. A night's sleep is long, so sleep waits the longest. */
export const LONG_AFTER = {
  feed: 90 * MIN,
  bottle: 45 * MIN,
  tummyTime: 30 * MIN,
  sleep: 14 * HOUR,
} as const;
export type TimerKind = keyof typeof LONG_AFTER;

export type StaleTimer = {
  kind: TimerKind;
  /** The entry's id. */
  id: string;
  startedAt: number;
  /** A nursing feed with no side running: it ended when its last side did, so there's nothing to ask. */
  paused: boolean;
  /** The earliest the timer can have ended: the start of its running turn, or its start. */
  earliestEnd: number;
};

/** The running timer that has gone on too long, if any (the longest-running first). Pure. */
export function staleTimer(log: Entry[], now: number): StaleTimer | null {
  const found: StaleTimer[] = [];
  const feed = activeFeed(log);
  if (feed && now - feed.at > LONG_AFTER.feed) {
    const running = runningSegment(feed);
    found.push({
      kind: 'feed',
      id: feed.id,
      startedAt: feed.at,
      paused: !running,
      earliestEnd: running?.start ?? feed.at,
    });
  }
  for (const kind of ['bottle', 'tummyTime', 'sleep'] as const) {
    const e = runningEvent(log, kind);
    if (e && now - e.at > LONG_AFTER[kind])
      found.push({
        kind,
        id: e.id,
        startedAt: e.at,
        paused: false,
        earliestEnd: e.at,
      });
  }
  return found.sort((a, b) => a.startedAt - b.startedAt)[0] ?? null;
}
