// The babies a household logs, and which one this phone is showing. The first baby is the store's three baby
// values and its log is the `entries` table, as it always was; each further baby is a row of `babies` with its log
// in `entries:<id>` (@sprig/shared). Which baby is shown is this phone's choice (settings), not the household's.
import * as Shared from '@sprig/shared';
import { useSyncExternalStore } from 'react';
import { BABIES, dateFromKey, entriesTableOf, VALUES, type BabySex } from './schema';
import { getSettings, subscribeSettings, updateSettings } from './settings';
import { store } from './store';

/** A baby as the screens see it. `id` is null for the first baby. */
export type Baby = {
  id: string | null;
  name: string;
  birth: number | null;
  /** The day the baby was due, for a baby born early (corrected age). */
  due: number | null;
  sex: BabySex | null;
};

function firstBaby(): Baby {
  const sex = store.getValue(VALUES.babySex);
  return {
    id: null,
    name: ((store.getValue(VALUES.babyName) as string | undefined) ?? '').trim(),
    birth: dateFromKey(store.getValue(VALUES.babyBirthDate)),
    due: dateFromKey(store.getValue(VALUES.babyDueDate)),
    sex: sex === 'girl' || sex === 'boy' ? sex : null,
  };
}

function furtherBabies(): Baby[] {
  const out: (Baby & { createdAt: number })[] = [];
  for (const id of store.getRowIds(BABIES)) {
    const b = Shared.parseBaby(id, store.getRow(BABIES, id));
    if (b)
      out.push({
        id: b.id,
        name: b.name.trim(),
        birth: dateFromKey(b.birthDate ?? null),
        due: dateFromKey(b.dueDate ?? null),
        sex: b.sex ?? null,
        createdAt: b.createdAt,
      });
  }
  return out.sort((a, b) => a.createdAt - b.createdAt).map(({ createdAt: _c, ...b }) => b);
}

let cache: { babies: Baby[]; current: Baby; table: string } | undefined;
const listeners = new Set<() => void>();

function compute() {
  const babies = [firstBaby(), ...furtherBabies()];
  const chosen = getSettings().babyId;
  // A baby removed on another phone falls back to the first.
  const current = babies.find((b) => b.id === chosen) ?? babies[0];
  return { babies, current, table: entriesTableOf(current.id) };
}

function changed() {
  const next = compute();
  const before = cache;
  cache = next;
  if (JSON.stringify(before) !== JSON.stringify(next)) for (const l of listeners) l();
}

store.addValuesListener(changed);
store.addTableListener(BABIES, changed);
subscribeSettings(changed);

const state = () => (cache ??= compute());

/** Every baby, the first one first. */
export const babies = () => state().babies;
/** The baby this phone shows and logs for. */
export const currentBaby = () => state().current;
/** The table the shown baby's entries live in. */
export const currentTable = () => state().table;

export function subscribeBabies(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useBabies() {
  return useSyncExternalStore(subscribeBabies, state);
}

/** Show and log for another baby on this phone. */
export const chooseBaby = (id: string | null) => updateSettings({ babyId: id });
