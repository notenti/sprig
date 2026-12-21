// A household's log is one TinyBase MergeableStore: every entry of the first baby is a row in the `entries`
// table, and that baby's profile is three store values (more hold the household's pediatrician). A household with more than one baby keeps each further
// baby as a row of `babies` and that baby's entries in a table of their own, `entries:<baby id>`, so a phone on an
// older build (which reads only `entries`) never mixes two babies' logs. The household's one-off reminders are rows
// of `reminders`, the medicines it gives are rows of `medicines`, the milestones ticked off are rows of
// `milestones`, and its freezer stash rows of `milkBags`; an older build reads none of them. Two phones merge it cell by cell, so this file is the one place that says
// which cells exist, what each may hold, and which belong to which kind.
//
// Raw values came from the original Swift app's enums and never change: they are stored, synced to phones on
// older builds, and exported. Amounts are metric: mL, kg, cm, °C. Times are ms since 1970.

export const ENTRIES = 'entries';

export const BABIES = 'babies';
/** The household's one-off reminders: every phone in the household reminds at each one's time. */
export const REMINDERS = 'reminders';
/** The household's medicines: each set up once (its dose, the least hours between doses) and given from a list. */
export const MEDICINES = 'medicines';
/** The household's milestone ticks: one row each time a parent ticks a developmental milestone, dated. */
export const MILESTONES = 'milestones';
/**
 * The household's freezer stash: bags of pumped breast milk, each in the freezer until it's used or thrown out. A
 * table of its own, not an entry kind: a bag is something kept for weeks, not something that happened, and an older
 * build reads an unknown kind as a broken entry but ignores a table it doesn't know.
 */
export const MILK_BAGS = 'milkBags';
/**
 * The household's notes for whole days ("First laugh"): one row per baby and day, its id made from the two
 * (`dayNoteId`), so two phones writing the same day's note write one row and merge cell by cell. A table of its own,
 * not an entry kind: it belongs to a day, not to a moment, and an older build ignores a table it doesn't know.
 */
export const DAY_NOTES = 'dayNotes';
/** The table of a further baby's entries. The first baby's are in `entries`. */
export const entriesTableOf = (babyId: string | null): string => (babyId === null ? ENTRIES : `${ENTRIES}:${babyId}`);
/** The baby a table of entries belongs to: null for `entries`, undefined for a table that isn't one. */
export function babyOfTable(tableId: string): string | null | undefined {
  if (tableId === ENTRIES) return null;
  const id = tableId.startsWith(`${ENTRIES}:`) ? tableId.slice(ENTRIES.length + 1) : '';
  return isEntryId(id) ? id : undefined;
}

export const KINDS = [
  'feed',
  'diaper',
  'bottle',
  'pump',
  'medicine',
  'temperature',
  'growth',
  'tummyTime',
  'bath',
  'sleep',
  'solids',
  'potty',
  'question',
  'vaccine',
  'other',
  'symptom',
] as const;
export const SIDES = ['left', 'right'] as const;
/** Small, medium, large. */
export const DIAPER_AMOUNTS = [0, 1, 2] as const;
export const POOP_COLORS = ['yellow', 'green', 'brown', 'black', 'red', 'white'] as const;
export const POOP_CONSISTENCIES = ['runny', 'loose', 'seedy', 'soft', 'hard', 'mucousy'] as const;
/** `mixed`: breast milk and formula in one bottle. */
export const BOTTLE_CONTENTS = ['breastMilk', 'formula', 'mixed'] as const;
export const TEMPERATURE_METHODS = ['rectal', 'armpit', 'ear', 'forehead'] as const;
export const BABY_SEXES = ['girl', 'boy'] as const;
/** A baby's own color, for the mark beside their name (never a button or tile: those keep their family's color). */
export const BABY_COLORS = ['lilac', 'rose', 'slate', 'sand'] as const;
export const SLEEP_PLACES = ['crib', 'bassinet', 'bed', 'arms', 'carrier', 'stroller', 'car'] as const;
/** A sleep the parent marked as a nap or the night, over the time-of-day rule (an early waking, a late nap). */
export const SLEEP_TYPES = ['nap', 'night'] as const;
/** A symptom noticed while the baby is unwell, or teething. Quick picks; anything else is Something else. */
export const SYMPTOMS = ['spitUp', 'vomit', 'cough', 'congestion', 'rash', 'teething'] as const;
/** How a sleep went: settled, fussy, or woke a lot. */
export const SLEEP_QUALITIES = ['settled', 'fussy', 'wokeOften'] as const;
/**
 * What helped a baby who stirred during a sleep back down (a resettle): held, rocked, a pat or a shush, the pacifier,
 * fed, moved somewhere else, or nothing (settled on their own).
 */
