// The one MergeableStore for the log, persisted on the phone with expo-sqlite. It is loaded once
// per JavaScript runtime (the app, or the Android widget's headless task) and shared by both.
import { openDatabaseSync } from 'expo-sqlite';
import { createMergeableStore, type MergeableStore } from 'tinybase';
import type { Persister, Persists } from 'tinybase/persisters';
import { createSprigPersister, whenSaved } from './persister';

export const DB_NAME = 'sprig.db';

export const store: MergeableStore = createMergeableStore();

let persister: Persister<Persists.MergeableStoreOnly> | undefined;
let loading: Promise<void> | undefined;

/** Load the saved log, then save every change. Safe to call many times. */
export function whenReady(): Promise<void> {
  loading ??= (async () => {
    const db = openDatabaseSync(DB_NAME);
    persister = createSprigPersister(store, db);
    // Loads first, then starts saving, so an empty store never overwrites the saved log.
    await persister.startAutoPersisting();
  })();
  return loading;
}

/** Wait for pending writes, for code about to be suspended (the widget task). */
export async function flush() {
  await whenReady();
  if (persister) await whenSaved(persister);
}

/**
 * Empties the log on this phone, for a phone about to sync with a different household than the one
 * it last synced with (shared api.ts, household_changed). That log is still on the old household's
 * server. Never call it for a log that hasn't synced anywhere: it exists only here.
 */
export async function resetLog() {
  await whenReady();
  store.setMergeableContent(createMergeableStore().getMergeableContent());
  // Replacing the whole content reports no changes, so auto-save would leave the old log on disk to load back
  // at the next launch. Saving without changes writes the empty log whole, over the snapshot and change log.
  await persister?.save();
  await flush();
}
