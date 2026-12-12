// The household's one-off reminders: rows of `reminders` in the shared store (@sprig/shared), so one set on
// either phone shows on both, and both phones remind at its time (src/reminders/schedule.ts).
import * as Shared from '@sprig/shared';
import { useSyncExternalStore } from 'react';
import { getSettings, updateSettings } from './settings';
import { store } from './store';
import * as Tracker from './tracker';

export type Reminder = Shared.Reminder;
export const REMINDERS = Shared.REMINDERS;

let cache: Reminder[] | undefined;
const listeners = new Set<() => void>();

function compute(): Reminder[] {
  const out: Reminder[] = [];
  for (const id of store.getRowIds(REMINDERS)) {
    const r = Shared.parseReminder(id, store.getRow(REMINDERS, id));
    if (r) out.push(r);
  }
  return out.sort((a, b) => a.at - b.at);
}

store.addTableListener(REMINDERS, () => {
  cache = undefined;
  for (const l of listeners) l();
});

/** Every live reminder, soonest first, gone-off ones included (screens leave those out). */
export const reminders = () => (cache ??= compute());

export function useReminders(): Reminder[] {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, reminders);
}

/**
 * One-off reminders were kept in this phone's settings before they were shared. Moves any still to come into the
 * store, once, so they reach the household. Run after the store has loaded.
 */
export function moveLocalReminders() {
  const r = getSettings().reminders;
  if (!r.custom.length) return;
  const now = Date.now();
  store.transaction(() => {
    for (const c of r.custom) if (c.at > now) Tracker.addReminder(c.at, c.title);
  });
  updateSettings({ reminders: { ...r, custom: [] } });
}
