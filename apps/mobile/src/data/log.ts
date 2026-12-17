// A read model over the store: every live entry of a baby, parsed once and kept sorted newest first. Only rows that
// changed are re-parsed, so a tap on a two-year log stays cheap. Each baby's table gets its own model the first time
// something reads it, so Today can show twins side by side without re-reading either log.
//
// `entries()`, `entry()` and `entriesTable()` are the shown baby's, unless a write is running `forBaby` another
// baby: then they are that baby's for the length of the call, so the Tracker (the one writer) writes to the baby a
// button is for without knowing about babies at all.
import { useSyncExternalStore } from 'react';
import { currentTable, subscribeBabies } from './babies';
import { entriesTableOf, parseEntry, type Entry, type Row } from './schema';
import { store } from './store';

class Model {
  private byId = new Map<string, Entry>();
  private sorted: Entry[] = [];
  private loaded = false;
  private dirty = true;
  pending = new Set<string>();
  version = 0;
  readonly listeners = new Set<() => void>();
  constructor(readonly table: string) {}

  private refresh(rowId: string) {
    const row = store.getRow(this.table, rowId) as Row;
    const entry = Object.keys(row).length ? parseEntry(rowId, row) : null;
    if (entry) this.byId.set(rowId, entry);
    else this.byId.delete(rowId);
    this.dirty = true;
  }

  flush() {
    if (!this.pending.size) return false;
    for (const id of this.pending) this.refresh(id);
    this.pending = new Set();
    this.version++;
    for (const l of this.listeners) l();
    return true;
  }

  entries(): Entry[] {
    if (this.dirty) {
      // Rows loaded before this model existed have had no listener call.
      if (!this.loaded) {
        for (const id of store.getRowIds(this.table)) this.refresh(id);
        this.loaded = true;
      }
      this.sorted = [...this.byId.values()].sort((a, b) => b.at - a.at);
      this.dirty = false;
    }
    return this.sorted;
  }

  entry(id: string) {
    this.entries();
    return this.byId.get(id) ?? null;
  }
}

const models = new Map<string, Model>();
const model = (table: string) => {
  let m = models.get(table);
  if (!m) models.set(table, (m = new Model(table)));
  return m;
};

let shown = currentTable();
/** The table a `forBaby` call is writing to, while it runs. */
let scoped: string | null = null;
let version = 0;
const listeners = new Set<() => void>();

function notify() {
  version++;
  for (const l of listeners) l();
}

store.addRowListener(null, null, (_s, tableId, rowId) => {
  models.get(tableId)?.pending.add(rowId);
});
store.addDidFinishTransactionListener(() => {
  let shownChanged = false;
  for (const m of models.values()) if (m.flush() && m.table === shown) shownChanged = true;
  if (shownChanged) notify();
});

subscribeBabies(() => {
  const next = currentTable();
  if (next === shown) return;
  shown = next;
  notify();
});

const active = () => model(scoped ?? shown);

/** The table the shown baby's entries are written to (or, inside `forBaby`, that baby's). */
export const entriesTable = () => scoped ?? shown;

/** Newest first. The array is replaced, never mutated, when anything changes. */
export const entries = (): Entry[] => active().entries();

export const entry = (id: string) => active().entry(id);

/**
 * Runs `fn` as if `babyId` were the baby shown: every read and write in it goes to that baby's log. Synchronous only,
 * so nothing else can see the swap.
 */
export function forBaby<T>(babyId: string | null, fn: () => T): T {
  const before = scoped;
  const beforeBaby = scopedTo;
  scoped = entriesTableOf(babyId);
  scopedTo = { id: babyId };
  try {
    return fn();
  } finally {
    scoped = before;
    scopedTo = beforeBaby;
  }
}

let scopedTo: { id: string | null } | undefined;
/** Inside `forBaby`, the baby it runs for (so the medicines read are that baby's too); otherwise undefined. */
export const scopedBaby = () => scopedTo;

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The whole log, newest first; re-renders when any entry changes. */
export function useEntries(): Entry[] {
  useSyncExternalStore(subscribe, () => version);
  return entries();
}

/** One baby's log, whichever baby is shown; re-renders when it changes. */
export function useBabyEntries(babyId: string | null): Entry[] {
  const m = model(entriesTableOf(babyId));
  useSyncExternalStore(
    (l) => {
      m.listeners.add(l);
      return () => m.listeners.delete(l);
    },
    () => m.version,
  );
  return m.entries();
}

/** One baby's log, newest first, outside React. */
export const babyEntries = (babyId: string | null): Entry[] => model(entriesTableOf(babyId)).entries();

/** Every live entry of one baby's table, newest first, without switching the shown baby (reports, exports). */
export const entriesOf = (tableId: string): Entry[] => model(tableId).entries();

/** Several babies' logs at once (twins on Today), in the order given; re-renders when any of them changes. */
export function useBabiesEntries(babyIds: (string | null)[]): Entry[][] {
  const ms = babyIds.map((id) => model(entriesTableOf(id)));
  useSyncExternalStore(
    (l) => {
      for (const m of ms) m.listeners.add(l);
      return () => {
        for (const m of ms) m.listeners.delete(l);
      };
    },
    () => ms.map((m) => m.version).join(','),
  );
  return ms.map((m) => m.entries());
}
