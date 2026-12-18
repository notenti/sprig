// Shortcuts: kinds from the + sheet this phone keeps on Today, two to a row under Diaper. Something else the parent
// named ("Nails") is a shortcut of its own, `other:Nails`, as it's a tile of its own in the + sheet. Edit on Today (or
// holding the section) adds, moves and removes them; holding a tile in + adds it or takes it off. Each phone keeps its own, like the rest of its settings: never synced and
// never part of the log.
import { router } from 'expo-router';
import { useMemo } from 'react';
import { haptic } from '../ui/haptics';
import { KIND_TITLES } from './describe';
import type { EventEntry, EventKind } from './schema';
import { getSettings, updateSettings, useSettings } from './settings';
import * as Tracker from './tracker';

export type TimerKind = 'tummyTime' | 'sleep';
export type ShortcutKind =
  | TimerKind
  | 'pump'
  | 'bath'
  | 'solids'
  | 'potty'
  | 'medicine'
  | 'temperature'
  | 'symptom'
  | 'growth'
  | 'vaccine'
  | 'question'
  | 'other'
  | NamedKind;
/** Something else with its name: "other:Nails". */
export type NamedKind = `other:${string}`;
/** The longest name a named shortcut keeps. */
const MAX_NAME = 60;

/** The + sheet's timers (big tiles) and its other kinds (rows), in its order. */
export const TIMER_KINDS: TimerKind[] = ['tummyTime', 'sleep'];
export const ROW_KINDS: ShortcutKind[] = [
  'pump',
  'bath',
  'solids',
  'potty',
  'medicine',
  'temperature',
  'symptom',
  'growth',
  'vaccine',
  'question',
  'other',
];
const ALL: readonly string[] = [...TIMER_KINDS, ...ROW_KINDS];

export const namedKind = (name: string): NamedKind => `other:${name.trim()}`;
export const isNamed = (kind: string): kind is NamedKind => kind.startsWith('other:');
/** The name of a named shortcut ("Nails"), or null. */
export const nameOf = (kind: ShortcutKind) => (isNamed(kind) ? kind.slice('other:'.length) : null);
/** The kind of entry a shortcut logs: a named one logs something else. */
export const entryKindOf = (kind: ShortcutKind): EventKind => (isNamed(kind) ? 'other' : kind);
/** What a shortcut is called: its kind's title, or the name it was given. */
export const shortcutTitle = (kind: ShortcutKind) => nameOf(kind) ?? KIND_TITLES[kind as EventKind];
const isShortcut = (k: unknown): k is ShortcutKind =>
  typeof k === 'string' &&
  (ALL.includes(k) || (isNamed(k) && k.length > 'other:'.length && k.length <= 'other:'.length + MAX_NAME));

export const isTimerKind = (kind: ShortcutKind): kind is TimerKind => kind === 'tummyTime' || kind === 'sleep';

/** Known kinds only, each once: a newer build's kind or a repeat never reaches the screen. */
export const cleanShortcuts = (list: unknown): ShortcutKind[] =>
  Array.isArray(list) ? (list.filter((k, i) => isShortcut(k) && list.indexOf(k) === i) as ShortcutKind[]) : [];

export function useShortcuts(): ShortcutKind[] {
  const saved = useSettings().shortcuts;
  return useMemo(() => cleanShortcuts(saved), [saved]);
}

/** Adds a kind at `at` (its place among the others), or at the end. */
export function addShortcut(kind: ShortcutKind, at?: number) {
  const now = cleanShortcuts(getSettings().shortcuts);
  if (now.includes(kind)) return;
  const next = [...now];
  next.splice(at ?? next.length, 0, kind);
  updateSettings({ shortcuts: next });
}

export function removeShortcut(kind: ShortcutKind) {
  updateSettings({
    shortcuts: cleanShortcuts(getSettings().shortcuts).filter((k) => k !== kind),
  });
}

export function setShortcutOrder(order: ShortcutKind[]) {
  updateSettings({ shortcuts: cleanShortcuts(order) });
}

/** A shortcut's tap: a running timer stops; anything else logs now. */
export function tapShortcut(kind: ShortcutKind, running?: EventEntry) {
  if (running && isTimerKind(kind)) {
    Tracker.stopTimer(kind, Date.now());
    haptic.logged();
    return;
  }
  logNow(kind);
}

/**
 * Logs a kind now, as its + sheet tile or row does: a timer starts at once (or opens, if it's running);
 * anything else opens its sheet set to now (Ask the doctor opens its list, with a field for a new one).
 */
export function logNow(kind: ShortcutKind, running?: EventEntry) {
  if (running) return router.push({ pathname: '/event', params: { id: running.id } });
  if (isTimerKind(kind)) {
    Tracker.startTimer(kind);
    haptic.act();
    return;
  }
  if (kind === 'question') return router.push('/question');
  const name = nameOf(kind);
  if (name !== null) return router.push({ pathname: '/event', params: { kind: 'other', name } });
  router.push({ pathname: '/event', params: { kind } });
}

/**
 * What a shortcut's tap does on Today: `now` logs it at once (nothing to fill in: a bath, something else with its
 * name), `panel` opens a few fields under the tiles set to the last ones (a temperature, a dose of a medicine in use,
 * pumping), `form` opens its sheet. Timers are neither: they start and stop.
 */
export function quickWay(kind: ShortcutKind, medicinesInUse: number): 'now' | 'panel' | 'form' {
  if (kind === 'bath' || isNamed(kind)) return 'now';
  if (kind === 'temperature' || kind === 'pump') return 'panel';
  if (kind === 'medicine' && medicinesInUse > 0) return 'panel';
  return 'form';
}

/** Logs a shortcut with nothing to fill in (`quickWay` is `now`), now. Returns the entry's id, for Undo. */
export function logQuick(kind: ShortcutKind): string {
  const e = { ...Tracker.blankEvent(entryKindOf(kind)), name: nameOf(kind) ?? '' };
  Tracker.saveEvent(e);
  return e.id;
}
