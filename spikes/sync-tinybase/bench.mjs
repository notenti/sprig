// How costly is one tap once the log is big? A MergeableStore persists to client SQLite as one JSON
// blob, rewritten on each save. Run: node bench.mjs [entries]
import { rmSync, mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createMergeableStore } from "tinybase";
import { createSqliteNodePersister } from "tinybase/persisters/persister-sqlite-node";

const ENTRIES = Number(process.argv[2] ?? 18_250); // about 25 entries a day for two years
rmSync(".state/bench.db", { force: true });
mkdirSync(".state", { recursive: true });
const db = new DatabaseSync(".state/bench.db");
const store = createMergeableStore();
const persister = createSqliteNodePersister(store, db, "sprig");
await persister.startAutoPersisting();

const at = Date.now();
store.transaction(() => {
	for (let i = 0; i < ENTRIES; i++) {
		store.setRow("entries", crypto.randomUUID(), { kind: "diaper", at: at - i * 3_456_000, pee: true, poop: i % 3 === 0, deleted: false, note: "" });
	}
});
await new Promise((r) => setTimeout(r, 500));
const bytes = db.prepare("SELECT length(store) AS n FROM sprig").get().n;

const times = [];
for (let i = 0; i < 20; i++) {
	const start = performance.now();
	store.setRow("entries", crypto.randomUUID(), { kind: "diaper", at: Date.now(), pee: true, poop: false, deleted: false, note: "" });
	await persister.save(); // the same work auto-save does after a tap
	times.push(performance.now() - start);
}
times.sort((x, y) => x - y);
console.log(`${ENTRIES} entries, stored blob ${(bytes / 1e6).toFixed(1)} MB`);
console.log(`one entry + save: median ${times[10].toFixed(0)} ms, max ${times.at(-1).toFixed(0)} ms (Node on this Mac)`);
await persister.destroy();
db.close();
