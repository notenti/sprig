// This phone's preferences (not the household's): which rows Today shows, units, and whether the
// day timeline shows the rhythm guide.
// Kept in expo-sqlite's key-value store, which the widget task can read too.
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import type { EventKind } from './schema';

export type UnitSystem = 'automatic' | 'metric' | 'us';

type Settings = { todayKinds: EventKind[]; unitSystem: UnitSystem; rhythmOnDay: boolean };

/** Bottles live in the Feed section, so they are never a row of their own. */
export const TODAY_OPTIONAL_KINDS: EventKind[] = ['pump', 'tummyTime', 'bath', 'medicine', 'temperature', 'growth'];

const DEFAULTS: Settings = { todayKinds: ['pump', 'tummyTime'], unitSystem: 'automatic', rhythmOnDay: false };
const KEY = 'settings';

let current: Settings = DEFAULTS;
try {
  const raw = Storage.getItemSync(KEY);
  if (raw) current = { ...DEFAULTS, ...JSON.parse(raw) };
} catch {
  current = DEFAULTS;
}

const listeners = new Set<() => void>();

export const getSettings = () => current;

export function updateSettings(change: Partial<Settings>) {
  current = { ...current, ...change };
  Storage.setItemSync(KEY, JSON.stringify(current));
  for (const l of listeners) l();
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