export const SLEEP_HELPS = ['held', 'rocked', 'patted', 'pacifier', 'fed', 'moved', 'onOwn'] as const;
export const SOLIDS_AMOUNTS = ['taste', 'some', 'lots'] as const;
export const SOLIDS_REACTIONS = ['liked', 'okay', 'disliked'] as const;
export const POTTY_OUTCOMES = ['potty', 'accident'] as const;
/** What became of a bag taken out of the freezer. */
export const MILK_BAG_OUTS = ['used', 'thrownOut'] as const;

export type Kind = (typeof KINDS)[number];
export type Side = (typeof SIDES)[number];
export type SleepHelp = (typeof SLEEP_HELPS)[number];
export type SleepType = (typeof SLEEP_TYPES)[number];
export type Symptom = (typeof SYMPTOMS)[number];
export type BabySex = (typeof BABY_SEXES)[number];
export type BabyColor = (typeof BABY_COLORS)[number];

/** A row id: a lowercase UUID. Always lowercase. */
export type EntryId = string & { readonly __brand: 'EntryId' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/**
 * The most characters a text cell or profile value may hold (a note, a medicine, a name). The server refuses longer,
 * and a refused write is undone on the phone, so the app's text fields stop at it.
 */
export const MAX_TEXT = 4_000;

export const isEntryId = (id: string): id is EntryId => UUID.test(id);

/** One turn on a side within a feed. `end` is absent while that side is running. */
export type Segment = { side: Side; start: number; end?: number };
/**
 * A time the baby stirred during a sleep and was settled back down: from `start` to `end` (absent if it wasn't timed),
 * and what helped (`SLEEP_HELPS`, any number of them, none if not said). Part of the sleep: it doesn't change its length.
 */
export type SleepResettle = { start: number; end?: number; helped: SleepHelp[] };

type Choices = readonly [string | number, ...(string | number)[]];
/** `segments` and `resettles` are JSON strings, `date` is yyyy-mm-dd, and a tuple is the list of allowed values. */
type CellType = 'string' | 'number' | 'boolean' | 'segments' | 'resettles' | 'date' | Choices;
type CellSpec = { readonly type: CellType; readonly optional: boolean };

const required = <T extends CellType>(type: T) => ({ type, optional: false as const });
/** Null or absent when it wasn't recorded. Clearing it writes null, because the server refuses removing a cell. */
const optional = <T extends CellType>(type: T) => ({ type, optional: true as const });

/** Every entry has these. `at` is Feed.start, Diaper.date or Event.date. Deletes are soft: `deleted` is true. */
const COMMON_CELLS = {
  at: required('number'),
  deleted: required('boolean'),
  note: required('string'),
};

/**
 * Who logged an entry, written once when it's made and never by an edit, so entryToRow leaves them out (an edit by
 * someone else keeps the first author). Entries from before these cells, or made on a phone that isn't signed in,
 * have neither: unattributed. `loggedBy` is a household member's UserId (`google:<sub>` or `apple:<sub>`);
 * `loggedByName` is the name of someone without an account: a caregiver link's caregiver, or an imported "logged by".
 */
const ATTRIBUTION_CELLS = { loggedBy: optional('string'), loggedByName: optional('string'), zone: optional('string') };

/**
 * Each kind's own cells. A feed's segments are one cell, so its sides never half-merge. `endAt` is absent or
 * null while the feed runs. `nextSide` is the side a parent picked for the next feed to start on, set after Done;
 * absent, the next feed starts where this one left off.
 */
const KIND_CELLS = {
  /** `amountML`: what a weighed feed took (weighed before and after), when the parent noted it. */
  feed: {
    endAt: optional('number'),
    segments: required('segments'),
    nextSide: optional(SIDES),
    amountML: optional('number'),
  },
  diaper: {
    pee: required('boolean'),
    poop: required('boolean'),
    peeAmount: optional(DIAPER_AMOUNTS),
    poopAmount: optional(DIAPER_AMOUNTS),
    poopColor: optional(POOP_COLORS),
    poopConsistency: optional(POOP_CONSISTENCIES),
    /** A blowout or a leak: it got past the diaper. */
    leak: optional('boolean'),
  },
  bottle: {
    amountML: optional('number'),
    contents: optional(BOTTLE_CONTENTS),
    durationSeconds: optional('number'),
  },
  pump: {
    leftML: optional('number'),
    rightML: optional('number'),
    durationSeconds: optional('number'),
  },
  medicine: { name: required('string'), dose: required('string') },
  temperature: { temperatureC: optional('number'), method: optional(TEMPERATURE_METHODS) },
  /** `wellVisit` is true for measurements taken at a well-child checkup (absent or null for any other weigh-in). */
  growth: {
    weightKG: optional('number'),
    lengthCM: optional('number'),
    headCM: optional('number'),
    wellVisit: optional('boolean'),
  },
  tummyTime: { durationSeconds: optional('number') },
  bath: {},
  /**
   * `durationSeconds` is absent or null while the baby is still asleep. `resettles` are the times the baby stirred and
   * was settled back down, one cell so two phones' lists never half-merge, as a feed's segments.
   */
  sleep: {
    durationSeconds: optional('number'),
    place: optional(SLEEP_PLACES),
    sleepQuality: optional(SLEEP_QUALITIES),
    resettles: optional('resettles'),
    /** Absent or null: nap or night goes by the time of day. */
    sleepType: optional(SLEEP_TYPES),
  },
  /** `foods` as typed, comma-separated: "Avocado, banana". */
  solids: {
    foods: required('string'),
    solidsAmount: optional(SOLIDS_AMOUNTS),
    reaction: optional(SOLIDS_REACTIONS),
    possibleAllergy: optional('boolean'),
  },
  potty: {
    pee: required('boolean'),
    poop: required('boolean'),
    outcome: required(POTTY_OUTCOMES),
    prompted: optional('boolean'),
  },
  /** Something to ask the doctor at the next visit. `at` is when it was noted; `askedAt` is absent or null until it's asked. */
  question: { text: required('string'), askedAt: optional('number') },
  /** A vaccine given: `at` is the day, `name` as the record card says it, `lot` the lot number if noted. No schedule. */
  vaccine: { name: required('string'), lot: optional('string') },
  /** Something else the parent named ("Nails", "Sunscreen"): `name` as typed. An older build doesn't know the kind and
   * skips the row. */
  other: { name: required('string') },
  /** A symptom (`SYMPTOMS`) noticed at `at`. An older build doesn't know the kind and skips the row. */
  symptom: { symptom: required(SYMPTOMS) },
} as const satisfies Record<Kind, Record<string, CellSpec>>;

/** A further baby (the first baby is the store values below). Deletes are soft, like entries. */
const BABY_CELLS = {
  name: required('string'),
  birthDate: optional('date'),
  /** The day the baby was due, for a baby born early: shown as a corrected age beside the real one. */
  dueDate: optional('date'),
  sex: optional(BABY_SEXES),
  /** The color of the baby's mark (their initial on it): absent, a default by their place in the household. */
  color: optional(BABY_COLORS),
  /**
   * The baby's face, as the parent made it in Sprig (JSON of its parts, `{"v":1,"skin":2,…}`): absent, the mark is
   * their initial on their color. The parts are kept, not a seed, so a later build never redraws a baby. An older build
   * ignores it.
   */
  face: optional('string'),
  createdAt: required('number'),
  deleted: required('boolean'),
} as const satisfies Record<string, CellSpec>;

/** A one-off reminder: what it's for and when. Every phone in the household reminds at `at`. Deletes are soft. */
const REMINDER_CELLS = {
  at: required('number'),
  title: required('string'),
  createdAt: required('number'),
  deleted: required('boolean'),
} as const satisfies Record<string, CellSpec>;

/**
 * A medicine the household gives. A dose is still a `medicine` entry carrying the name and dose, so History, export
 * and older builds read it as before; a medicine's doses are the entries with its name. `babyId` is null for the
 * first baby. `finished` takes it off the list without touching its doses. Deletes are soft.
 */
const MEDICINE_CELLS = {
  name: required('string'),
  dose: required('string'),
  gapHours: optional('number'),
  /** On a schedule: the times of day it's due, as JSON minutes after midnight ("[480,1200]"). Absent: as needed. */
  times: optional('string'),
  /** The local midnight of the course's first day (ms). */
  startDay: optional('number'),
  /** How many days the course lasts from `startDay`. Absent: ongoing. */
  days: optional('number'),
  babyId: optional('string'),
  finished: optional('boolean'),
  createdAt: required('number'),
  deleted: required('boolean'),
} as const satisfies Record<string, CellSpec>;

/**
 * A developmental milestone ticked off: which one (the app's id for an item of the CDC checklist, like
 * "6m-rolls-tummy-to-back") and when it was seen. `babyId` is null for the first baby. Unticking is a soft delete.
 */
const MILESTONE_CELLS = {
  milestone: required('string'),
  at: required('number'),
  babyId: optional('string'),
  createdAt: required('number'),
  deleted: required('boolean'),
} as const satisfies Record<string, CellSpec>;

/**
 * A bag in the freezer stash: how much (mL) and when it was pumped. `out` and `outAt` say when it left the freezer and
 * whether it was used or thrown out; absent, it's still in. `pumpId` is the pump entry it came from, if any. The stash
 * is the household's, shared by its babies. Deletes are soft.
 */
const MILK_BAG_CELLS = {
  amountML: required('number'),
  pumpedAt: required('number'),
  pumpId: optional('string'),
  out: optional(MILK_BAG_OUTS),
  outAt: optional('number'),
  createdAt: required('number'),
  deleted: required('boolean'),
} as const satisfies Record<string, CellSpec>;

/**
 * A note for a whole day: `day` is the local calendar day (yyyy-mm-dd) it's about, `babyId` null for the first baby.
 * Clearing the text deletes it softly. The row id is `dayNoteId(babyId, day)`.
 */
const DAY_NOTE_CELLS = {
  day: required('date'),
  text: required('string'),
  babyId: optional('string'),
  createdAt: required('number'),
  deleted: required('boolean'),
} as const satisfies Record<string, CellSpec>;

const VALUES = {
  babyBirthDate: optional('date'),
  /** The first baby's due date, as `dueDate` on a further baby. */
  babyDueDate: optional('date'),
  babySex: optional(BABY_SEXES),
  babyName: optional('string'),
  /** The first baby's mark color, as `color` on a further baby. */
  babyColor: optional(BABY_COLORS),
  /** The first baby's face, as `face` on a further baby. */
  babyFace: optional('string'),
  /**
   * The household's pediatrician, Doctor's contact card: as typed, each optional. Phones are dialled from their
   * digits; the address opens in Maps.
   */
  doctorName: optional('string'),
  doctorPractice: optional('string'),
  doctorPhone: optional('string'),
  doctorAfterHours: optional('string'),
  doctorAddress: optional('string'),
  doctorWebsite: optional('string'),
  doctorNotes: optional('string'),
  /**
   * The baby's night, in minutes after midnight (7 PM and 6 AM unless set): a sleep starting in it is night sleep,
   * and the feed reminder's night gap and History's nights follow it.
   */
  nightFrom: optional('number'),
  nightUntil: optional('number'),
  /**
   * What each parent goes by, as they said in Welcome ("Mama", "Dad", a name): JSON, `{ "<user id>": "<name>" }`. A
   * partner's notes and Who did what say it instead of "Your partner". An older build ignores it.
   */
  memberNames: optional('string'),
} as const satisfies Record<string, CellSpec>;

type TypeOf<T extends CellType> = T extends 'string' | 'date'
  ? string
  : T extends 'number'
    ? number
    : T extends 'boolean'
      ? boolean
      : T extends 'segments'
        ? Segment[]
        : T extends 'resettles'
          ? SleepResettle[]
          : T extends Choices
            ? T[number]
            : never;
type Fields<S extends Record<string, CellSpec>> = {
  [C in keyof S as S[C]['optional'] extends true ? never : C]: TypeOf<S[C]['type']>;
} & {
  [C in keyof S as S[C]['optional'] extends true ? C : never]?: TypeOf<S[C]['type']>;
};
type Simplify<T> = { [K in keyof T]: T[K] } & {};

export type Baby = Simplify<{ id: EntryId } & Fields<typeof BABY_CELLS>>;

export type Reminder = Simplify<{ id: EntryId } & Fields<typeof REMINDER_CELLS>>;

export type Medicine = Simplify<{ id: EntryId } & Fields<typeof MEDICINE_CELLS>>;

export type MilestoneTick = Simplify<{ id: EntryId } & Fields<typeof MILESTONE_CELLS>>;

export type MilkBag = Simplify<{ id: EntryId } & Fields<typeof MILK_BAG_CELLS>>;

export type DayNote = Simplify<{ id: EntryId } & Fields<typeof DAY_NOTE_CELLS>>;

export type EntryOf<K extends Kind> = Simplify<
  { id: EntryId; kind: K } & Fields<typeof COMMON_CELLS> &
    Fields<(typeof KIND_CELLS)[K]> &
    Fields<typeof ATTRIBUTION_CELLS>
>;
/** A parsed entry. Optional fields that weren't recorded are absent. */
export type Entry = { [K in Kind]: EntryOf<K> }[Kind];

/** A row as `entryToRow` writes it: TinyBase cells, with null for an optional field that wasn't recorded. */
export type EntryRow = Record<string, string | number | boolean | null>;

/** The cells an edit writes: every cell of the kind, but not who logged it. */
const cellsOf = (kind: Kind): Record<string, CellSpec> => ({
  ...COMMON_CELLS,
  ...KIND_CELLS[kind],
});
/** The cells a stored row is read from. */
const readCellsOf = (kind: Kind): Record<string, CellSpec> => ({
  ...cellsOf(kind),
  ...ATTRIBUTION_CELLS,
});

/** Every cell id in the table. A cell shared by kinds, like `durationSeconds`, must mean the same in each. */
const CELLS = new Map<string, CellSpec>([['kind', required(KINDS)]]);
for (const cells of [COMMON_CELLS, ATTRIBUTION_CELLS, ...Object.values<Record<string, CellSpec>>(KIND_CELLS)]) {
  for (const [cellId, spec] of Object.entries(cells)) {
    const seen = CELLS.get(cellId);
    if (seen && (seen.type !== spec.type || seen.optional !== spec.optional)) {
      throw new Error(`Cell ${cellId} has two different specs`);
    }
    CELLS.set(cellId, spec);
  }
}

const isTime = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isOneOf = <T extends Choices>(choices: T, value: unknown): value is T[number] =>
  choices.some((choice) => choice === value);
const isKind = (value: unknown): value is Kind => isOneOf(KINDS, value);

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  // A day that doesn't exist (the 32nd) is an invalid Date, whose toISOString throws.
  const time = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(time.getTime()) && time.toISOString().startsWith(value);
}

