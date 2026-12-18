// This phone's preferences (not the household's): its shortcuts on Today, units, light or dark, whether the day
// timeline shows the rhythm guide, and which baby this phone shows.
// Kept in expo-sqlite's key-value store, which the widget task can read too.
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import type { RangeChoice } from '../features/insights/stats';
import type { SleepTargets } from './sleep';

/** A one-off reminder as this phone kept it before they were shared. Moved to the store at launch (data/reminders.ts). */
export type CustomReminder = { id: string; at: number; title: string };

/**
 * Reminders this phone shows (each parent picks their own). All off until turned on. Times in minutes.
 * - feed: due `minutes` after the last feed started (`nightMinutes` when it started at night, if set); with a
 *   `lead`, a heads-up that many minutes before as well
 * - medicine: when the next dose of a medicine is allowed, from its minimum gap (`medicineGaps`)
 * - windDown: before the next nap (from the baby's own wake windows) and the plan's bedtime
 */
export type Reminders = {
  feed: { on: boolean; minutes: number; lead: number; nightMinutes: number | null };
  medicine: { on: boolean };
  windDown: { on: boolean; minutes: number };
  custom: CustomReminder[];
};

export type UnitSystem = 'automatic' | 'metric' | 'us';
/** Temperature on its own: 'automatic' follows the units above. */
export type TemperatureUnit = 'automatic' | 'c' | 'f';
/** Bottles, pumping and nursing amounts: mL, oz, or Automatic, which goes with the measurements. */
export type VolumeUnit = 'automatic' | 'ml' | 'oz';
/** 12- or 24-hour times: 'automatic' follows the phone's own clock setting. */
export type TimeFormat = 'automatic' | '12h' | '24h';

/** Light, dark or midnight (dark, dimmed for a dark room): 'system' follows the phone. */
export type Appearance = 'system' | 'light' | 'dark' | 'midnight';

/**
 * What Today's Diaper row asks after Pee or Poop, on this phone (Settings › Details when logging). All off: one tap
 * logs it, as before. On, the row offers the detail for a few seconds after logging; the entry is saved either way.
 */
export type AskDetails = {
  peeAmount: boolean;
  poopAmount: boolean;
  poopColor: boolean;
};

/**
 * How the parent said the baby is fed (Welcome's and What's new's "How are you feeding?"). Today's Feed row follows
 * the last day's feeds (queries.ts recentFeeding) and falls back to this when there are none: nursing (the sides, no
 * Bottle tile), bottles (Bottle is the big tap, with a small Nurse beside it) or both (the sides and Bottle).
 */
export type Feeding = 'nursing' | 'bottles' | 'both';
export const FEEDINGS: readonly Feeding[] = ['nursing', 'bottles', 'both'];

export type Settings = {
  unitSystem: UnitSystem;
  temperatureUnit: TemperatureUnit;
  volumeUnit: VolumeUnit;
  timeFormat: TimeFormat;
  appearance: Appearance;
  /** Midnight in its hours (below), unless Appearance is Light. */
  midnightAtNight: boolean;
  /** When those hours start and end, in minutes after midnight: 10 PM and 6 AM unless changed. */
  midnightFrom: number;
  midnightTo: number;
  rhythmOnDay: boolean;
  /** The range the Log last showed, to open on again. */
  logRange: RangeChoice;
  /** The baby this phone shows: null for the first (babies.ts). */
  babyId: string | null;
  /** Twins (babies born the same day) show together on Today, unless this phone picked one of them (babies.ts). */
  together: boolean;
  reminders: Reminders;
  /** The least time between two doses of a medicine, in hours, by lowercased name. */
  medicineGaps: Record<string, number>;
  /** The sleep plan's targets for the first baby; null ones come from the baby's own sleep. */
  sleepTargets: SleepTargets;
  /** The same for each further baby, by id. */
  babySleepTargets: Record<string, SleepTargets>;
  /** Kinds from the + sheet this phone keeps on Today, in order (data/shortcuts.ts). */
  shortcuts: string[];
  askDetails: AskDetails;
  feeding: Feeding;
  /** The first-launch Welcome is done (app/welcome.tsx), or this phone had a log before it existed. */
  welcomed: boolean;
  /** Welcome's answers so far, while its questions are under way: a relaunch picks up there (features/welcome). */
  welcomeDraft: Record<string, unknown> | null;
  /** The last What's new this phone has been through (app/whats-new.tsx); a fresh install starts past it. */
  whatsNew: number;
  /** History's Range shows night feeds and diaper changes by who logged them (data/who.ts). Off unless turned on. */
  whoDidWhat: boolean;
  /** Today's title says hello at each new part of the day, with its sky (features/today/Greeting.tsx). On unless turned off. */
  greeting: boolean;
  /** One-time tips (data/tips.ts): due once something was done the long way, shown until it's been seen. */
  tips: Record<string, 'due' | 'done'>;
  /**
   * The family's home time zone (an IANA name): entries saved without a zone read in it. Null until this phone first
   * runs a build that keeps zones, which sets it to where the phone is then (data/zone.ts).
   */
  homeZone: string | null;
  /** The zone this phone last told the parent about (Today's "You're on … time now"), and since when. */
  zoneSeen: string | null;
  zoneSince: number | null;
};

const DEFAULTS: Settings = {
  unitSystem: 'automatic',
  temperatureUnit: 'automatic',
  volumeUnit: 'automatic',
  timeFormat: 'automatic',
  appearance: 'system',
  midnightAtNight: true,
  midnightFrom: 22 * 60,
  midnightTo: 6 * 60,
  rhythmOnDay: false,
  logRange: { last: 7 },
  babyId: null,
  together: true,
  reminders: {
    feed: { on: false, minutes: 180, lead: 0, nightMinutes: null },
    medicine: { on: false },
    windDown: { on: false, minutes: 15 },
    custom: [],
  },
  medicineGaps: {},
  sleepTargets: { wakeUp: null, bedtime: null, naps: null },
  babySleepTargets: {},
  shortcuts: [],
  askDetails: { peeAmount: false, poopAmount: false, poopColor: false },
  feeding: 'both',
  welcomed: false,
  welcomeDraft: null,
  whatsNew: 0,
  whoDidWhat: false,
  greeting: true,
  tips: {},
  homeZone: null,
  zoneSeen: null,
  zoneSince: null,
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
/** What's new for phones that had Sprig before (app/whats-new.tsx): 1 is faces, feeding and sharing by QR code. */
export const WHATS_NEW = 1;

const KEY = 'settings';

let current: Settings = DEFAULTS;
try {
  const raw = Storage.getItemSync(KEY);
  if (raw) {
    const saved = JSON.parse(raw) as Partial<Settings>;
    current = {
      ...DEFAULTS,
      ...saved,
      reminders: {
        ...DEFAULTS.reminders,
        ...saved.reminders,
        // Saved before the heads-up existed: no lead, so the reminder goes off when the feed is due, as it did.
        feed: { ...DEFAULTS.reminders.feed, ...saved.reminders?.feed },
      },
      askDetails: { ...DEFAULTS.askDetails, ...saved.askDetails },
      feeding: FEEDINGS.includes(saved.feeding as Feeding) ? (saved.feeding as Feeding) : DEFAULTS.feeding,
    };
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

/** Every setting back to a fresh install's: the debug-only reset (`src/app/dev.tsx`), so a check starts from the same place. */
export function resetSettings() {
  updateSettings(DEFAULTS);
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
