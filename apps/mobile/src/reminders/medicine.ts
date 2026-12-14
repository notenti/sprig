// When the next dose of a medicine is allowed: the last dose of it plus the least gap between doses set for it (on
// the household's medicine, so both phones agree). A time, not advice: the gap is whatever the label or pediatrician says.
import { findMedicine, lastDoseOf, medicineKey } from '../data/medicines';
import { isEvent } from '../data/model';
import type { Entry, EventEntry } from '../data/schema';

/** The least hours between doses of this medicine, or null when none is set. */
export function medicineGap(name: string): number | null {
  const gap = findMedicine(name)?.gapHours;
  return typeof gap === 'number' && gap > 0 ? gap : null;
}

/** When the next dose is allowed, or null when there's no gap set or no dose given yet. */
export function nextDoseAt(log: readonly Entry[], name: string): number | null {
  const gap = medicineGap(name);
  const last = lastDoseOf(log, name);
  return gap !== null && last ? last.at + gap * 3600_000 : null;
}

/** Every medicine still in use with a gap set and a dose given, with its last dose and when the next is allowed. */
export function nextDoses(log: readonly Entry[]): { name: string; at: number; last: EventEntry }[] {
  const out: { name: string; at: number; last: EventEntry }[] = [];
  const seen = new Set<string>();
  for (const e of log) {
    if (!isEvent(e) || e.kind !== 'medicine' || !e.name || seen.has(medicineKey(e.name))) continue;
    seen.add(medicineKey(e.name));
    const m = findMedicine(e.name);
    const gap = medicineGap(e.name);
    if (m && !m.finished && gap !== null) out.push({ name: m.name, at: e.at + gap * 3600_000, last: e });
  }
  return out;
}
