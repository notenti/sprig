// A read model over the store: every live entry, parsed once and kept sorted newest first.
// Only rows that changed are re-parsed, so a tap on a two-year log stays cheap.
import { useSyncExternalStore } from 'react';
import { parseEntry, TABLE, type Entry, type Row } from './schema';
import { store } from './store';

const byId = new Map<string, Entry>();
let sorted: Entry[] = [];
let dirty = true;
let version = 0;
const listeners = new Set<() => void>();

function refresh(rowId: string) {
  const row = store.getRow(TABLE, rowId) as Row;
  const entry = Object.keys(row).length ? parseEntry(rowId, row) : null;
  if (entry) byId.set(rowId, entry);
  else byId.delete(rowId);
  dirty = true;
}

let pending = new Set<string>();
store.addRowListener(TABLE, null, (_s, _t, rowId) => pending.add(rowId));
store.addDidFinishTransactionListener(() => {
  if (!pending.size) return;
  for (const id of pending) refresh(id);
  pending = new Set();
  version++;
  for (const l of listeners) l();
});

/** Newest first. The array is replaced, never mutated, when anything changes. */
export function entries(): Entry[] {
  if (dirty) {
    // Rows loaded before this module existed have no listener call yet.
    if (byId.size === 0) for (const id of store.getRowIds(TABLE)) refresh(id);
    sorted = [...byId.values()].sort((a, b) => b.at - a.at);
    dirty = false;
  }
  return sorted;
}

export const entry = (id: string) => byId.get(id) ?? null;

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The whole log, newest first; re-renders when any entry changes. */
export function useEntries(): Entry[] {
  useSyncExternalStore(subscribe, () => version);
  return entries();
}
