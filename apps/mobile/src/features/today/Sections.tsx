// How long since the last feed and the last diaper, for Today's Feed and Diaper headings.
import { duration, since, sinceFigure, time } from '../../data/format';
import { volume } from '../../data/units';
import { runs, sideName, totalSeconds } from '../../data/model';
import type { DiaperEntry, EventEntry, FeedEntry } from '../../data/schema';
import { entryTime } from '../../data/zone';

/** A heading's figure: "1h 32m" then its word ("ago", "awake"). `n` tells the figure which way to roll. */
export type Since = { value: string; n: number; word: string };

const figure = (at: number, now: number, word = 'ago'): Since => ({ value: sinceFigure(at, now), n: now - at, word });

/**
 * Feed's heading: how long since the last feed or bottle (a bottle counts as a feed), and under it when that was (or,
 * with the feed reminder on, when the next is due) and what it was: "At 8:18 AM · 26m, left then right". While one
 * runs, Done has the figure's place and the line says when it began: "Started 9:48 AM · 1h 30m after the last feed".
 */
export function feedSince(p: {
  lastFeed: FeedEntry | undefined;
  lastBottle: EventEntry | undefined;
  running: FeedEntry | EventEntry | undefined;
  dueAt: number | null;
  now: number;
}): { since: Since | null; line: string } {
  const { lastFeed, now } = p;
  // The feed or bottle before this one (a running bottle is also the latest bottle, so not that one).
  const bottle = p.lastBottle && p.lastBottle.id !== p.running?.id ? p.lastBottle : undefined;
  if (p.running) {
    const prev = Math.max(lastFeed?.at ?? 0, bottle?.at ?? 0);
    const at = p.running.at;
    return {
      since: null,
      line:
        prev > 0 && prev < at ? `Started ${time(at)} · ${since(prev, at)} after the last feed` : `Started ${time(at)}`,
    };
  }
  const bottleIsLatest = !!bottle && bottle.at > (lastFeed?.at ?? 0);
  const latest: FeedEntry | EventEntry | undefined = bottleIsLatest ? bottle : lastFeed;
  if (!latest) return { since: null, line: 'No feeds yet' };
  const what = bottleIsLatest
    ? bottle.amountML !== null
      ? `a ${volume(bottle.amountML)} bottle`
      : 'a bottle'
    : feedWhat(lastFeed!, now);
  const when = p.dueAt
    ? `${p.dueAt > now ? 'Due by' : 'Was due'} ${time(p.dueAt)} · last one ${what}`
    : `At ${entryTime(latest)} · ${what}`;
  return { since: figure(latest.at, now), line: when };
}

/** "26m, left then right", "12m, left only". */
function feedWhat(feed: FeedEntry, now: number) {
  const sides = runs(feed, now).map((r) => sideName(r.side).toLowerCase());
  return `${duration(totalSeconds(feed, now))}, ${sides.length === 1 ? `${sides[0]} only` : sides.join(' then ')}`;
}

/**
 * Diaper's heading: how long since the last change, pee or poop, and under it what it was and how long since the
 * other: "At 3:10 PM · pee and poop", "Pee at 3:10 PM · poop 5h ago". While potty training: since the last pee (in
 * the potty, an accident or a diaper), which is when to offer the potty next: "At 3:10 PM · in the potty".
 */
export function diaperSince(p: {
  pee: EventEntry | DiaperEntry | undefined;
  poop: EventEntry | DiaperEntry | undefined;
  training: boolean;
  now: number;
}): { since: Since | null; line: string } {
  const { pee, poop, now } = p;
  if (p.training) {
    if (!pee) return { since: null, line: 'No pee yet' };
    const where = pee.kind === 'diaper' ? 'diaper' : pee.outcome === 'accident' ? 'accident' : 'in the potty';
    return { since: figure(pee.at, now, 'since pee'), line: `At ${entryTime(pee)} · ${where}` };
  }
  if (!pee && !poop) return { since: null, line: 'No diaper yet' };
  const latest = !poop || (pee && pee.at >= poop.at) ? pee! : poop;
  const line =
    pee && poop && pee.at === poop.at
      ? `At ${entryTime(latest)} · pee and poop`
      : !pee || !poop
        ? `${pee ? 'Pee' : 'Poop'} at ${entryTime(latest)} · no ${pee ? 'poop' : 'pee'} yet`
        : pee.at > poop.at
          ? `Pee at ${entryTime(pee)} · poop ${ago(poop.at, now)}`
          : `Poop at ${entryTime(poop)} · pee ${ago(pee.at, now)}`;
  return { since: figure(latest.at, now), line };
}

const ago = (at: number, now: number) => `${since(at, now)} ago`;
