// When the next dose of a medicine is allowed: the last dose of it plus the least gap between doses the person set
// for it (kept on this phone, by name). A time, not advice: the gap is whatever the label or pediatrician says.
import { isEvent } from '../data/model';
import type { Entry, EventEntry } from '../data/schema';
import { getSettings, updateSettings } from '../data/settings';

const key = (name: string) => name.trim().toLowerCase();

/** The least hours between doses of this medicine, or null when none is set. */
export function medicineGap(name: string): number | null {
  const gap = getSettings().medicineGaps[key(name)];
  return typeof gap === 'number' && gap > 0 ? gap : null;
}

export function setMedicineGap(name: string, hours: number | null) {
  const k = key(name);
  if (!k) return;
  const { [k]: _old, ...rest } = getSettings().medicineGaps;
  updateSettings({ medicineGaps: hours !== null && hours > 0 ? { ...rest, [k]: hours } : rest });
}

const lastDose = (log: readonly Entry[], name: string) =>
  log.find((e): e is EventEntry => isEvent(e) && e.kind === 'medicine' && key(e.name) === key(name));

/** When the next dose is allowed, or null when there's no gap set or no dose given yet. */
export function nextDoseAt(log: readonly Entry[], name: string): number | null {
  const gap = medicineGap(name);
  const last = lastDose(log, name);
  return gap !== null && last ? last.at + gap * 3600_000 : null;
}

/** Every medicine with a gap set and a dose given, with its last dose and when the next is allowed. */
export function nextDoses(log: readonly Entry[]): { name: string; at: number; last: EventEntry }[] {
  const out: { name: string; at: number; last: EventEntry }[] = [];
  const seen = new Set<string>();
  for (const e of log) {
    if (!isEvent(e) || e.kind !== 'medicine' || !e.name || seen.has(key(e.name))) continue;
    seen.add(key(e.name));
    const gap = medicineGap(e.name);
    if (gap !== null) out.push({ name: e.name, at: e.at + gap * 3600_000, last: e });
  }
  return out;
}
