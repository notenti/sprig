// When a medicine is next given. As needed: the next dose is allowed the least gap set for it after the last one.
// On a schedule: it's due at its times of day (@sprig/shared's doses.ts says which dose covers which time). Both are
// set on the household's medicine, so both phones agree. Times, not advice: what the label or pediatrician says.
import { courseDay, dueTimes, slotsAround } from '@sprig/shared';
import { ago, time, timeOnDay } from '../data/format';
import { dosesOf, findMedicine, isInUse, lastDoseOf, medicineKey, medicines, scheduleOf, type Medicine } from '../data/medicines';
import { isEvent } from '../data/model';
import type { Entry, EventEntry } from '../data/schema';

const MIN = 60_000;
/** A dose due this soon can be given from To do; one given before then (but nearer this time than the last) still counts. */
const DUE_SOON = 120 * MIN;
/** How long after its time a dose reads "Due now" before it reads late. */
const LATE_AFTER = 15 * MIN;

/** The least hours between doses of this medicine, or null when none is set (or it's on a schedule). */
export function medicineGap(name: string): number | null {
  const m = findMedicine(name);
  const gap = m?.gapHours;
  return m && !scheduleOf(m) && typeof gap === 'number' && gap > 0 ? gap : null;
}

/** When the next dose is allowed, or null when there's no gap set or no dose given yet. */
export function nextDoseAt(log: readonly Entry[], name: string): number | null {
  const gap = medicineGap(name);
  const last = lastDoseOf(log, name);
  return gap !== null && last ? last.at + gap * 3600_000 : null;
}

/** Every medicine given as needed, still in use, with a gap set and a dose given: its last dose and when the next is allowed. */
export function nextDoses(log: readonly Entry[]): { name: string; at: number; last: EventEntry }[] {
  const out: { name: string; at: number; last: EventEntry }[] = [];
  const seen = new Set<string>();
  for (const e of log) {
    if (!isEvent(e) || e.kind !== 'medicine' || !e.name || seen.has(medicineKey(e.name))) continue;
    seen.add(medicineKey(e.name));
    const m = findMedicine(e.name);
    const gap = medicineGap(e.name);
    if (m && isInUse(m) && gap !== null) out.push({ name: m.name, at: e.at + gap * 3600_000, last: e });
  }
  return out;
}

/**
 * Where a medicine on a schedule stands: its dose just given (`given`, with the next due time, null after the last
 * of the course), one to give (`due`, `late` once it's past its time), or `starts` before the course does. Null when
 * it's not on a schedule or not in use.
 */
export type DueState =
  | { kind: 'given'; at: number; next: number | null; day: string }
  | { kind: 'due'; due: number; late: boolean; day: string }
  | { kind: 'starts'; due: number; day: string };

export function dueState(log: readonly Entry[], m: Medicine, now: number): DueState | null {
  const s = scheduleOf(m);
  if (!s || !isInUse(m, now)) return null;
  const c = courseDay(s, now);
  const day = c ? `day ${c.day} of ${c.of}` : '';
  const { previous, current, next } = slotsAround(s, dosesOf(log, m.name), now);
  if (!current) return next ? { kind: 'starts', due: next.due, day } : null;
  if (current.given !== null) return { kind: 'given', at: current.given, next: next?.due ?? null, day };
  // A time that came before the medicine was set up was never asked for: it starts with the next one.
  if (current.due < m.createdAt) return next ? { kind: 'starts', due: next.due, day } : null;
  // Not long before its time, or with the last one missed, it's the one to give; until then the last one stays checked off.
  if (now >= current.due - DUE_SOON || previous?.given == null) return { kind: 'due', due: current.due, late: now > current.due + LATE_AFTER, day };
  return { kind: 'given', at: previous.given, next: current.due, day };
}

/** "Due at 8:00 PM · day 3 of 10", "Due now", "Due 20m ago", "Given at 8:05 AM · next 8:00 PM". Short enough to sit
 * beside a button: a given dose's next time is less than a day off, so it goes without its day. */
export function dueCaption(d: DueState, now: number) {
  if (d.kind === 'given') return `Given at ${time(d.at)} · ${d.next === null ? 'the last dose' : `next ${time(d.next)}`}`;
  // Its first dose may be tomorrow, which today's day of the course would misname.
  if (d.kind === 'starts') return `First dose ${timeOnDay(d.due, now)}`;
  const what =
    d.late
          ? `Due ${ago(d.due, now)}`
          : d.due <= now
            ? 'Due now'
            : `Due at ${timeOnDay(d.due, now)}`;
  return d.day ? `${what} · ${d.day}` : what;
}

/** The shown baby's medicines on a schedule and in use, with where each stands. */
export function scheduledMedicines(log: readonly Entry[], now: number): { medicine: Medicine; state: DueState }[] {
  const out: { medicine: Medicine; state: DueState }[] = [];
  for (const m of medicines()) {
    const state = dueState(log, m, now);
    if (state) out.push({ medicine: m, state });
  }
  return out;
}

/** The times doses are due from now until `until`, for each medicine on a schedule, leaving out one already given. */
export function dueDoses(log: readonly Entry[], now: number, until: number): { medicine: Medicine; at: number }[] {
  const out: { medicine: Medicine; at: number }[] = [];
  for (const m of medicines()) {
    const s = scheduleOf(m);
    if (!s || !isInUse(m, now)) continue;
    const { current } = slotsAround(s, dosesOf(log, m.name), now);
    for (const at of dueTimes(s, now, until)) {
      if (current?.due === at && current.given !== null) continue;
      out.push({ medicine: m, at });
    }
  }
  return out;
}
