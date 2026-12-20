// What the Lock Screen shows besides a feed and pumping, which have their own: a timed bottle, a sleep or tummy time,
// one at a time in that order, or between feeds the opt-in Next feed card. iPhone draws it as a Live Activity
// (TimerActivityAttributes, src/widgets/ios.ts) and Android as its ongoing notification (feed.ts).
import { entries } from '../data/log';
import { recentFeeding } from '../data/queries';
import type { Side } from '../data/schema';
import { getSettings, type Reminders } from '../data/settings';
import { feedDue } from '../reminders/schedule';
import { lastFedAt, type WidgetState } from '../widgets/snapshot';

export type LockTimer = {
  kind: 'bottle' | 'sleep' | 'tummyTime' | 'nextFeed';
  /** When it started; for Next feed, when the last feed did. */
  at: number;
  /** The bottle's entry, for Done (it needs an amount, so it opens the app). */
  entryId: string | null;
  /** A bottle's good-until time, or when the next feed is due. */
  until: number | null;
  /** Next feed's side to start, when the baby nurses. */
  side: Side | null;
};

/** Null when Running timers is off, or nothing to show. Next feed only shows with no feed or pumping running. */
export function lockTimer(s: WidgetState, r: Reminders = getSettings().reminders): LockTimer | null {
  if (!r.liveTimers.on) return null;
  if (s.bottle) return { kind: 'bottle', at: s.bottle.at, entryId: s.bottle.id, until: s.bottle.useBy, side: null };
  if (s.sleepStart !== null) return { kind: 'sleep', at: s.sleepStart, entryId: null, until: null, side: null };
  if (s.tummyStart !== null) return { kind: 'tummyTime', at: s.tummyStart, entryId: null, until: null, side: null };
  if (!r.nextFeed.on || s.nursing || s.pumping) return null;
  const fed = lastFedAt(s);
  if (fed === null) return null;
  const log = entries();
  const nursing = recentFeeding(log, Date.now(), getSettings().feeding) !== 'bottles';
  return {
    kind: 'nextFeed',
    at: fed,
    entryId: null,
    until: feedDue(log, r.feed)?.at ?? null,
    side: nursing ? s.nextSide : null,
  };
}