function parseSegments(json: string): Segment[] | undefined {
  let list: unknown;
  try {
    list = JSON.parse(json);
  } catch {
    return undefined;
  }
  if (!Array.isArray(list)) return undefined;
  const segments: Segment[] = [];
  for (const item of list) {
    if (typeof item !== 'object' || item === null) return undefined;
    const { side, start, end, ...extra }: Record<string, unknown> = item;
    if (Object.keys(extra).length > 0 || !isOneOf(SIDES, side) || !isTime(start)) return undefined;
    if (end === undefined) segments.push({ side, start });
    else if (isTime(end)) segments.push({ side, start, end });
    else return undefined;
  }
  return segments;
}

function parseResettles(json: string): SleepResettle[] | undefined {
  let list: unknown;
  try {
    list = JSON.parse(json);
  } catch {
    return undefined;
  }
  if (!Array.isArray(list)) return undefined;
  const resettles: SleepResettle[] = [];
  for (const item of list) {
    if (typeof item !== 'object' || item === null) return undefined;
    const { start, end, helped, ...extra }: Record<string, unknown> = item;
    if (Object.keys(extra).length > 0 || !isTime(start)) return undefined;
    if (!Array.isArray(helped) || !helped.every((h) => isOneOf(SLEEP_HELPS, h))) return undefined;
    if (end === undefined) resettles.push({ start, helped });
    else if (isTime(end) && end >= start) resettles.push({ start, end, helped });
    else return undefined;
  }
  return resettles;
}

