// Shortcuts: kinds from the + sheet this phone keeps on Today, two to a row under Diaper. Holding one in + adds it;
// Edit on Today moves and removes them. Each phone keeps its own, like the rest of its settings: never synced and
// never part of the log.
import { router } from 'expo-router';
import { useMemo } from 'react';
import { haptic } from '../ui/haptics';
import type { EventEntry } from './schema';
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
  | 'growth'
  | 'vaccine'
  | 'question';

/** The + sheet's timers (big tiles) and its other kinds (rows), in its order. */
export const TIMER_KINDS: TimerKind[] = ['tummyTime', 'sleep'];
export const ROW_KINDS: ShortcutKind[] = [
  'pump',
  'bath',
  'solids',
  'potty',
  'medicine',
  'temperature',
  'growth',
  'vaccine',
  'question',
];
const ALL: readonly string[] = [...TIMER_KINDS, ...ROW_KINDS];

export const isTimerKind = (kind: ShortcutKind): kind is TimerKind => kind === 'tummyTime' || kind === 'sleep';

/** Known kinds only, each once: a newer build's kind or a repeat never reaches the screen. */
export const cleanShortcuts = (list: unknown): ShortcutKind[] =>
  Array.isArray(list)
    ? (list.filter((k, i) => typeof k === 'string' && ALL.includes(k) && list.indexOf(k) === i) as ShortcutKind[])
    : [];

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
  router.push({ pathname: '/event', params: { kind } });
}
