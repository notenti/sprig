// Backing up and restoring the whole log (@sprig/shared backup.ts has the file format). A backup holds every
// baby's entries and the profile, so a lost phone isn't a lost log. Restoring only adds what's missing: a row
// that's already here is left exactly as it is, so a restore can never change or undo anything newer.
import { decodeBackup, encodeBackup, type BackupTables, type BackupValues } from '@sprig/shared';
import { store } from './store';

/** The file's text for the log as it is now. */
export function makeBackup(now = new Date()): string {
  return encodeBackup(store.getTables() as BackupTables, store.getValues() as BackupValues, now);
}

export type Restored =
  | {
      ok: true;
      added: number;
      alreadyHere: number;
      skipped: number;
      exportedAt: string | null;
    }
  | { ok: false; problem: 'not_a_backup' | 'newer_version' };

/** Adds the rows of a backup that this phone doesn't have. Syncs to a partner like any other entries. */
export function restoreBackup(text: string): Restored {
  const back = decodeBackup(text);
  if (!back.ok) return back;
  let added = 0;
  let alreadyHere = 0;
  store.transaction(() => {
    for (const [table, rows] of Object.entries(back.tables)) {
      for (const [id, cells] of Object.entries(rows)) {
        if (store.hasRow(table, id)) alreadyHere++;
        else {
          store.setPartialRow(table, id, cells);
          added++;
        }
      }
    }
    // The first baby's profile: only what isn't set, never over a name someone typed since.
    for (const [id, value] of Object.entries(back.values)) {
      if (value !== null && (store.getValue(id) ?? null) === null) store.setValue(id, value);
    }
  });
  return {
    ok: true,
    added,
    alreadyHere,
    skipped: back.skipped,
    exportedAt: back.exportedAt,
  };
}
