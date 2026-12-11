// A read model over the store: every live entry of the baby this phone shows, parsed once and kept sorted newest
// first. Only rows that changed are re-parsed, so a tap on a two-year log stays cheap. Switching babies starts over
// from the other baby's table.
import { useSyncExternalStore } from 'react';
import { currentTable, subscribeBabies } from './babies';
import { parseEntry, type Entry, type Row } from './schema';
import { store } from './store';

const byId = new Map<string, Entry>();
let table = currentTable();
let loaded = false;
let sorted: Entry[] = [];
let dirty = true;
let version = 0;
const listeners = new Set<() => void>();

function refresh(rowId: string) {
  const row = store.getRow(table, rowId) as Row;
  const entry = Object.keys(row).length ? parseEntry(rowId, row) : null;
  if (entry) byId.set(rowId, entry);
  else byId.delete(rowId);
  dirty = true;
}

function notify() {
  version++;
  for (const l of listeners) l();
}

let pending = new Set<string>();
store.addRowListener(null, null, (_s, tableId, rowId) => {
  if (tableId === table) pending.add(rowId);
});
store.addDidFinishTransactionListener(() => {
  if (!pending.size) return;
  for (const id of pending) refresh(id);
  pending = new Set();
  notify();
});

subscribeBabies(() => {
  const next = currentTable();
  if (next === table) return;
  table = next;
  byId.clear();
  pending = new Set();
  loaded = false;
  dirty = true;
  notify();
});

/** The table the shown baby's entries are written to. */
export const entriesTable = () => table;

/** Newest first. The array is replaced, never mutated, when anything changes. */
export function entries(): Entry[] {
  if (dirty) {
    // Rows loaded before this module listened (or before a switch of baby) have no listener call yet.
    if (!loaded) {
      for (const id of store.getRowIds(table)) refresh(id);
      loaded = true;
    }
    sorted = [...byId.values()].sort((a, b) => b.at - a.at);
    dirty = false;
  }
  return sorted;
}

export const entry = (id: string) => {
  entries();
  return byId.get(id) ?? null;
};

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The whole log, newest first; re-renders when any entry changes. */
export function useEntries(): Entry[] {
  useSyncExternalStore(subscribe, () => version);
  return entries();
}

/** Every live entry of one baby's table, newest first, without switching the shown baby (reports, exports). */
export function entriesOf(tableId: string): Entry[] {
  const out: Entry[] = [];
  for (const id of store.getRowIds(tableId)) {
    const e = parseEntry(id, store.getRow(tableId, id) as Row);
    if (e) out.push(e);
  }
  return out.sort((a, b) => b.at - a.at);
}
