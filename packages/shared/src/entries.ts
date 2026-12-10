// A household's log is one TinyBase MergeableStore: every entry is a row in the `entries` table, and the baby's
// profile is three store values. Two phones merge it cell by cell, so this file is the one place that says
// which cells exist, what each may hold, and which belong to which kind.
//
// Raw values match the Swift app's enums exactly. They are stored and exported, and phase 3 imports the Swift
// data as it is. Amounts are metric: mL, kg, cm, °C. Times are ms since 1970.

export const ENTRIES = "entries";

export const KINDS = ["feed", "diaper", "bottle", "pump", "medicine", "temperature", "growth", "tummyTime", "bath"] as const;
export const SIDES = ["left", "right"] as const;
/** Small, medium, large. */
export const DIAPER_AMOUNTS = [0, 1, 2] as const;
export const POOP_COLORS = ["yellow", "green", "brown", "black", "red", "white"] as const;
export const POOP_CONSISTENCIES = ["runny", "loose", "seedy", "soft", "hard", "mucousy"] as const;
export const BOTTLE_CONTENTS = ["breastMilk", "formula"] as const;
export const TEMPERATURE_METHODS = ["rectal", "armpit", "ear", "forehead"] as const;
export const BABY_SEXES = ["girl", "boy"] as const;

export type Kind = (typeof KINDS)[number];
export type Side = (typeof SIDES)[number];
export type BabySex = (typeof BABY_SEXES)[number];

/** A row id: a lowercase UUID. Swift's `uuidString` is uppercase, so phase 3 lowercases it. */
export type EntryId = string & { readonly __brand: "EntryId" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isEntryId = (id: string): id is EntryId => UUID.test(id);

/** One turn on a side within a feed. `end` is absent while that side is running. */
export type Segment = { side: Side; start: number; end?: number };

type Choices = readonly [string | number, ...(string | number)[]];
/** `segments` is a JSON string, `date` is yyyy-mm-dd, and a tuple is the list of allowed values. */
type CellType = "string" | "number" | "boolean" | "segments" | "date" | Choices;
type CellSpec = { readonly type: CellType; readonly optional: boolean };

const required = <T extends CellType>(type: T) => ({ type, optional: false as const });
/** Null or absent when it wasn't recorded. Clearing it writes null, because the server refuses removing a cell. */
const optional = <T extends CellType>(type: T) => ({ type, optional: true as const });

/** Every entry has these. `at` is Feed.start, Diaper.date or Event.date. Deletes are soft: `deleted` is true. */
const COMMON_CELLS = { at: required("number"), deleted: required("boolean"), note: required("string") };

/**
 * Each kind's own cells. A feed's segments are one cell, so its sides never half-merge. `endAt` is absent or
 * null while the feed runs.
 */
const KIND_CELLS = {
	feed: { endAt: optional("number"), segments: required("segments") },
	diaper: {
		pee: required("boolean"),
		poop: required("boolean"),
		peeAmount: optional(DIAPER_AMOUNTS),
		poopAmount: optional(DIAPER_AMOUNTS),
		poopColor: optional(POOP_COLORS),
		poopConsistency: optional(POOP_CONSISTENCIES),
	},
	bottle: { amountML: optional("number"), contents: optional(BOTTLE_CONTENTS), durationSeconds: optional("number") },
	pump: { leftML: optional("number"), rightML: optional("number"), durationSeconds: optional("number") },
	medicine: { name: required("string"), dose: required("string") },
	temperature: { temperatureC: optional("number"), method: optional(TEMPERATURE_METHODS) },
	growth: { weightKG: optional("number"), lengthCM: optional("number"), headCM: optional("number") },
	tummyTime: { durationSeconds: optional("number") },
	bath: {},
} as const satisfies Record<Kind, Record<string, CellSpec>>;

const VALUES = {
	babyBirthDate: optional("date"),
	babySex: optional(BABY_SEXES),
	babyName: optional("string"),
} as const satisfies Record<string, CellSpec>;

type TypeOf<T extends CellType> = T extends "string" | "date"
	? string
	: T extends "number"
		? number
		: T extends "boolean"
			? boolean
			: T extends "segments"
				? Segment[]
				: T extends Choices
					? T[number]
					: never;
type Fields<S extends Record<string, CellSpec>> = {
	[C in keyof S as S[C]["optional"] extends true ? never : C]: TypeOf<S[C]["type"]>;
} & {
	[C in keyof S as S[C]["optional"] extends true ? C : never]?: TypeOf<S[C]["type"]>;
};
type Simplify<T> = { [K in keyof T]: T[K] } & {};

export type EntryOf<K extends Kind> = Simplify<
	{ id: EntryId; kind: K } & Fields<typeof COMMON_CELLS> & Fields<(typeof KIND_CELLS)[K]>
>;
/** A parsed entry. Optional fields that weren't recorded are absent. */
export type Entry = { [K in Kind]: EntryOf<K> }[Kind];

/** A row as `entryToRow` writes it: TinyBase cells, with null for an optional field that wasn't recorded. */
export type EntryRow = Record<string, string | number | boolean | null>;

const cellsOf = (kind: Kind): Record<string, CellSpec> => ({ ...COMMON_CELLS, ...KIND_CELLS[kind] });

/** Every cell id in the table. A cell shared by kinds, like `durationSeconds`, must mean the same in each. */
const CELLS = new Map<string, CellSpec>([["kind", required(KINDS)]]);
for (const cells of [COMMON_CELLS, ...Object.values<Record<string, CellSpec>>(KIND_CELLS)]) {
	for (const [cellId, spec] of Object.entries(cells)) {
		const seen = CELLS.get(cellId);
		if (seen && (seen.type !== spec.type || seen.optional !== spec.optional)) {
			throw new Error(`Cell ${cellId} has two different specs`);
		}
		CELLS.set(cellId, spec);
	}
}

const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const isOneOf = <T extends Choices>(choices: T, value: unknown): value is T[number] =>
	choices.some((choice) => choice === value);
const isKind = (value: unknown): value is Kind => isOneOf(KINDS, value);

function isDate(value: string): boolean {
	return /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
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
		if (typeof item !== "object" || item === null) return undefined;
		const { side, start, end, ...extra }: Record<string, unknown> = item;
		if (Object.keys(extra).length > 0 || !isOneOf(SIDES, side) || !isTime(start)) return undefined;
		if (end === undefined) segments.push({ side, start });
		else if (isTime(end)) segments.push({ side, start, end });
		else return undefined;
	}
	return segments;
}

