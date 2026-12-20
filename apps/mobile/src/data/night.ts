// The baby's night: when it starts and ends (Tracker.setNightHours writes it), set once for the household in Settings › Baby’s night (store values
// both phones share). A sleep starting in it counts as night sleep, the feed reminder uses its night gap then, and
// History's nights run from its start to its end, and Midnight comes on for it (ui/midnight.ts).
import { useSyncExternalStore } from 'react';
import { clockOptions, range } from './format';
import { VALUES } from './schema';
import { store } from './store';

/** Minutes after midnight. */
export type NightHours = { from: number; until: number };

export const DEFAULT_NIGHT: NightHours = { from: 19 * 60, until: 6 * 60 };

const minutes = (id: string, fallback: number) => {
  const v = store.getValue(id);
  return typeof v === 'number' && v >= 0 && v < 24 * 60 ? v : fallback;
};

let cache: NightHours = DEFAULT_NIGHT;
export function nightHours(): NightHours {
  const from = minutes(VALUES.nightFrom, DEFAULT_NIGHT.from);
  const until = minutes(VALUES.nightUntil, DEFAULT_NIGHT.until);
  if (cache.from !== from || cache.until !== until) cache = { from, until };
  return cache;
}

/** Calls `listener` when the household's values change (the night hours among them). */
export const subscribeNightHours = (listener: () => void) => {
  const id = store.addValuesListener(listener);
  return () => void store.delListener(id);
};

export const useNightHours = () => useSyncExternalStore(subscribeNightHours, nightHours);

/** Whether `m` minutes after midnight are in the night. A night that doesn't cross midnight works too. */
export function inNight(m: number, n: NightHours = nightHours()) {
  return n.from > n.until ? m >= n.from || m < n.until : m >= n.from && m < n.until;
}

/** "7 PM to 6 AM", in the phone's clock (on a 12-hour clock, a whole hour without its ":00"). */
export function nightText(n: NightHours = nightHours()) {
  const at = (m: number) =>
    new Date(2000, 0, 1, Math.floor(m / 60), m % 60)
      .toLocaleTimeString([], clockOptions())
      .replace(/:00(?=\s?[AP]M)/i, '');
  return range(at(n.from), at(n.until));
}
