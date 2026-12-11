// Debug only: how long one tap's save takes once the log is two years old. It builds a separate
// store in its own database file (never the real log), times it, and deletes the file.
import { randomUUID } from 'expo-crypto';
import { deleteDatabaseAsync, openDatabaseAsync } from 'expo-sqlite';
import { createMergeableStore } from 'tinybase';
import { createJsonPersister, createSprigPersister, whenSaved } from './persister';
import { entryToRow, type Entry } from './schema';

const BENCH_DB = 'bench.db';

/** About 25 entries a day for two years: feeds, diapers and the odd other entry. */
function sample(i: number, now: number): Entry {
  const at = now - i * 3_456_000;
  const id = randomUUID().toLowerCase();
  switch (i % 5) {
    case 0:
    case 1:
      return {
        id, kind: 'feed', at, note: '', endAt: at + 1_200_000,
        segments: [
          { side: 'left', start: at, end: at + 600_000 },
          { side: 'right', start: at + 600_000, end: at + 1_200_000 },
        ],
      };
    case 2:
    case 3:
      return { id, kind: 'diaper', at, note: '', pee: true, poop: i % 3 === 0, peeAmount: 1, poopAmount: null, poopColor: null, poopConsistency: null };
    default:
      return {
        id, kind: 'bottle', at, note: i % 7 === 0 ? 'Sleepy' : '', amountML: 90, contents: 'formula', leftML: null, rightML: null,
        durationSeconds: null, name: '', dose: '', temperatureC: null, method: null, weightKG: null, lengthCM: null, headCM: null,
        place: null, foods: '', solidsAmount: null, reaction: null, possibleAllergy: null, pee: false, poop: false, outcome: null, prompted: null,
      };
  }
}

export type BenchResult = { persister: string; entries: number; fillMs: number; loadMs: number; saveMedianMs: number; saveMaxMs: number; bytes: number };

export async function benchmarkSave(which: 'json' | 'incremental', count = 18_250): Promise<BenchResult> {
  const create = which === 'json' ? createJsonPersister : createSprigPersister;
  await deleteDatabaseAsync(BENCH_DB).catch(() => undefined);
  const db = await openDatabaseAsync(BENCH_DB);
  const store = createMergeableStore();
  const persister = create(store, db);
  await persister.startAutoPersisting();

  const now = Date.now();
  let t = performance.now();
  store.transaction(() => {
    for (let i = 0; i < count; i++) {
      const e = sample(i, now);
      store.setRow('entries', e.id, entryToRow(e) as never);
    }
  });
  await whenSaved(persister);
  const fillMs = performance.now() - t;

  // One tap: one new entry, then the save auto-save would do.
  const times: number[] = [];
  for (let i = 0; i < 20; i++) {
    const e = sample(0, Date.now());
    t = performance.now();
    // What a tap costs: the change, then the auto-save it triggers.
    store.setRow('entries', e.id, entryToRow(e) as never);
    await whenSaved(persister);
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);

  // A cold start: a fresh store loading the saved log.
  const fresh = createMergeableStore();
  const loader = create(fresh, db);
  t = performance.now();
  await loader.load();
  const loadMs = performance.now() - t;
  const loaded = fresh.getRowCount('entries');

  const size = await db.getFirstAsync<{ n: number }>('SELECT page_count * page_size AS n FROM pragma_page_count(), pragma_page_size()');
  await loader.destroy();
  await persister.destroy();
  await db.closeAsync();
  await deleteDatabaseAsync(BENCH_DB).catch(() => undefined);

  const result = {
    persister: which,
    entries: loaded,
    fillMs: Math.round(fillMs),
    loadMs: Math.round(loadMs),
    saveMedianMs: Math.round(times[10]),
    saveMaxMs: Math.round(times.at(-1)!),
    bytes: size?.n ?? 0,
  };
  console.log('[sprig-bench]', JSON.stringify(result));
  return result;
}