/** Whether a present, non-null cell or value holds its type. Numbers are finite and never negative. */
function isOfType(type: CellType, value: unknown): boolean {
  switch (type) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return isTime(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'segments':
      return typeof value === 'string' && parseSegments(value) !== undefined;
    case 'resettles':
      return typeof value === 'string' && parseResettles(value) !== undefined;
    case 'date':
      return typeof value === 'string' && isDate(value);
    default:
      return isOneOf(type, value);
  }
}

const isValid = (spec: CellSpec | undefined, value: unknown) =>
  spec !== undefined && value !== undefined && (value === null ? spec.optional : isOfType(spec.type, value));

/**
 * Whether a phone may write this cell: a known cell of a baby's entries table, of `babies`, `reminders`, `medicines`, `milestones`, `milkBags` or `dayNotes`, on a lowercase UUID
 * row, holding its type. `undefined` means removing the cell, which is refused, so deletes stay soft and rows stay
 * whole.
 */
export function isValidCell(tableId: string, rowId: string, cellId: string, cell: unknown): boolean {
  if (!isEntryId(rowId)) return false;
  if (tableId === BABIES)
    return isValid(Object.hasOwn(BABY_CELLS, cellId) ? BABY_CELLS[cellId as keyof typeof BABY_CELLS] : undefined, cell);
  if (tableId === REMINDERS)
    return isValid(
      Object.hasOwn(REMINDER_CELLS, cellId) ? REMINDER_CELLS[cellId as keyof typeof REMINDER_CELLS] : undefined,
      cell,
    );
  if (tableId === MEDICINES)
    return isValid(
      Object.hasOwn(MEDICINE_CELLS, cellId) ? MEDICINE_CELLS[cellId as keyof typeof MEDICINE_CELLS] : undefined,
      cell,
    );
  if (tableId === MILESTONES)
    return isValid(
      Object.hasOwn(MILESTONE_CELLS, cellId) ? MILESTONE_CELLS[cellId as keyof typeof MILESTONE_CELLS] : undefined,
      cell,
    );
  if (tableId === MILK_BAGS)
    return isValid(
      Object.hasOwn(MILK_BAG_CELLS, cellId) ? MILK_BAG_CELLS[cellId as keyof typeof MILK_BAG_CELLS] : undefined,
      cell,
    );
  if (tableId === DAY_NOTES)
    return isValid(
      Object.hasOwn(DAY_NOTE_CELLS, cellId) ? DAY_NOTE_CELLS[cellId as keyof typeof DAY_NOTE_CELLS] : undefined,
      cell,
    );
  return babyOfTable(tableId) !== undefined && isValid(CELLS.get(cellId), cell);
}

