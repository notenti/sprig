// Saves the log to SQLite in small steps. TinyBase's Expo SQLite persister rewrites the whole
// MergeableStore as one JSON row on every save, which grows with the log (187 ms against 17 ms a save with 18,000 entries). This
// one appends each save's changes (a few hundred bytes for a tap) and folds them into a full
// snapshot now and then, so a tap costs the same on day one and in year two.
//
// Tables (created if missing):
//   sprig_snapshot(id = 1, content)  the whole MergeableContent as of the last compaction
//   sprig_changes(seq, changes)      every MergeableChanges saved since, oldest first
// Loading applies the changes on top of the snapshot. Both are CRDT merges keyed by each cell's
// timestamp, so applying a change twice, or a stale one, can never undo a newer edit.
import type { SQLiteDatabase } from 'expo-sqlite';
import { createMergeableStore, type MergeableChanges, type MergeableContent, type MergeableStore } from 'tinybase';
import { createCustomPersister, type Persister, type Persists } from 'tinybase/persisters';
import { createExpoSqlitePersister } from 'tinybase/persisters/persister-expo-sqlite';

// TinyBase's Persists and Status are const enums, which Babel can't import: their values are written out here.
/* oxlint-disable typescript/no-unsafe-enum-assignment, typescript/no-unsafe-enum-comparison */

/** Persists.MergeableStoreOnly. The enum is `const`, which Babel can't inline across packages. */
const MERGEABLE_STORE_ONLY = 2 as Persists.MergeableStoreOnly;

/** Fold the changes into the snapshot once there are this many. */
const COMPACT_AFTER = 500;

const UNDEFINED = { '\u0000undefined': 1 };
// A removed cell or value is `undefined` in TinyBase's changes; plain JSON would turn it into null.
const toJSON = (x: unknown) => JSON.stringify(x, (_k, v) => (v === undefined ? UNDEFINED : v));
const fromJSON = <T>(s: string): T =>
  JSON.parse(s, (_k, v) => (v && typeof v === 'object' && v['\u0000undefined'] === 1 ? undefined : v)) as T;

export function createSprigPersister(
  store: MergeableStore,
  db: SQLiteDatabase,
): Persister<Persists.MergeableStoreOnly> {
  let ready = false;
  let pending = 0;

  function setup() {
    if (ready) return;
    db.execSync(`
      CREATE TABLE IF NOT EXISTS sprig_snapshot (id INTEGER PRIMARY KEY CHECK (id = 1), content TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sprig_changes (seq INTEGER PRIMARY KEY AUTOINCREMENT, changes TEXT NOT NULL);
    `);
    ready = true;
  }

  function writeSnapshot(content: MergeableContent) {
    // One transaction: the snapshot and the cleared change log land together or not at all.
    db.withTransactionSync(() => {
      db.runSync('INSERT OR REPLACE INTO sprig_snapshot (id, content) VALUES (1, ?)', toJSON(content));
      db.runSync('DELETE FROM sprig_changes');
    });
    pending = 0;
  }

  async function getPersisted(): Promise<MergeableContent | undefined> {
    setup();
    const snapshot = db.getFirstSync<{ content: string }>('SELECT content FROM sprig_snapshot WHERE id = 1');
    const changes = db.getAllSync<{ changes: string }>('SELECT changes FROM sprig_changes ORDER BY seq');
    pending = changes.length;
    if (!snapshot && !changes.length) return undefined;
    const merged = createMergeableStore();
    if (snapshot) merged.setMergeableContent(fromJSON<MergeableContent>(snapshot.content));
    for (const row of changes) merged.applyMergeableChanges(fromJSON<MergeableChanges>(row.changes));
    return merged.getMergeableContent();
  }

  async function setPersisted(getContent: () => MergeableContent, changes?: MergeableChanges) {
    setup();
    if (!changes || pending >= COMPACT_AFTER) return writeSnapshot(getContent());
    db.runSync('INSERT INTO sprig_changes (changes) VALUES (?)', toJSON(changes));
    pending++;
  }

  // Nothing else writes this database: the app and the Android widget task share one runtime.
  // oxlint-disable-next-line typescript/no-unnecessary-type-assertion -- the type argument can't name the const enum either.
  return createCustomPersister(
    store,
    getPersisted,
    setPersisted as never,
    () => null,
    () => undefined,
    (error) => console.warn('[sprig-persister]', error),
    MERGEABLE_STORE_ONLY,
  ) as Persister<Persists.MergeableStoreOnly>;
}

/** TinyBase's own persister, the whole store as one JSON row. Kept for the save-time comparison. */
export function createJsonPersister(store: MergeableStore, db: SQLiteDatabase) {
  return createExpoSqlitePersister(store, db, 'tinybase') as unknown as Persister<Persists.MergeableStoreOnly>;
}

/** Resolves once the persister has nothing left to save (Status.Idle is 0). */
export function whenSaved(persister: Persister<Persists.MergeableStoreOnly>): Promise<void> {
  return new Promise((resolve) => {
    // Auto-save starts as the transaction ends, so check on the next tick.
    setTimeout(() => {
      if (persister.getStatus() === 0) return resolve();
      const id = persister.addStatusListener((_p, status) => {
        if (status !== 0) return;
        persister.delListener(id);
        resolve();
      });
    }, 0);
  });
}
