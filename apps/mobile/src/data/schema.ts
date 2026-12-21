// The log's data shape: one TinyBase `entries` table plus a few baby values.
//
// The stored shape, and what may be written, is @sprig/shared's: this file reads rows with its
// parseEntry and writes them with its entryToRow. On top of that the screens get a flatter view:
// every optional field present (null when not recorded) and a running segment's end as null.
//
// Rules (CLAUDE.md "Data rules"): metric values, raw values match the Swift enums (they are
// persisted and exported), deletes are soft (`deleted: true`, never a removed row or cell), and a
// feed's segments live in ONE JSON cell so two phones can't half-merge a feed. A field that is
// "not set" is stored as null rather than removed, because the server refuses cell removal.

import * as Shared from '@sprig/shared';

export type Side = Shared.Side;
export const SIDES = Shared.SIDES;

export const EVENT_KINDS = [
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
] as const satisfies readonly Shared.Kind[];
export type EventKind = (typeof EVENT_KINDS)[number];
export type EntryKind = Shared.Kind;

export const POOP_COLORS = Shared.POOP_COLORS;
export type PoopColor = (typeof POOP_COLORS)[number];
export const POOP_CONSISTENCIES = Shared.POOP_CONSISTENCIES;
export type PoopConsistency = (typeof POOP_CONSISTENCIES)[number];
/** Swift's DiaperAmount raw values: small 0, medium 1, large 2. */
export type DiaperAmount = (typeof Shared.DIAPER_AMOUNTS)[number];
export const BOTTLE_CONTENTS = Shared.BOTTLE_CONTENTS;
export type BottleContents = (typeof BOTTLE_CONTENTS)[number];
export const TEMPERATURE_METHODS = Shared.TEMPERATURE_METHODS;
export type TemperatureMethod = (typeof TEMPERATURE_METHODS)[number];
export const SLEEP_PLACES = Shared.SLEEP_PLACES;
export type SleepPlace = (typeof SLEEP_PLACES)[number];
export const SLEEP_QUALITIES = Shared.SLEEP_QUALITIES;
export type SleepQuality = (typeof SLEEP_QUALITIES)[number];
export const SLEEP_HELPS = Shared.SLEEP_HELPS;
export type SleepHelp = Shared.SleepHelp;
/** A time the baby stirred during a sleep and was settled back down, from `start` to `end`, and what helped. */
export type SleepResettle = { start: number; end: number | null; helped: SleepHelp[] };
export const SLEEP_TYPES = Shared.SLEEP_TYPES;
export type SleepType = Shared.SleepType;
export const SYMPTOMS = Shared.SYMPTOMS;
export type Symptom = Shared.Symptom;
export const SOLIDS_AMOUNTS = Shared.SOLIDS_AMOUNTS;
export type SolidsAmount = (typeof SOLIDS_AMOUNTS)[number];
export const SOLIDS_REACTIONS = Shared.SOLIDS_REACTIONS;
export type SolidsReaction = (typeof SOLIDS_REACTIONS)[number];
export const POTTY_OUTCOMES = Shared.POTTY_OUTCOMES;
export type PottyOutcome = (typeof POTTY_OUTCOMES)[number];

/**
 * One timed turn on a side. `end` is null while it is the side running now. Times in ms. In the
 * stored JSON a running segment has no `end` key, as @sprig/shared's spec says.
 */
export type Segment = { side: Side; start: number; end: number | null };

/** `loggedBy`: the household member who logged it (a user id); `loggedByName`: a caregiver's (or an imported) name.
 * Set once when it's made, never by an edit; absent or null on entries from before, or from a phone not signed in. */
type Base = {
  id: string;
  at: number;
  note: string;
  loggedBy?: string | null;
  loggedByName?: string | null;
  /** The time zone it was logged in (data/zone.ts), set once with who logged it; absent or null on older entries. */
  zone?: string | null;
};

/** `nextSide`: the side picked after Done for the next feed to start on; null, the next feed starts where this
 * one left off. */
export type FeedEntry = Base & {
  kind: 'feed';
  endAt: number | null;
  segments: Segment[];
  nextSide: Side | null;
  /** What a weighed feed took, in mL (weighed before and after), when noted. */
  amountML: number | null;
};

export type DiaperEntry = Base & {
  kind: 'diaper';
  pee: boolean;
  poop: boolean;
  peeAmount: DiaperAmount | null;
  poopAmount: DiaperAmount | null;
  poopColor: PoopColor | null;
  poopConsistency: PoopConsistency | null;
  /** A blowout or leak. */
  leak: boolean | null;
};

