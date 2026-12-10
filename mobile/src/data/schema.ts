// The log's data shape: one TinyBase `entries` table plus a few baby values.
//
// TEMPORARY: phase 1 is writing this as the `@sprig/shared` package. Until it lands, this file
// mirrors the shape agreed for it, so swapping the import is the only change. Keep it in step.
//
// Rules (CLAUDE.md "Data rules"): metric values, raw values match the Swift enums (they are
// persisted and exported), deletes are soft (`deleted: true`, never a removed row or cell), and a
// feed's segments live in ONE JSON cell so two phones can't half-merge a feed. A field that is
// "not set" is stored as null rather than removed, because the server refuses cell removal.

export type Side = 'left' | 'right';
export const SIDES: Side[] = ['left', 'right'];

export const EVENT_KINDS = ['bottle', 'pump', 'medicine', 'temperature', 'growth', 'tummyTime', 'bath'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
export type EntryKind = 'feed' | 'diaper' | EventKind;

export const POOP_COLORS = ['yellow', 'green', 'brown', 'black', 'red', 'white'] as const;
export type PoopColor = (typeof POOP_COLORS)[number];
export const POOP_CONSISTENCIES = ['runny', 'loose', 'seedy', 'soft', 'hard', 'mucousy'] as const;
export type PoopConsistency = (typeof POOP_CONSISTENCIES)[number];
/** Swift's DiaperAmount raw values: small 0, medium 1, large 2. */
export type DiaperAmount = 0 | 1 | 2;
export const BOTTLE_CONTENTS = ['breastMilk', 'formula'] as const;
export type BottleContents = (typeof BOTTLE_CONTENTS)[number];
export const TEMPERATURE_METHODS = ['rectal', 'armpit', 'ear', 'forehead'] as const;
export type TemperatureMethod = (typeof TEMPERATURE_METHODS)[number];

/**
 * One timed turn on a side. `end` is null while it is the side running now. Times in ms. In the
 * stored JSON a running segment has no `end` key, as @sprig/shared's spec says.
 */
export type Segment = { side: Side; start: number; end: number | null };

type Base = { id: string; at: number; note: string };

export type FeedEntry = Base & { kind: 'feed'; endAt: number | null; segments: Segment[] };

export type DiaperEntry = Base & {
  kind: 'diaper';
  pee: boolean;
  poop: boolean;
  peeAmount: DiaperAmount | null;
  poopAmount: DiaperAmount | null;
  poopColor: PoopColor | null;
  poopConsistency: PoopConsistency | null;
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
};

export type Entry = FeedEntry | DiaperEntry | EventEntry;

export const TABLE = 'entries';
export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;

export const isEventKind = (kind: unknown): kind is EventKind => EVENT_KINDS.includes(kind as EventKind);

/** Row ids are lowercase UUIDs (the server refuses anything else). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isEntryId = (id: string) => UUID.test(id);

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null =>
  list.includes(v as T) ? (v as T) : null;
const amount = (v: unknown): DiaperAmount | null => (v === 0 || v === 1 || v === 2 ? v : null);

function parseSegments(json: unknown): Segment[] {
  if (typeof json !== 'string') return [];
  try {
    const list = JSON.parse(json);
    if (!Array.isArray(list)) return [];
    return list
      .filter((s) => (s?.side === 'left' || s?.side === 'right') && typeof s.start === 'number')
      .map((s) => ({ side: s.side, start: s.start, end: typeof s.end === 'number' ? s.end : null }))
      .sort((a, b) => a.start - b.start);
  } catch {
    return [];
  }
}

/** A stored row as a typed entry, or null for a deleted, unknown or broken row (never thrown). */
export function parseEntry(id: string, row: Row): Entry | null {
  if (!isEntryId(id) || row.deleted === true || typeof row.at !== 'number') return null;
  const base = { id, at: row.at, note: str(row.note) };
  if (row.kind === 'feed') {
    return { ...base, kind: 'feed', endAt: num(row.endAt), segments: parseSegments(row.segments) };
  }
  if (row.kind === 'diaper') {
    return {
      ...base,
      kind: 'diaper',
      pee: row.pee === true,
      poop: row.poop === true,
      peeAmount: amount(row.peeAmount),
      poopAmount: amount(row.poopAmount),
      poopColor: oneOf(POOP_COLORS, row.poopColor),
      poopConsistency: oneOf(POOP_CONSISTENCIES, row.poopConsistency),
    };
  }
  if (isEventKind(row.kind)) {
    return {
      ...base,
      kind: row.kind,
      amountML: num(row.amountML),
      contents: oneOf(BOTTLE_CONTENTS, row.contents),
      leftML: num(row.leftML),
      rightML: num(row.rightML),
      durationSeconds: num(row.durationSeconds),
      name: str(row.name),
      dose: str(row.dose),
      temperatureC: num(row.temperatureC),
      method: oneOf(TEMPERATURE_METHODS, row.method),
      weightKG: num(row.weightKG),
      lengthCM: num(row.lengthCM),
      headCM: num(row.headCM),
    };
  }
  return null;
}

/** An entry as the cells to store. Every field of its kind is written, null when not set. */
export function entryToRow(entry: Entry): Row {
  const base = { kind: entry.kind, at: entry.at, note: entry.note, deleted: false };
  switch (entry.kind) {
    case 'feed':
      return { ...base, endAt: entry.endAt, segments: segmentsJSON(entry.segments) };
    case 'diaper':
      return {
        ...base,
        pee: entry.pee,
        poop: entry.poop,
        peeAmount: entry.peeAmount,
        poopAmount: entry.poopAmount,
        poopColor: entry.poopColor,
        poopConsistency: entry.poopConsistency,
      };
    default:
      return { ...base, ...eventCells(entry) };
  }
}

const segmentsJSON = (segments: Segment[]) =>
  JSON.stringify(segments.map(({ side, start, end }) => (end == null ? { side, start } : { side, start, end })));

/** Only the cells that belong to the event's kind, like @sprig/shared's `entryToRow`. */
function eventCells(e: EventEntry): Row {
  switch (e.kind) {
    case 'bottle':
      return { amountML: e.amountML, contents: e.contents, durationSeconds: e.durationSeconds };
    case 'pump':
      return { leftML: e.leftML, rightML: e.rightML, durationSeconds: e.durationSeconds };
    case 'medicine':
      return { name: e.name, dose: e.dose };
    case 'temperature':
      return { temperatureC: e.temperatureC, method: e.method };
    case 'growth':
      return { weightKG: e.weightKG, lengthCM: e.lengthCM, headCM: e.headCM };
    case 'tummyTime':
      return { durationSeconds: e.durationSeconds };
    case 'bath':
      return {};
  }
}

/** Values: the baby, shared by the household. */
export const VALUES = { babyName: 'babyName', babyBirthDate: 'babyBirthDate', babySex: 'babySex' } as const;
/** Swift's BabySex raw values. */
export type BabySex = 'girl' | 'boy';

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
