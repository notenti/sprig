// This phone's preferences (not the household's): which rows Today shows, units, light or dark, whether the day
// timeline shows the rhythm guide, and which baby this phone shows.
// Kept in expo-sqlite's key-value store, which the widget task can read too.
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import type { EventKind } from './schema';
import type { SleepTargets } from './sleep';

/** A one-off reminder the person set: a time and what it's for. */
export type CustomReminder = { id: string; at: number; title: string };

/**
 * Reminders this phone shows (each parent picks their own). All off until turned on. Times in minutes.
 * - feed: after the last feed started
 * - medicine: when the next dose of a medicine is allowed, from its minimum gap (`medicineGaps`)
 * - windDown: before the next nap (from the baby's own wake windows) and the plan's bedtime
 */
export type Reminders = {
  feed: { on: boolean; minutes: number };
  medicine: { on: boolean };
  windDown: { on: boolean; minutes: number };
  custom: CustomReminder[];
};

export type UnitSystem = 'automatic' | 'metric' | 'us';

/** Light or dark: 'system' follows the phone. */
export type Appearance = 'system' | 'light' | 'dark';

type Settings = {
  todayKinds: EventKind[];
  unitSystem: UnitSystem;
  appearance: Appearance;
  rhythmOnDay: boolean;
  /** The baby this phone shows: null for the first (babies.ts). */
  babyId: string | null;
  /** Which version of the Today rows these were picked under: new rows are offered once. */
  todayKindsVersion: number;
  reminders: Reminders;
  /** The least time between two doses of a medicine, in hours, by lowercased name. */
  medicineGaps: Record<string, number>;
  /** The sleep plan's targets for the first baby; null ones come from the baby's own sleep. */
  sleepTargets: SleepTargets;
  /** The same for each further baby, by id. */
  babySleepTargets: Record<string, SleepTargets>;
};

/** Bottles live in the Feed section, so they are never a row of their own. */
export const TODAY_OPTIONAL_KINDS: EventKind[] = ['sleep', 'pump', 'tummyTime', 'solids', 'potty', 'bath', 'medicine', 'temperature', 'growth'];

const TODAY_KINDS_VERSION = 2;
const DEFAULTS: Settings = {
  todayKinds: ['sleep', 'pump', 'tummyTime'],
  unitSystem: 'automatic',
  appearance: 'system',
  rhythmOnDay: false,
  babyId: null,
  todayKindsVersion: TODAY_KINDS_VERSION,
  reminders: { feed: { on: false, minutes: 180 }, medicine: { on: false }, windDown: { on: false, minutes: 15 }, custom: [] },
  medicineGaps: {},
  sleepTargets: { wakeUp: null, bedtime: null, naps: null },
  babySleepTargets: {},
};

const NO_TARGETS: SleepTargets = { wakeUp: null, bedtime: null, naps: null };

/** The sleep plan's targets for the baby this phone shows. */
export const sleepTargetsOf = (s: Settings): SleepTargets =>
  s.babyId === null ? s.sleepTargets : (s.babySleepTargets[s.babyId] ?? NO_TARGETS);

export function setSleepTargets(change: Partial<SleepTargets>) {
  const s = getSettings();
  const next = { ...sleepTargetsOf(s), ...change };
  if (s.babyId === null) updateSettings({ sleepTargets: next });
  else updateSettings({ babySleepTargets: { ...s.babySleepTargets, [s.babyId]: next } });
}
const KEY = 'settings';

let current: Settings = DEFAULTS;
try {
  const raw = Storage.getItemSync(KEY);
  if (raw) {
    const saved = JSON.parse(raw) as Partial<Settings>;
    current = { ...DEFAULTS, ...saved, reminders: { ...DEFAULTS.reminders, ...saved.reminders } };
    // Rows picked before sleep existed: sleep is shown once; the person can hide it again.
    if ((saved.todayKindsVersion ?? 1) < 2 && !current.todayKinds.includes('sleep')) {
      current = { ...current, todayKinds: ['sleep', ...current.todayKinds], todayKindsVersion: TODAY_KINDS_VERSION };
    }
  }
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

export function subscribeSettings(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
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
