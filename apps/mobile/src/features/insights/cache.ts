// Totals and charts worked out once per log and range, so going back to a range the Log has shown is free. Kept per
// log array: any change to the log is a new array, and the old one's results go with it.
import type { Entry } from '../../data/schema';
import type { Interval } from './stats';

const MAX = 24;
const store = new WeakMap<readonly Entry[], Map<string, unknown>>();

/** `make()` once for this log, `what` and range; a range still going is worked out again as `now` moves on. */
export function remember<T>(log: readonly Entry[], what: string, interval: Interval, now: number, make: () => T): T {
  let map = store.get(log);
  if (!map) store.set(log, (map = new Map()));
  const key = `${what}:${interval.start}:${interval.end}:${interval.end > now ? now : ''}`;
  if (map.has(key)) return map.get(key) as T;
  const value = make();
  if (map.size >= MAX) map.delete(map.keys().next().value!);
  map.set(key, value);
  return value;
}