export type EventEntry = Base & {
  kind: EventKind;
  amountML: number | null;
  contents: BottleContents | null;
  leftML: number | null;
  rightML: number | null;
  durationSeconds: number | null;
  name: string;
  dose: string;
  temperatureC: number | null;
  method: TemperatureMethod | null;
  weightKG: number | null;
  lengthCM: number | null;
  headCM: number | null;
  /** Growth: measured at a well-child checkup. */
  wellVisit: boolean | null;
  place: SleepPlace | null;
  sleepQuality: SleepQuality | null;
  /** A sleep marked a nap or the night over the time-of-day rule; null goes by the clock. */
  sleepType: SleepType | null;
  /** A sleep's resettles, oldest first; empty for anything else. Written only by Tracker.setResettles. */
  resettles: SleepResettle[];
  foods: string;
  solidsAmount: SolidsAmount | null;
  reaction: SolidsReaction | null;
  possibleAllergy: boolean | null;
  /** A potty try: what came, and whether it was in the potty or an accident. */
  pee: boolean;
  poop: boolean;
  outcome: PottyOutcome | null;
  prompted: boolean | null;
  /** Something to ask the doctor, and when it was asked (null until then). */
  text: string;
  askedAt: number | null;
  /** A vaccine's lot number, if noted (its name is `name`). Something else (`other`) is only its `name`. */
  lot: string | null;
  /** A symptom entry's symptom. */
  symptom: Symptom | null;
};

export type Entry = FeedEntry | DiaperEntry | EventEntry;

/** The first baby's entries. Further babies each have their own table: `Shared.entriesTableOf`. */
export const TABLE = Shared.ENTRIES;
export const BABIES = Shared.BABIES;
export const entriesTableOf = Shared.entriesTableOf;
export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;

export const isEventKind = (kind: unknown): kind is EventKind => EVENT_KINDS.includes(kind as EventKind);

/** Row ids are lowercase UUIDs (the server refuses anything else). */
export const isEntryId = Shared.isEntryId;

const orNull = <T>(v: T | undefined): T | null => (v === undefined ? null : v);

/**
 * A stored row as an entry for the screens, or null for a deleted row or one that doesn't match
 * the shared spec. A broken row is skipped, never patched up, so it is never written back reshaped.
 */
export function parseEntry(id: string, row: Row): Entry | null {
  const parsed = Shared.parseEntry(id, row);
  if (!parsed.ok) {
    if (__DEV__) console.warn(`Skipping entry ${id}: ${parsed.problem}`);
    return null;
  }
  const e = parsed.entry;
  if (e.deleted) return null;
  const base = {
    id: e.id as string,
    at: e.at,
    note: e.note,
    loggedBy: orNull(e.loggedBy),
    loggedByName: orNull(e.loggedByName),
    zone: orNull(e.zone),
  };
  switch (e.kind) {
    case 'feed':
      return {
        ...base,
        kind: 'feed',
        endAt: orNull(e.endAt),
        segments: e.segments
          .map((s) => ({ side: s.side, start: s.start, end: orNull(s.end) }))
          .sort((x, y) => x.start - y.start),
        nextSide: orNull(e.nextSide),
        amountML: orNull(e.amountML),
      };
    case 'diaper':
      return {
        ...base,
        kind: 'diaper',
        pee: e.pee,
        poop: e.poop,
        peeAmount: orNull(e.peeAmount),
        poopAmount: orNull(e.poopAmount),
        poopColor: orNull(e.poopColor),
        poopConsistency: orNull(e.poopConsistency),
        leak: orNull(e.leak),
      };
    default: {
      const f: Partial<Record<string, unknown>> = e;
      const n = (k: string) => (typeof f[k] === 'number' ? f[k] : null);
      return {
        ...base,
        kind: e.kind,
        amountML: n('amountML'),
        contents: (f.contents as BottleContents | undefined) ?? null,
        leftML: n('leftML'),
        rightML: n('rightML'),
        durationSeconds: n('durationSeconds'),
        name: typeof f.name === 'string' ? f.name : '',
        dose: typeof f.dose === 'string' ? f.dose : '',
        temperatureC: n('temperatureC'),
        method: (f.method as TemperatureMethod | undefined) ?? null,
        weightKG: n('weightKG'),
        lengthCM: n('lengthCM'),
        headCM: n('headCM'),
        wellVisit: typeof f.wellVisit === 'boolean' ? f.wellVisit : null,
        place: (f.place as SleepPlace | undefined) ?? null,
        sleepQuality: (f.sleepQuality as SleepQuality | undefined) ?? null,
        sleepType: (f.sleepType as SleepType | undefined) ?? null,
        resettles: Array.isArray(f.resettles)
          ? (f.resettles as Shared.SleepResettle[])
              .map((r) => ({ start: r.start, end: orNull(r.end), helped: r.helped }))
              .sort((x, y) => x.start - y.start)
          : [],
        foods: typeof f.foods === 'string' ? f.foods : '',
        solidsAmount: (f.solidsAmount as SolidsAmount | undefined) ?? null,
        reaction: (f.reaction as SolidsReaction | undefined) ?? null,
        possibleAllergy: typeof f.possibleAllergy === 'boolean' ? f.possibleAllergy : null,
        pee: f.pee === true,
        poop: f.poop === true,
        outcome: (f.outcome as PottyOutcome | undefined) ?? null,
        prompted: typeof f.prompted === 'boolean' ? f.prompted : null,
        text: typeof f.text === 'string' ? f.text : '',
        askedAt: n('askedAt'),
        lot: typeof f.lot === 'string' ? f.lot : null,
        symptom: (f.symptom as Symptom | undefined) ?? null,
      };
    }
  }
}

