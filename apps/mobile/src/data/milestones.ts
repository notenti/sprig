// Milestones ticked off: rows of `milestones` in the shared store (@sprig/shared), one per tick, each naming an item
// of the CDC checklist (cdcMilestones.ts) and when it was seen. Two phones ticking the same one offline make two
// rows: the earlier date counts, and unticking removes both.
import * as Shared from '@sprig/shared';
import { useSyncExternalStore } from 'react';
import { currentBaby, subscribeBabies } from './babies';
import { CDC_AGES, CDC_MILESTONES, type CdcMilestone } from './cdcMilestones';
import { store } from './store';

export const MILESTONES = Shared.MILESTONES;

/** A milestone ticked for the shown baby: when it was seen, and every row that ticks it. */
export type Ticked = { at: number; tickId: string; tickIds: string[] };

let all: Shared.MilestoneTick[] | undefined;
let shown: Map<string, Ticked> | undefined;
const listeners = new Set<() => void>();

function compute(): Shared.MilestoneTick[] {
  const out: Shared.MilestoneTick[] = [];
  for (const id of store.getRowIds(MILESTONES)) {
    const t = Shared.parseMilestoneTick(id, store.getRow(MILESTONES, id));
    if (t) out.push(t);
  }
  return out;
}

function changed() {
  all = undefined;
  shown = undefined;
  for (const l of listeners) l();
}
store.addTableListener(MILESTONES, changed);
subscribeBabies(changed);

/** The shown baby's ticked milestones, by milestone id. */
export function tickedMilestones(): Map<string, Ticked> {
  if (shown) return shown;
  const baby = currentBaby().id;
  const map = new Map<string, Ticked>();
  for (const t of (all ??= compute())) {
    if ((t.babyId ?? null) !== baby) continue;
    const was = map.get(t.milestone);
    if (!was) map.set(t.milestone, { at: t.at, tickId: t.id, tickIds: [t.id] });
    else {
      was.tickIds.push(t.id);
      if (t.at < was.at) Object.assign(was, { at: t.at, tickId: t.id });
    }
  }
  shown = map;
  return map;
}

export function useTickedMilestones(): Map<string, Ticked> {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, tickedMilestones);
}

const MONTH = 30.4375 * 86_400_000;

/** The checklist age a baby of this birth date is working toward: the first at or after their age, else the last. */
export function ageFor(birth: number | null, now = Date.now()): number {
  if (birth === null) return CDC_AGES[0].months;
  const m = (now - birth) / MONTH;
  return (CDC_AGES.find((a) => a.months >= m) ?? CDC_AGES.at(-1)!).months;
}

/** Ticked milestones, oldest checklist age first and in the checklist's order, with when each was seen. */
export function tickedList(ticked: Map<string, Ticked>): (CdcMilestone & { at: number })[] {
  return CDC_MILESTONES.flatMap((m) => {
    const t = ticked.get(m.id);
    return t ? [{ ...m, at: t.at }] : [];
  });
}