/** Reads a stored row of `babies`, or null for a deleted or broken one. */
export function parseBaby(id: string, row: Readonly<Record<string, unknown>>): Baby | null {
  if (!isEntryId(id)) return null;
  const baby: Record<string, unknown> = { id };
  for (const [cellId, spec] of Object.entries<CellSpec>(BABY_CELLS)) {
    const cell = row[cellId];
    if (cell === undefined || cell === null) {
      if (spec.optional) continue;
      return null;
    }
    if (!isOfType(spec.type, cell)) return null;
    baby[cellId] = cell;
  }
  return baby.deleted ? null : (baby as Baby);
}

/** A baby's row: every cell, null for what isn't set. */
export function babyToRow(baby: Baby): EntryRow {
  const fields: Readonly<Record<string, unknown>> = baby;
  return Object.fromEntries(
    Object.keys(BABY_CELLS).map((cellId) => [cellId, (fields[cellId] ?? null) as EntryRow[string]]),
  );
}

/** Reads a stored row of `reminders`, or null for a deleted or broken one. */
export function parseReminder(id: string, row: Readonly<Record<string, unknown>>): Reminder | null {
  if (!isEntryId(id)) return null;
  const reminder: Record<string, unknown> = { id };
  for (const [cellId, spec] of Object.entries<CellSpec>(REMINDER_CELLS)) {
    const cell = row[cellId];
    if (cell === undefined || cell === null || !isOfType(spec.type, cell)) return null;
    reminder[cellId] = cell;
  }
  return reminder.deleted ? null : (reminder as Reminder);
}

