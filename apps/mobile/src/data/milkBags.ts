// The household's freezer stash: rows of `milkBags` in the shared store (@sprig/shared), so a bag added on either
// phone is in both phones' list. In the freezer until it's marked used or thrown out (Tracker.takeOutBag).
import * as Shared from '@sprig/shared';
import { useSyncExternalStore } from 'react';
import { store } from './store';

export type MilkBag = Shared.MilkBag;
export const MILK_BAGS = Shared.MILK_BAGS;

let cache: MilkBag[] | undefined;
const listeners = new Set<() => void>();

function compute(): MilkBag[] {
  const out: MilkBag[] = [];
  for (const id of store.getRowIds(MILK_BAGS)) {
    const bag = Shared.parseMilkBag(id, store.getRow(MILK_BAGS, id));
    if (bag) out.push(bag);
  }
  // Oldest pumped first, as the CDC says to use them; two pumped at once by when they were added.
  return out.sort((a, b) => a.pumpedAt - b.pumpedAt || a.createdAt - b.createdAt);
}

store.addTableListener(MILK_BAGS, () => {
  cache = undefined;
  for (const l of listeners) l();
});

/** Every live bag, oldest pumped first, the ones taken out included. */
export const milkBags = () => (cache ??= compute());

export function useMilkBags(): MilkBag[] {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, milkBags);
}

/** The bags still in the freezer, oldest first: the first is the one to use next. */
export const inFreezer = (bags: readonly MilkBag[]) => bags.filter((b) => !b.out);

/** The bag made from a pump entry, if one was. */
export const bagFromPump = (bags: readonly MilkBag[], pumpId: string) => bags.find((b) => b.pumpId === pumpId);
