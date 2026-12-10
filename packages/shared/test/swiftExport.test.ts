import { describe, expect, it } from "vite-plus/test";
import { readSwiftExport } from "../src/index.ts";

const FEED = "0b6e4e2a-3c1d-4f7e-9a2b-1c2d3e4f5a6b";
const DIAPER = "1b6e4e2a-3c1d-4f7e-9a2b-1c2d3e4f5a6b";
const BOTTLE = "2b6e4e2a-3c1d-4f7e-9a2b-1c2d3e4f5a6b";
const RUNNING = "3b6e4e2a-3c1d-4f7e-9a2b-1c2d3e4f5a6b";

/** What App/JSONExport.swift writes. */
function file(overrides: Record<string, unknown> = {}) {
	const entries = [
		{
			id: FEED, kind: "feed", at: 1000, endAt: 5000, note: "sleepy", deleted: false,
			segments: [{ side: "left", start: 1000, end: 3000 }, { side: "right", start: 3500, end: 5000 }],
		},
		{ id: RUNNING, kind: "feed", at: 9000, endAt: null, note: "", deleted: false, segments: [{ side: "right", start: 9000 }] },
		{
			id: DIAPER, kind: "diaper", at: 2000, note: "", deleted: false, pee: true, poop: true,
			peeAmount: 1, poopAmount: null, poopColor: "yellow", poopConsistency: null,
		},
		{ id: BOTTLE, kind: "bottle", at: 4000, note: "", deleted: false, amountML: 90, contents: "formula", durationSeconds: null },
	];
	return {
		format: "sprig-export", version: 1, exportedAt: 10_000,
		baby: { birthDate: "2026-09-01", sex: "girl" },
		counts: { feed: 2, diaper: 1, bottle: 1 },
		entries,
		...overrides,
	};
}
const read = (f: unknown) => readSwiftExport(JSON.stringify(f));

describe("reading the Swift app's export", () => {
	it("reads every entry in full detail", () => {
		const result = read(file());
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.file.baby).toEqual({ birthDate: "2026-09-01", sex: "girl" });
		expect(result.file.counts).toEqual({ feed: 2, diaper: 1, bottle: 1 });
		const byId = new Map<string, unknown>(result.file.entries.map((e) => [e.id, e]));
		expect(byId.get(FEED)).toEqual({
			id: FEED, kind: "feed", at: 1000, endAt: 5000, note: "sleepy", deleted: false,
			segments: [{ side: "left", start: 1000, end: 3000 }, { side: "right", start: 3500, end: 5000 }],
		});
		// A running feed stays running: no end on it or its side.
		expect(byId.get(RUNNING)).toMatchObject({ segments: [{ side: "right", start: 9000 }] });
		expect(byId.get(RUNNING)).not.toHaveProperty("endAt");
		expect(byId.get(DIAPER)).toMatchObject({ pee: true, poop: true, peeAmount: 1, poopColor: "yellow" });
		expect(byId.get(DIAPER)).not.toHaveProperty("poopAmount");
		expect(byId.get(BOTTLE)).toMatchObject({ amountML: 90, contents: "formula" });
	});

	it("takes a baby with nothing set", () => {
		const result = read(file({ baby: { birthDate: null, sex: null } }));
		expect(result.ok && result.file.baby).toEqual({ birthDate: null, sex: null });
	});

	it("refuses what isn't a version 1 Sprig export", () => {
		expect(readSwiftExport("not json").ok).toBe(false);
		expect(read({ format: "other" }).ok).toBe(false);
		expect(read(file({ version: 2 }))).toEqual({ ok: false, problems: [expect.stringContaining("version 2")] });
	});

	it("refuses a file that was cut short", () => {
		const f = file();
		f.entries.pop();
		expect(read(f)).toEqual({ ok: false, problems: ["bottle: the file says 1, it holds 0"] });
	});

	it("refuses the whole file for one entry that doesn't fit, naming it", () => {
		const f = file();
		(f.entries[2] as Record<string, unknown>).poopColor = "purple";
		const result = read(f);
		expect(result.ok).toBe(false);
		expect(!result.ok && result.problems).toEqual([`diaper ${DIAPER}: poopColor holds "purple"`]);
	});

	it("refuses unknown fields, unknown kinds, uppercase and repeated ids", () => {
		const f = file();
		(f.entries[3] as Record<string, unknown>).weightKG = 3;
		f.entries.push({ ...f.entries[0], id: FEED.toUpperCase() });
		f.entries.push({ ...f.entries[1] });
		f.entries.push({ id: "4b6e4e2a-3c1d-4f7e-9a2b-1c2d3e4f5a6b", kind: "nap", at: 1, note: "", deleted: false } as never);
		f.counts = { feed: 4, diaper: 1, bottle: 1, nap: 1 } as never;
		const result = read(f);
		expect(!result.ok && result.problems).toEqual([
			`bottle ${BOTTLE}: unknown weightKG`,
			`feed ${FEED.toUpperCase()}: row id ${FEED.toUpperCase()} is not a lowercase UUID`,
			`feed ${RUNNING}: the id appears twice`,
			"nap 4b6e4e2a-3c1d-4f7e-9a2b-1c2d3e4f5a6b: kind nap is not a known kind",
		]);
	});

	it("refuses a bad birth date or sex", () => {
		const result = read(file({ baby: { birthDate: "2026-02-30", sex: "other" } }));
		expect(!result.ok && result.problems).toEqual(['baby: birth date "2026-02-30"', 'baby: sex "other"']);
	});
});