/** A reminder's row: every cell. */
export function reminderToRow(reminder: Reminder): EntryRow {
  return {
    at: reminder.at,
    title: reminder.title,
    createdAt: reminder.createdAt,
    deleted: reminder.deleted,
  };
}

/** Reads a stored row of `medicines`, or null for a deleted or broken one. Optional cells not set are absent. */
export function parseMedicine(id: string, row: Readonly<Record<string, unknown>>): Medicine | null {
  if (!isEntryId(id)) return null;
  const medicine: Record<string, unknown> = { id };
  for (const [cellId, spec] of Object.entries<CellSpec>(MEDICINE_CELLS)) {
    const cell = row[cellId];
    if (cell === undefined || cell === null) {
      if (spec.optional) continue;
      return null;
    }
    if (!isOfType(spec.type, cell)) return null;
    medicine[cellId] = cell;
  }
  return medicine.deleted ? null : (medicine as Medicine);
}

/** A medicine's row: every cell, null for what isn't set. */
export function medicineToRow(medicine: Medicine): EntryRow {
  const fields: Readonly<Record<string, unknown>> = medicine;
  return Object.fromEntries(
    Object.keys(MEDICINE_CELLS).map((cellId) => [cellId, (fields[cellId] ?? null) as EntryRow[string]]),
  );
}

/** Reads a stored row of `milestones`, or null for an unticked or broken one. */
export function parseMilestoneTick(id: string, row: Readonly<Record<string, unknown>>): MilestoneTick | null {
  if (!isEntryId(id)) return null;
  const tick: Record<string, unknown> = { id };
  for (const [cellId, spec] of Object.entries<CellSpec>(MILESTONE_CELLS)) {
    const cell = row[cellId];
    if (cell === undefined || cell === null) {
      if (spec.optional) continue;
      return null;
    }
    if (!isOfType(spec.type, cell)) return null;
    tick[cellId] = cell;
  }
  return tick.deleted || tick.milestone === '' ? null : (tick as MilestoneTick);
}

