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
 * - oneOff: the household's one-off reminders (Reminders, in the menu) going off on this phone. On unless turned off.
 * - pump: time to pump, `minutes` after the last session started
 * - leftRunning: a timer that looks forgotten (a feed running an hour or paused a quarter of one, a nap far past
 *   usual). On unless turned off.
 * - courseEnd: the morning of a medicine course's last day
 * - freezer: the day before a freezer bag is past its best
 * - partner: a partner's feeds, medicine and wakes, as they arrive (src/sync/wake.ts), for the kinds in `kinds`
 * - liveTimers: what's running on the Lock Screen (iPhone's Live Activity, Android's ongoing notification). On
 *   unless turned off.
 * - nextFeed: between feeds, the Lock Screen card with the time since the last feed and when the next is due
 */
/** What a partner's logging can notify about: a feed (nursing or bottle) started, a dose given, the baby asleep or awake, a diaper. */
export type PartnerKind = 'feed' | 'medicine' | 'sleep' | 'diaper';
export const PARTNER_KINDS: readonly PartnerKind[] = ['feed', 'sleep', 'medicine', 'diaper'];

export type Reminders = {
  feed: { on: boolean; minutes: number; lead: number; nightMinutes: number | null };
  medicine: { on: boolean };
  windDown: { on: boolean; minutes: number };
  oneOff: { on: boolean };
  pump: { on: boolean; minutes: number };
  leftRunning: { on: boolean };
  courseEnd: { on: boolean };
  freezer: { on: boolean };
  partner: { on: boolean; kinds: PartnerKind[] };
  liveTimers: { on: boolean };
  nextFeed: { on: boolean };
  custom: CustomReminder[];
};

export type UnitSystem = 'automatic' | 'metric' | 'us';
/** Bottles, pumping and nursing amounts: mL, oz, or Automatic, which goes with the measurements. Temperature always
 *  goes with the measurements, and times with the phone's own 12- or 24-hour switch. */
export type VolumeUnit = 'automatic' | 'ml' | 'oz';

/** Light, dark or midnight (dark, dimmed for a dark room): 'system' follows the phone. */
export type Appearance = 'system' | 'light' | 'dark' | 'midnight';

/**
 * What Today's Diaper row asks after Pee or Poop, on this phone (Settings › Diaper details). All off: one tap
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
  volumeUnit: VolumeUnit;
  appearance: Appearance;
  /** Midnight during the baby's night (data/night.ts, the household's hours), unless Appearance is Light. */
  midnightAtNight: boolean;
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
  /** What this parent goes by, from Welcome (data/members.ts): shared under their account once signed in. */
  myName: string | null;
  /**
   * Until when Today's To do offers what Welcome left for later (the pediatrician): a week after Welcome, null on a
   * phone that never went through it.
   */
  setupUntil: number | null;
  /** History's Range shows night feeds and diaper changes by who logged them (data/who.ts). Off unless turned on. */
  whoDidWhat: boolean;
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
  volumeUnit: 'automatic',
  appearance: 'system',
  midnightAtNight: true,
  rhythmOnDay: false,
  logRange: { last: 7 },
  babyId: null,
  together: true,
  reminders: {
    feed: { on: false, minutes: 180, lead: 0, nightMinutes: null },
    medicine: { on: false },
    windDown: { on: false, minutes: 15 },
    oneOff: { on: true },
    pump: { on: false, minutes: 180 },
    leftRunning: { on: true },
    courseEnd: { on: false },
    freezer: { on: false },
    partner: { on: false, kinds: ['feed', 'medicine'] },
    liveTimers: { on: true },
    nextFeed: { on: false },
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
  myName: null,
  setupUntil: null,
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
    // Settings that are gone (their choice now follows another): not carried along.
    for (const gone of ['temperatureUnit', 'timeFormat', 'midnightFrom', 'midnightTo', 'greeting'])
      delete (saved as Record<string, unknown>)[gone];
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
