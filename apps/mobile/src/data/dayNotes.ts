// Notes for whole days ("First laugh"): rows of `dayNotes` in the shared store (@sprig/shared), one per baby and day,
// so both phones write the same row and History shows one note for the day. Written through Tracker.setDayNote.
import * as Shared from '@sprig/shared';
import { useSyncExternalStore } from 'react';
import { currentBaby, subscribeBabies } from './babies';
import { dateKey } from './schema';
import { store } from './store';

export const DAY_NOTES = Shared.DAY_NOTES;
export type DayNote = Shared.DayNote;

let cache: Map<string, DayNote> | undefined;
const listeners = new Set<() => void>();

/** The shown baby's notes, by day (yyyy-mm-dd). */
function compute(): Map<string, DayNote> {
  const baby = currentBaby().id;
  const out = new Map<string, DayNote>();
  for (const id of store.getRowIds(DAY_NOTES)) {
    const note = Shared.parseDayNote(id, store.getRow(DAY_NOTES, id));
    if (note && (note.babyId ?? null) === baby) out.set(note.day, note);
  }
  return out;
}

function changed() {
  cache = undefined;
  for (const l of listeners) l();
}
store.addTableListener(DAY_NOTES, changed);
subscribeBabies(changed);

/** The shown baby's notes, by day. */
export const dayNotes = () => (cache ??= compute());

/** The note for the day holding `at`, or ''. */
export const dayNoteText = (notes: ReadonlyMap<string, DayNote>, at: number) => notes.get(dateKey(at))?.text ?? '';

export function useDayNotes(): ReadonlyMap<string, DayNote> {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, dayNotes);
}

/** Every baby's notes, oldest day first, for the CSV. */
export function allDayNotes(): DayNote[] {
  const out: DayNote[] = [];
  for (const id of store.getRowIds(DAY_NOTES)) {
    const note = Shared.parseDayNote(id, store.getRow(DAY_NOTES, id));
    if (note) out.push(note);
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
