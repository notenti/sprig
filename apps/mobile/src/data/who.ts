// Who did what (History's Range, opt-in): night feeds and diaper changes in a range, by who logged them. Counts only.
// Who logged an entry is its `loggedBy` (a household member's account) or `loggedByName` (a caregiver's link); an
// entry from before either existed, or from a phone that wasn't signed in, has neither and counts as not recorded.
import { isDiaper, isFeed, isFinishedBottle } from './model';
import type { Entry } from './schema';
import { isNight } from './sleep';

export type WhoCounts = { nightFeeds: number; diapers: number };
export type WhoRow = WhoCounts & { who: string };

/**
 * One row per person with something in the range, You first, then the other members ("Partner", numbered if there's
 * more than one) and caregivers by name, each by most done; then what nobody was recorded for, if any. Feeds count
 * nursing and fed bottles together, as Today does; a night feed starts between 7 pm and 6 am (sleep.ts's night, as History's The nights).
 */
export function whoDidWhat(
  log: readonly Entry[],
  start: number,
  end: number,
  me: string | null,
  names: Readonly<Record<string, string>> = {},
): { rows: WhoRow[]; unrecorded: WhoCounts } {
  const byKey = new Map<string, WhoCounts>();
  const unrecorded: WhoCounts = { nightFeeds: 0, diapers: 0 };
  const others: string[] = [];
  for (const e of log) {
    if (e.at < start || e.at >= end) continue;
    const nightFeed = (isFeed(e) || isFinishedBottle(e)) && isNight(e.at);
    if (!nightFeed && !isDiaper(e)) continue;
    const key = e.loggedByName ? `name:${e.loggedByName}` : e.loggedBy ? `user:${e.loggedBy}` : null;
    const c = key ? (byKey.get(key) ?? { nightFeeds: 0, diapers: 0 }) : unrecorded;
    if (nightFeed) c.nightFeeds++;
    else c.diapers++;
    if (key && !byKey.has(key)) {
      byKey.set(key, c);
      if (key.startsWith('user:') && key !== `user:${me}`) others.push(key);
    }
  }
  const label = (key: string) => {
    if (key === `user:${me}`) return 'You';
    if (key.startsWith('name:')) return key.slice(5);
    const named = names[key.slice(5)];
    if (named) return named;
    return others.length > 1 ? `Partner ${others.indexOf(key) + 1}` : 'Partner';
  };
  const rank = (key: string) => (key === `user:${me}` ? 0 : key.startsWith('user:') ? 1 : 2);
  const rows = [...byKey.entries()]
    .sort(([a, x], [b, y]) => rank(a) - rank(b) || y.nightFeeds + y.diapers - (x.nightFeeds + x.diapers))
    .map(([key, c]) => ({ who: label(key), ...c }));
  return { rows, unrecorded };
}
