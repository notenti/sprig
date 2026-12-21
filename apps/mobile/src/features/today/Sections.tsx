// How long since the last feed and the last diaper, for Today's Feed and Diaper headings.
import { capitalize, sinceFigure, since, time } from '../../data/format';
import { runs, sideName, sideSeconds } from '../../data/model';
import type { DiaperEntry, EventEntry, FeedEntry } from '../../data/schema';
import { volume } from '../../data/units';
import { entryTime } from '../../data/zone';
import type { HeadMark } from '../../ui/components';

/** A heading's figure: "1h 32m" then its word ("ago", "awake"). `n` tells the figure which way to roll. */
export type Since = { value: string; n: number; word: string };

/** "5m ago", "2h 4m ago", or "just now" in the first minute (not "just now ago"). */
const sinceAgo = (at: number, now: number) => (now - at < 60_000 ? 'just now' : `${since(at, now)} ago`);

const figure = (at: number, now: number, word = 'ago'): Since => ({ value: sinceFigure(at, now), n: now - at, word });

/**
 * Feed's heading: how long since the last feed or bottle (a bottle counts as a feed), and the short line under the
 * title: when it was and what ("Left then right at 8:49 AM", "90 mL bottle at 8:49 AM"), or, with the feed reminder on,
 * when the next is due. While nursing, the figure is the time so far and the line says when it began; a timed bottle
 * has Done in the figure's place.
 */
export function feedSince(p: {
  lastFeed: FeedEntry | undefined;
  lastBottle: EventEntry | undefined;
  running: FeedEntry | EventEntry | undefined;
  dueAt: number | null;
  now: number;
}): { since: Since | null; line: string; mark: HeadMark } {
  const { lastFeed, now } = p;
  // Nursing: how long it has gone so far, both sides as their tiles show them, paused time left out.
  if (p.running?.kind === 'feed') {
    const sec = Math.floor(sideSeconds(p.running, 'left', now)) + Math.floor(sideSeconds(p.running, 'right', now));
    // Like the other headings ("12m", "1h 4m"), with seconds only in the first minute so it doesn't tick all feed.
    const value = sec < 60 ? `${sec}s` : since(now - sec * 1000, now);
    const side = runs(p.running, now).at(-1)?.side;
    return {
      since: { value, n: sec * 1000, word: 'so far' },
      line: `Started ${time(p.running.at)}`,
      mark: { glyph: 'nursing', hue: side === 'left' ? 'pine' : 'amber', live: true },
    };
  }
  if (p.running)
    return {
      since: null,
      line: `Started ${time(p.running.at)}`,
      mark: { glyph: 'bottle', hue: 'heather', live: true },
    };
  const bottle = p.lastBottle;
  const bottleIsLatest = !!bottle && bottle.at > (lastFeed?.at ?? 0);
  const latest: FeedEntry | EventEntry | undefined = bottleIsLatest ? bottle : lastFeed;
  if (!latest) return { since: null, line: '', mark: { glyph: 'feed' } };
  const what = bottleIsLatest
    ? bottle.amountML !== null
      ? `${volume(bottle.amountML)} bottle`
      : 'bottle'
    : sidesOf(lastFeed!, now);
  const line = p.dueAt
    ? `${p.dueAt > now ? 'Due by' : 'Was due'} ${time(p.dueAt)}`
    : `${capitalize(what)} at ${entryTime(latest)}`;
  // A bottle in its own color; a nursing feed on a wash, as it may have been both sides.
  const mark: HeadMark = bottleIsLatest ? { glyph: 'bottle', hue: 'heather' } : { glyph: 'nursing' };
  return { since: figure(latest.at, now), line, mark };
}

/** "left then right", "left only". */
function sidesOf(feed: FeedEntry, now: number) {
  const sides = runs(feed, now).map((r) => sideName(r.side).toLowerCase());
  // Logged with when alone (Welcome's last feed): no side to name.
  if (!sides.length) return 'nursed';
  // Back and forth more than once reads as both: the line stays short beside Keep feeding.
  return sides.length === 1 ? `${sides[0]} only` : sides.length === 2 ? sides.join(' then ') : 'both sides';
}

/**
 * Diaper's heading: how long since the last change, pee or poop, and under the title what it was and how long since
 * the other: "Pee and poop at 9:33 AM", "Pee at 9:33 AM, poop 5h ago". While potty training: since the last pee (in
 * the potty, an accident or a diaper), which is when to offer the potty next: "Pee at 9:33 AM, in the potty".
 */
export function diaperSince(p: {
  pee: EventEntry | DiaperEntry | undefined;
  poop: EventEntry | DiaperEntry | undefined;
  training: boolean;
  now: number;
}): { since: Since | null; line: string; mark: HeadMark } {
  const { pee, poop, now } = p;
  const none: HeadMark = { glyph: 'diaper' };
  if (p.training) {
    if (!pee) return { since: null, line: '', mark: none };
    const where = pee.kind === 'diaper' ? 'in a diaper' : pee.outcome === 'accident' ? 'an accident' : 'in the potty';
    const mark: HeadMark =
      pee.kind === 'diaper'
        ? { glyph: 'pee', hue: 'rain' }
        : pee.outcome === 'accident'
          ? { glyph: 'accident' }
          : { glyph: 'potty', hue: 'iris' };
    return { since: figure(pee.at, now, 'since pee'), line: `Pee at ${entryTime(pee)}, ${where}`, mark };
  }
  if (!pee && !poop) return { since: null, line: '', mark: none };
  const latest = !poop || (pee && pee.at >= poop.at) ? pee! : poop;
  const line =
    pee && poop && pee.at === poop.at
      ? `Pee and poop at ${entryTime(latest)}`
      : !pee || !poop
        ? `${pee ? 'Pee' : 'Poop'} at ${entryTime(latest)}`
        : pee.at > poop.at
          ? `Pee at ${entryTime(pee)}, poop ${sinceAgo(poop.at, now)}`
          : `Poop at ${entryTime(poop)}, pee ${sinceAgo(pee.at, now)}`;
  const mark: HeadMark =
    pee && poop && pee.at === poop.at
      ? { glyph: 'peeAndPoop', hue: 'rain' }
      : latest === pee
        ? { glyph: 'pee', hue: 'rain' }
        : { glyph: 'poop', hue: 'bark' };
  return { since: figure(latest.at, now), line, mark };
}