/** Whether a present, non-null cell or value holds its type. Numbers are finite and never negative. */
function isOfType(type: CellType, value: unknown): boolean {
	switch (type) {
		case "string":
			return typeof value === "string";
		case "number":
			return isTime(value);
		case "boolean":
			return typeof value === "boolean";
		case "segments":
			return typeof value === "string" && parseSegments(value) !== undefined;
		case "date":
			return typeof value === "string" && isDate(value);
		default:
			return isOneOf(type, value);
	}
}

const isValid = (spec: CellSpec | undefined, value: unknown) =>
	spec !== undefined && value !== undefined && (value === null ? spec.optional : isOfType(spec.type, value));

/**
 * Whether a phone may write this cell: a known cell of the `entries` table, on a lowercase UUID row, holding its
 * type. `undefined` means removing the cell, which is refused, so deletes stay soft and rows stay whole.
 */
export function isValidCell(tableId: string, rowId: string, cellId: string, cell: unknown): boolean {
	return tableId === ENTRIES && isEntryId(rowId) && isValid(CELLS.get(cellId), cell);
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
	for (const [cellId, spec] of Object.entries(cellsOf(kind))) {
		const cell = row[cellId];
		if (cell === undefined || cell === null) {
			if (spec.optional) continue;
			return { ok: false, problem: `${cellId} is missing` };
		}
		if (!isOfType(spec.type, cell)) return { ok: false, problem: `${cellId} holds ${JSON.stringify(cell)}` };
		entry[cellId] = typeof cell === "string" && spec.type === "segments" ? parseSegments(cell) : cell;
	}
	// Every cell of this kind was checked against the spec the Entry type is derived from.
	return { ok: true, entry: entry as Entry };
}

/**
 * The row to save for an entry: every cell of its kind, with null for an optional field that wasn't recorded,
 * so an edit that clears a field clears it on every phone. Save it with `setPartialRow`: unchanged cells keep
 * their old stamps, so a partner's edit to another cell survives. `setRow` would remove cells, which the server
 * refuses.
 */
export function entryToRow(entry: Entry): EntryRow {
	const fields: Readonly<Record<string, string | number | boolean | Segment[] | undefined>> = entry;
	const row: EntryRow = { kind: entry.kind };
	for (const cellId of Object.keys(cellsOf(entry.kind))) {
		const value = fields[cellId];
		row[cellId] = value === undefined ? null : Array.isArray(value) ? JSON.stringify(value) : value;
	}
	return row;
}

// The same specs as TinyBase schemas, for the phone's store. The server's store has none: it checks each write
// with isValidCell instead, so loading old data can never drop a cell.
type SchemaCell = ({ type: "string" | "number" | "boolean" } | { enum: Choices }) & {
	allowNull?: boolean;
	required?: boolean;
};

function toSchema({ type, optional }: CellSpec, onEveryRow: boolean): SchemaCell {
	// A kind's required cell is absent on other kinds' rows, so only the common cells are required table-wide.
	const presence = optional ? { allowNull: true } : onEveryRow ? { required: true } : {};
	if (typeof type !== "string") return { enum: type, ...presence };
	return { type: type === "segments" || type === "date" ? "string" : type, ...presence };
}

export const tablesSchema: { [ENTRIES]: Record<string, SchemaCell> } = {
	[ENTRIES]: Object.fromEntries(
		[...CELLS].map(([cellId, spec]) => [cellId, toSchema(spec, cellId === "kind" || Object.hasOwn(COMMON_CELLS, cellId))]),
	),
};

export const valuesSchema: Record<keyof typeof VALUES, SchemaCell> = {
	babyBirthDate: toSchema(VALUES.babyBirthDate, false),
	babySex: toSchema(VALUES.babySex, false),
	babyName: toSchema(VALUES.babyName, false),
};