/** A milestone tick's row: every cell, null for what isn't set. */
export function milestoneTickToRow(tick: MilestoneTick): EntryRow {
  const fields: Readonly<Record<string, unknown>> = tick;
  return Object.fromEntries(
    Object.keys(MILESTONE_CELLS).map((cellId) => [cellId, (fields[cellId] ?? null) as EntryRow[string]]),
  );
}

/** Reads a stored row of `milkBags`, or null for a deleted or broken one. Optional cells not set are absent. */
export function parseMilkBag(id: string, row: Readonly<Record<string, unknown>>): MilkBag | null {
  if (!isEntryId(id)) return null;
  const bag: Record<string, unknown> = { id };
  for (const [cellId, spec] of Object.entries<CellSpec>(MILK_BAG_CELLS)) {
    const cell = row[cellId];
    if (cell === undefined || cell === null) {
      if (spec.optional) continue;
      return null;
    }
    if (!isOfType(spec.type, cell)) return null;
    bag[cellId] = cell;
  }
  return bag.deleted ? null : (bag as MilkBag);
}

/** A bag's row: every cell, null for what isn't set. */
export function milkBagToRow(bag: MilkBag): EntryRow {
  const fields: Readonly<Record<string, unknown>> = bag;
  return Object.fromEntries(
    Object.keys(MILK_BAG_CELLS).map((cellId) => [cellId, (fields[cellId] ?? null) as EntryRow[string]]),
  );
}

/** Reads a stored row of `dayNotes`, or null for a deleted, empty or broken one. */
export function parseDayNote(id: string, row: Readonly<Record<string, unknown>>): DayNote | null {
  if (!isEntryId(id)) return null;
  const note: Record<string, unknown> = { id };
  for (const [cellId, spec] of Object.entries<CellSpec>(DAY_NOTE_CELLS)) {
    const cell = row[cellId];
    if (cell === undefined || cell === null) {
      if (spec.optional) continue;
      return null;
    }
    if (!isOfType(spec.type, cell)) return null;
    note[cellId] = cell;
  }
  return note.deleted || (note.text as string).trim() === '' ? null : (note as DayNote);
}

/** A day note's row: every cell, null for what isn't set. */
export function dayNoteToRow(note: DayNote): EntryRow {
  const fields: Readonly<Record<string, unknown>> = note;
  return Object.fromEntries(
    Object.keys(DAY_NOTE_CELLS).map((cellId) => [cellId, (fields[cellId] ?? null) as EntryRow[string]]),
  );
}

/**
 * The row id of a baby's note for a day: the same on every phone, so the day has one note however many phones write
 * it. A lowercase UUID (version 8, "custom") built from two 64-bit FNV-1a hashes of the baby and the day.
 */