const orUndefined = <T>(v: T | null): T | undefined => (v === null ? undefined : v);

/** A sleep's resettles as the cell to store: JSON, oldest first, no `end` on one that has none. */
export const resettlesCell = (resettles: readonly SleepResettle[]): string =>
  JSON.stringify(
    [...resettles]
      .sort((x, y) => x.start - y.start)
      .map(({ start, end, helped }) => (end == null ? { start, helped } : { start, end, helped })),
  );

/** An entry as the cells to store: shared's entryToRow, every cell of its kind, null when not set. */
export function entryToRow(entry: Entry): Row {
  const common = {
    id: entry.id as Shared.EntryId,
    at: entry.at,
    note: entry.note,
    deleted: false,
  };
  let shared: Shared.Entry;
  switch (entry.kind) {
    case 'feed':
      shared = {
        ...common,
        kind: 'feed',
        endAt: orUndefined(entry.endAt),
        segments: entry.segments.map(({ side, start, end }) => (end == null ? { side, start } : { side, start, end })),
        nextSide: orUndefined(entry.nextSide),
        amountML: orUndefined(entry.amountML),
      };
      break;
    case 'diaper':
      shared = {
        ...common,
        kind: 'diaper',
        pee: entry.pee,
        poop: entry.poop,
        peeAmount: orUndefined(entry.peeAmount),
        poopAmount: orUndefined(entry.poopAmount),
        poopColor: orUndefined(entry.poopColor),
        poopConsistency: orUndefined(entry.poopConsistency),
        leak: orUndefined(entry.leak),
      };
      break;
    default: {
      // Shared's entryToRow keeps only the cells of the entry's kind.
      // A sleep's resettles are written only by Tracker.setResettles, so an edit never undoes one logged meanwhile.
      const { id, at, note, kind, name, dose, foods, pee, poop, resettles, ...rest } = entry;
      const fields = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== null));
      shared = { ...common, ...fields, kind, name, dose, foods, pee, poop } as Shared.Entry;
    }
  }
  const row = Shared.entryToRow(shared);
  // A feed's picked side is written only once it's picked: never as null, so writing a feed doesn't need a Worker
  // that knows the cell, and clearing it is never needed (a pick is replaced by the other side or by the next feed).
  if (entry.kind === 'feed' && row.nextSide === null) delete row.nextSide;
  delete row.resettles;
  return row;
}

/** Values, shared by the household: the first baby, and the pediatrician. */
export const VALUES = {
  babyName: 'babyName',
  babyBirthDate: 'babyBirthDate',
  babyDueDate: 'babyDueDate',
  babySex: 'babySex',
  babyColor: 'babyColor',
  babyFace: 'babyFace',
  doctorName: 'doctorName',
  doctorPractice: 'doctorPractice',
  doctorPhone: 'doctorPhone',
  doctorAfterHours: 'doctorAfterHours',
  doctorAddress: 'doctorAddress',
  doctorWebsite: 'doctorWebsite',
  doctorNotes: 'doctorNotes',
  nightFrom: 'nightFrom',
  nightUntil: 'nightUntil',
  memberNames: 'memberNames',
} as const;
/** Swift's BabySex raw values. */
export type BabySex = 'girl' | 'boy';
export type { BabyColor } from '@sprig/shared';
export { BABY_COLORS } from '@sprig/shared';

/** The birth date is stored as a calendar date, yyyy-mm-dd, not a time. */
export function dateKey(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight of a yyyy-mm-dd date, or null if it isn't one. */
export function dateFromKey(key: unknown): number | null {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}
