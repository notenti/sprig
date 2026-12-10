// The Swift app's full export (App/JSONExport.swift): every entry already shaped like a row of the
// `entries` table, plus the baby's birth date and sex and a count per kind. The new app imports it
// once, when a phone moves over.
//
// Reading is all or nothing. A file that is cut short, an entry that doesn't fit the cell spec, an
// unknown field or a repeated id refuses the whole file with the reasons, so nothing is half
// imported and nothing is patched up on the way in.

import { BABY_SEXES, entryToRow, isValidValue, parseEntry, type BabySex, type Entry, type Kind } from "./entries.ts";

export const SWIFT_EXPORT_FORMAT = "sprig-export";
export const SWIFT_EXPORT_VERSION = 1;

export type SwiftExport = {
	exportedAt: number;
	baby: { birthDate: string | null; sex: BabySex | null };
	/** Entries per kind, as the Swift app counted them while writing the file. */
	counts: Partial<Record<Kind, number>>;
	entries: Entry[];
};

export type ReadSwiftExport = { ok: true; file: SwiftExport } | { ok: false; problems: string[] };

const MAX_PROBLEMS = 20;

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

export function readSwiftExport(text: string): ReadSwiftExport {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return { ok: false, problems: ["The file isn't JSON."] };
	}
	if (!isObject(json) || json.format !== SWIFT_EXPORT_FORMAT) {
		return { ok: false, problems: ["The file isn't a Sprig export."] };
	}
	if (json.version !== SWIFT_EXPORT_VERSION) {
		return { ok: false, problems: [`The export is version ${String(json.version)}; this app reads version 1.`] };
	}
	const { exportedAt, baby, counts, entries } = json;
	if (typeof exportedAt !== "number" || !isObject(baby) || !isObject(counts) || !Array.isArray(entries)) {
		return { ok: false, problems: ["The export is missing its date, baby, counts or entries."] };
	}

	const problems: string[] = [];
	const birthDate = baby.birthDate ?? null;
	const sex = baby.sex ?? null;
	if (!isValidValue("babyBirthDate", birthDate)) problems.push(`baby: birth date ${JSON.stringify(birthDate)}`);
	if (sex !== null && !BABY_SEXES.some((s) => s === sex)) problems.push(`baby: sex ${JSON.stringify(sex)}`);

	const read: Entry[] = [];
	const ids = new Set<string>();
	for (const [index, raw] of entries.entries()) {
		if (!isObject(raw) || typeof raw.id !== "string") {
			problems.push(`entry ${index}: no id`);
			continue;
		}
		const { id, segments, ...cells } = raw;
		const where = `${String(cells.kind)} ${id}`;
		if (ids.has(id)) problems.push(`${where}: the id appears twice`);
		ids.add(id);
		// A feed's segments are a list in the file and one JSON cell in the store.
		const row = segments === undefined ? cells : { ...cells, segments: JSON.stringify(segments) };
		const parsed = parseEntry(id, row);
		if (!parsed.ok) {
			problems.push(`${where}: ${parsed.problem}`);
			continue;
		}
		const known = new Set(Object.keys(entryToRow(parsed.entry)));
		const unknown = Object.keys(row).filter((cell) => !known.has(cell));
		if (unknown.length > 0) {
			problems.push(`${where}: unknown ${unknown.join(", ")}`);
			continue;
		}
		if (parsed.entry.deleted) {
			problems.push(`${where}: marked deleted`);
			continue;
		}
		read.push(parsed.entry);
	}

	// The counts were written beside the entries: a mismatch means the file was cut short or changed.
	const tally: Partial<Record<Kind, number>> = {};
	for (const raw of entries) {
		if (isObject(raw) && typeof raw.kind === "string") tally[raw.kind as Kind] = (tally[raw.kind as Kind] ?? 0) + 1;
	}
	for (const kind of new Set([...Object.keys(counts), ...Object.keys(tally)])) {
		const said = counts[kind];
		const found = tally[kind as Kind] ?? 0;
		if (said !== found) problems.push(`${kind}: the file says ${String(said ?? 0)}, it holds ${found}`);
	}

	if (problems.length > 0) {
		const more = problems.length - MAX_PROBLEMS;
		return { ok: false, problems: more > 0 ? [...problems.slice(0, MAX_PROBLEMS), `and ${more} more`] : problems };
	}
	return {
		ok: true,
		file: {
			exportedAt,
			baby: { birthDate: birthDate as string | null, sex: sex as BabySex | null },
			counts: tally,
			entries: read,
		},
	};
}