export function dayNoteId(babyId: string | null, day: string): EntryId {
  const key = `${babyId ?? 'first'}|${day}`;
  const fnv = (seed: bigint) => {
    let h = seed;
    for (let i = 0; i < key.length; i++) {
      h ^= BigInt(key.charCodeAt(i));
      h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
    }
    return h.toString(16).padStart(16, '0');
  };
  const hex = fnv(0xcbf29ce484222325n) + fnv(0x84222325cbf29ce4n);
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}` as EntryId;
}

/** Whether a phone may write this store value. Clearing one writes null; removing it is refused. */
export function isValidValue(valueId: string, value: unknown): boolean {
  return isValid(Object.hasOwn(VALUES, valueId) ? VALUES[valueId as keyof typeof VALUES] : undefined, value);
}

export type ParsedEntry = { ok: true; entry: Entry } | { ok: false; problem: string };

/**
 * Reads a stored row into a typed entry. Cells of other kinds are ignored. A row that can't be read is reported
 * with the reason, never patched up, so a broken record is seen rather than silently reshaped.
 */
export function parseEntry(id: string, row: Readonly<Record<string, unknown>>): ParsedEntry {
  if (!isEntryId(id)) return { ok: false, problem: `row id ${id} is not a lowercase UUID` };
  const kind = row.kind;
  if (!isKind(kind)) return { ok: false, problem: `kind ${String(kind)} is not a known kind` };
  const entry: Record<string, unknown> = { id, kind };
  for (const [cellId, spec] of Object.entries(readCellsOf(kind))) {
    const cell = row[cellId];
    if (cell === undefined || cell === null) {
      if (spec.optional) continue;
      return { ok: false, problem: `${cellId} is missing` };
    }
    if (!isOfType(spec.type, cell)) return { ok: false, problem: `${cellId} holds ${JSON.stringify(cell)}` };
    entry[cellId] =
      typeof cell === 'string' && spec.type === 'segments'
        ? parseSegments(cell)
        : typeof cell === 'string' && spec.type === 'resettles'
          ? parseResettles(cell)
          : cell;
  }
  // Every cell of this kind was checked against the spec the Entry type is derived from.
  return { ok: true, entry: entry as Entry };
}

/**
 * The row to save for an entry: every cell of its kind, with null for an optional field that wasn't recorded,
 * so an edit that clears a field clears it on every phone. Who logged it is left out: set it once, on a new row
 * (`loggedBy`, `loggedByName`). Save it with `setPartialRow`: unchanged cells keep
 * their old stamps, so a partner's edit to another cell survives. `setRow` would remove cells, which the server
 * refuses.
 */
export function entryToRow(entry: Entry): EntryRow {
  const fields: Readonly<Record<string, string | number | boolean | Segment[] | SleepResettle[] | undefined>> = entry;
  const row: EntryRow = { kind: entry.kind };
  for (const cellId of Object.keys(cellsOf(entry.kind))) {
    const value = fields[cellId];
    row[cellId] = value === undefined ? null : Array.isArray(value) ? JSON.stringify(value) : value;
  }
  return row;
}

// The same specs as TinyBase schemas, for the phone's store. The server's store has none: it checks each write
// with isValidCell instead, so loading old data can never drop a cell.
type SchemaCell = ({ type: 'string' | 'number' | 'boolean' } | { enum: Choices }) & {
  allowNull?: boolean;
  required?: boolean;
};

function toSchema({ type, optional }: CellSpec, onEveryRow: boolean): SchemaCell {
  // A kind's required cell is absent on other kinds' rows, so only the common cells are required table-wide.
  const presence = optional ? { allowNull: true } : onEveryRow ? { required: true } : {};
  if (typeof type !== 'string') return { enum: type, ...presence };
  return { type: type === 'segments' || type === 'resettles' || type === 'date' ? 'string' : type, ...presence };
}

/** The schema of any baby's entries table (`entries`, `entries:<baby id>`). */
export const entriesSchema: Record<string, SchemaCell> = Object.fromEntries(
  [...CELLS].map(([cellId, spec]) => [
    cellId,
    toSchema(spec, cellId === 'kind' || Object.hasOwn(COMMON_CELLS, cellId)),
  ]),
);

const rowSchema = (cells: Record<string, CellSpec>) =>
  Object.fromEntries(Object.entries(cells).map(([cellId, spec]) => [cellId, toSchema(spec, !spec.optional)]));

export const tablesSchema: Record<
  | typeof ENTRIES
  | typeof BABIES
  | typeof REMINDERS
  | typeof MEDICINES
  | typeof MILESTONES
  | typeof MILK_BAGS
  | typeof DAY_NOTES,
  Record<string, SchemaCell>
> = {
  [ENTRIES]: entriesSchema,
  [BABIES]: rowSchema(BABY_CELLS),
  [REMINDERS]: rowSchema(REMINDER_CELLS),
  [MEDICINES]: rowSchema(MEDICINE_CELLS),
  [MILESTONES]: rowSchema(MILESTONE_CELLS),
  [MILK_BAGS]: rowSchema(MILK_BAG_CELLS),
  [DAY_NOTES]: rowSchema(DAY_NOTE_CELLS),
};

export const valuesSchema: Record<keyof typeof VALUES, SchemaCell> = {
  babyBirthDate: toSchema(VALUES.babyBirthDate, false),
  babyDueDate: toSchema(VALUES.babyDueDate, false),
  babySex: toSchema(VALUES.babySex, false),
  babyName: toSchema(VALUES.babyName, false),
  babyColor: toSchema(VALUES.babyColor, false),
  babyFace: toSchema(VALUES.babyFace, false),
  doctorName: toSchema(VALUES.doctorName, false),
  doctorPractice: toSchema(VALUES.doctorPractice, false),
  doctorPhone: toSchema(VALUES.doctorPhone, false),
  doctorAfterHours: toSchema(VALUES.doctorAfterHours, false),
  doctorAddress: toSchema(VALUES.doctorAddress, false),
  doctorWebsite: toSchema(VALUES.doctorWebsite, false),
  doctorNotes: toSchema(VALUES.doctorNotes, false),
  nightFrom: toSchema(VALUES.nightFrom, false),
  nightUntil: toSchema(VALUES.nightUntil, false),
  memberNames: toSchema(VALUES.memberNames, false),
};
