// The babies a household logs, and which one this phone is showing. The first baby is the store's three baby
// values and its log is the `entries` table, as it always was; each further baby is a row of `babies` with its log
// in `entries:<id>` (@sprig/shared). Which baby is shown is this phone's choice (settings), not the household's.
import * as Shared from '@sprig/shared';
import { useSyncExternalStore } from 'react';
import { apartFrom, faceFromCell, makeFace, type Face } from './face';
import { BABIES, BABY_COLORS, dateFromKey, entriesTableOf, VALUES, type BabyColor, type BabySex } from './schema';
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
  /** The color of the baby's mark (their initial on it), beside their name wherever twins are shown together. */
  color: BabyColor;
  /** Their face, as made in Sprig. A baby from before faces gets one made from their id (never saved until a parent
   *  changes it), apart from their twins'. */
  face: Face;
  /** Whether `face` was made and saved by a parent, not the one Sprig shows until then. */
  faceSaved: boolean;
};

type Stored = Omit<Baby, 'color' | 'face' | 'faceSaved'> & { color: BabyColor | null; face: Face | null };

const isColor = (v: unknown): v is BabyColor => (BABY_COLORS as readonly unknown[]).includes(v);

/**
 * Gives every baby without a color of their own the one for their place in the household (the first baby lilac, the
 * second rose…), so a twin's mark never changes because the other picked one. Only when another baby picked that very
 * color does a baby take the next one nobody has.
 */
function withMarks(list: Stored[]): Baby[] {
  const picked = new Set(list.map((b) => b.color).filter(Boolean));
  const used = new Set(picked);
  const faces: Face[] = list.flatMap((b) => (b.face ? [b.face] : []));
  return list.map((b, i) => {
    const own = BABY_COLORS[i % BABY_COLORS.length];
    const color = b.color ?? (!picked.has(own) ? own : (BABY_COLORS.find((x) => !used.has(x)) ?? own));
    used.add(color);
    if (b.face) return { ...b, color, face: b.face, faceSaved: true };
    const face = apartFrom(makeFace(`baby:${b.id ?? 'first'}`), faces);
    faces.push(face);
    return { ...b, color, face, faceSaved: false };
  });
}

function firstBaby(): Stored {
  const sex = store.getValue(VALUES.babySex);
  const color = store.getValue(VALUES.babyColor);
  return {
    id: null,
    name: ((store.getValue(VALUES.babyName) as string | undefined) ?? '').trim(),
    birth: dateFromKey(store.getValue(VALUES.babyBirthDate)),
    due: dateFromKey(store.getValue(VALUES.babyDueDate)),
    sex: sex === 'girl' || sex === 'boy' ? sex : null,
    color: isColor(color) ? color : null,
    face: faceFromCell(store.getValue(VALUES.babyFace)),
  };
}

function furtherBabies(): Stored[] {
  const out: (Stored & { createdAt: number })[] = [];
  for (const id of store.getRowIds(BABIES)) {
    const b = Shared.parseBaby(id, store.getRow(BABIES, id));
    if (b)
      out.push({
        id: b.id,
        name: b.name.trim(),
        birth: dateFromKey(b.birthDate ?? null),
        due: dateFromKey(b.dueDate ?? null),
        sex: b.sex ?? null,
        color: b.color ?? null,
        face: faceFromCell(b.face),
        createdAt: b.createdAt,
      });
  }
  return out.sort((a, b) => a.createdAt - b.createdAt).map(({ createdAt: _c, ...b }) => b);
}

type State = {
  babies: Baby[];
  current: Baby;
  table: string;
  /** The babies Today shows side by side: twins (or more) born the same day, when this phone shows them together.
   *  Empty when Today shows one baby. */
  together: Baby[];
  /** The current baby's twins, whether or not this phone shows them together: the choices in the switcher. */
  twins: Baby[];
};
let cache: State | undefined;
const listeners = new Set<() => void>();

const bornKey = (b: Baby) => (b.birth === null ? 'none' : new Date(b.birth).toDateString());

function compute(): State {
  const babies = withMarks([firstBaby(), ...furtherBabies()]);
  const { babyId: chosen, together: on } = getSettings();
  // A baby removed on another phone falls back to the first.
  const current = babies.find((b) => b.id === chosen) ?? babies[0];
  const twins = babies.filter((b) => bornKey(b) === bornKey(current));
  return {
    babies,
    current,
    table: entriesTableOf(current.id),
    twins: twins.length > 1 ? twins : [],
    together: on && twins.length > 1 ? twins : [],
  };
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

/** The twins Today shows together, or empty when it shows one baby. */
export const togetherBabies = () => state().together;

/** Show and log for another baby on this phone (and only them). */
export const chooseBaby = (id: string | null) => updateSettings({ babyId: id, together: false });

/** With twins together on Today: the baby the + sheet, Shortcuts and the editors log for. Keeps them together. */
export const pickFor = (id: string | null) => updateSettings({ babyId: id });

/** The baby that was current before the + sheet's For picked another; undefined when it hasn't. */
let pickedFrom: { id: string | null } | undefined;

/** The + sheet's For: logs for this twin until Today is back on its own (`endPickFor`), then the baby that was
 *  current before is again, so a pick there never moves Baby, History or Details to the other twin. */
export function pickForNow(id: string | null) {
  pickedFrom ??= { id: currentBaby().id };
  pickFor(id);
}

/** Today is back with no sheet or editor over it: the + sheet's For pick (if any) is over. */
export function endPickFor() {
  const from = pickedFrom;
  pickedFrom = undefined;
  if (from && currentBaby().id !== from.id) pickFor(from.id);
}

/** Show the current baby's twins together on Today. */
export const chooseTogether = () => updateSettings({ together: true });

/** The shortest start of each baby's name that no other baby's name shares ("Mia", "Max" stay whole; "Ava", "Ben"
 *  become "A", "B"), for where only a letter or two fits. */
export function shortNames(list: Baby[], title: (b: Baby, i: number) => string): string[] {
  const names = list.map(title);
  return names.map((n, i) => {
    for (let k = 1; k <= n.length; k++) {
      const p = n.slice(0, k).toLowerCase();
      if (names.every((o, j) => j === i || !o.toLowerCase().startsWith(p))) return n.slice(0, k);
    }
    return n;
  });
}
