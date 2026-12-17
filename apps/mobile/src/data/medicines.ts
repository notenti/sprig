// The household's medicines: rows of `medicines` in the shared store (@sprig/shared), each set up once (name, dose,
// and either the least hours between doses or the times of day it's due) so a dose is one tap, on either phone. A dose is still a `medicine` entry with the
// name and dose; a medicine's doses are the shown baby's entries with its name (case and spaces aside).
import * as Shared from '@sprig/shared';
import { useSyncExternalStore } from 'react';
import { babies, currentBaby, subscribeBabies } from './babies';
import { time } from './format';
import { scopedBaby } from './log';
import { isEvent } from './model';
import { entriesTableOf, parseEntry, type Entry, type EventEntry, type Row } from './schema';
import { getSettings, updateSettings } from './settings';
import { store } from './store';
import * as Tracker from './tracker';

export type Medicine = Shared.Medicine;
export const MEDICINES = Shared.MEDICINES;

/** What a medicine is matched by: its name, lowercased and trimmed. */
export const medicineKey = (name: string) => name.trim().toLowerCase();

let all: Medicine[] | undefined;
/** Each baby's list, by baby id ('' for the first baby), kept until a medicine or the babies change. */
const byBaby = new Map<string, Medicine[]>();
const listeners = new Set<() => void>();

function compute(): Medicine[] {
  const out: Medicine[] = [];
  for (const id of store.getRowIds(MEDICINES)) {
    const m = Shared.parseMedicine(id, store.getRow(MEDICINES, id));
    if (m) out.push(m);
  }
  return out.sort((a, b) => a.createdAt - b.createdAt);
}

function changed() {
  all = undefined;
  byBaby.clear();
  for (const l of listeners) l();
}
store.addTableListener(MEDICINES, changed);
subscribeBabies(changed);

/**
 * The shown baby's medicines (inside `forBaby`, that baby's), oldest first, finished ones included. Two phones setting
 * up the same name at once (offline) make two rows: the older one is the medicine, so a name is listed once.
 */
export function medicines(): Medicine[] {
  const baby = (scopedBaby() ?? currentBaby()).id;
  const cached = byBaby.get(baby ?? '');
  if (cached) return cached;
  const seen = new Set<string>();
  const list = (all ??= compute()).filter((m) => {
    if ((m.babyId ?? null) !== baby || seen.has(medicineKey(m.name))) return false;
    seen.add(medicineKey(m.name));
    return true;
  });
  byBaby.set(baby ?? '', list);
  return list;
}

export function useMedicines(): Medicine[] {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, medicines);
}

/** A medicine's schedule, or null when it's given as needed. */
export const scheduleOf = (m: Medicine) => Shared.scheduleOf(m);

/** Still being given: not finished, and its course, if it has one, isn't over. */
export function isInUse(m: Medicine, now = Date.now()) {
  if (m.finished) return false;
  const s = scheduleOf(m);
  return !(s && Shared.courseIsOver(s, now));
}

/** "8:00 AM", for minutes after midnight. */
export const timeOfDay = (minutes: number) => time(new Date(2000, 0, 1, 0, minutes).getTime());

/** "8:00 AM", "8:00 AM and 8:00 PM", "8:00 AM, 2:00 PM and 8:00 PM". */
export function timesText(times: readonly number[]) {
  const t = times.map(timeOfDay);
  return t.length <= 2 ? t.join(' and ') : `${t.slice(0, -1).join(', ')} and ${t.at(-1)}`;
}

/** "2.5 mL · every 4 h", "5 mL · 8:00 AM and 8:00 PM · 10 days", "Course ended Dec 12": what a medicine is set to. */
export function medicineSummary(m: Medicine, now = Date.now()) {
  const s = scheduleOf(m);
  if (s && !m.finished && Shared.courseIsOver(s, now))
    return `Course ended ${new Date(Shared.courseEnd(s)! - 1).toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
  const when = s
    ? [timesText(s.times), s.days ? `${s.days} ${s.days === 1 ? 'day' : 'days'}` : '']
    : [m.gapHours ? `every ${m.gapHours} h` : ''];
  return [m.dose, ...when].filter(Boolean).join(' · ');
}

/** The shown baby's medicine by this name, or undefined. */
export const findMedicine = (name: string) => {
  const k = medicineKey(name);
  return k ? medicines().find((m) => medicineKey(m.name) === k) : undefined;
};

/** When this medicine was given, in this log. */
export const dosesOf = (log: readonly Entry[], name: string) =>
  log.filter((e) => isEvent(e) && e.kind === 'medicine' && medicineKey(e.name) === medicineKey(name)).map((e) => e.at);

/** The medicine's last dose in this log, or undefined. */
export const lastDoseOf = (log: readonly Entry[], name: string) =>
  log.find((e): e is EventEntry => isEvent(e) && e.kind === 'medicine' && medicineKey(e.name) === medicineKey(name));

/**
 * The hours between doses used to be kept on each phone (settings' `medicineGaps`, by name). Moves each into the
 * household as a medicine of the baby who was given it, once, then clears them here. A name the household already
 * has keeps the household's. Run after the store has loaded.
 */
export function moveLocalGaps() {
  const gaps = Object.entries(getSettings().medicineGaps);
  if (!gaps.length) return;
  // Each baby's latest dose of each medicine, to take the name as written and the dose from.
  const latest = new Map<string, { babyId: string | null; dose: EventEntry }>();
  for (const baby of babies()) {
    const table = entriesTableOf(baby.id);
    for (const id of store.getRowIds(table)) {
      const parsed = parseEntry(id, store.getRow(table, id) as Row);
      if (!parsed || !isEvent(parsed) || parsed.kind !== 'medicine' || !parsed.name) continue;
      const k = medicineKey(parsed.name);
      const was = latest.get(k);
      if (!was || was.dose.at < parsed.at) latest.set(k, { babyId: baby.id, dose: parsed });
    }
  }
  const have = new Set((all ??= compute()).map((m) => `${m.babyId ?? ''}/${medicineKey(m.name)}`));
  store.transaction(() => {
    for (const [k, hours] of gaps) {
      if (typeof hours !== 'number' || !(hours > 0)) continue;
      const found = latest.get(k);
      const babyId = found ? found.babyId : currentBaby().id;
      if (have.has(`${babyId ?? ''}/${k}`)) continue;
      Tracker.addMedicine(
        {
          name: found?.dose.name.trim() ?? k,
          dose: found?.dose.dose.trim() ?? '',
          gapHours: hours,
        },
        babyId,
      );
    }
  });
  updateSettings({ medicineGaps: {} });
}
