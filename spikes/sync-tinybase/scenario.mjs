// Two phones (A, B) against a local Worker + Durable Object. Each phone keeps its own SQLite file
// (node:sqlite standing in for expo-sqlite). Run: npm run scenario
import { spawn } from "node:child_process";
import { rmSync, mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { createMergeableStore } from "tinybase";
import { createSqliteNodePersister } from "tinybase/persisters/persister-sqlite-node";
import { createWsSynchronizer } from "tinybase/synchronizers/synchronizer-ws-client";

const PORT = 8788;
const HOUSEHOLD = "household-1";
rmSync(".cloudflare/state", { recursive: true, force: true });
rmSync(".state", { recursive: true, force: true });
mkdirSync(".state");

function startServer() {
	const child = spawn("npx", ["cf", "dev", "--port", String(PORT)], { detached: true, stdio: ["ignore", "pipe", "pipe"] });
	return new Promise((resolve, reject) => {
		let out = "";
		const onData = (d) => {
			out += d;
			if (out.includes("Local:")) resolve({ stop: () => new Promise((r) => { child.on("exit", r); process.kill(-child.pid, "SIGTERM"); }) });
		};
		child.stdout.on("data", onData);
		child.stderr.on("data", onData);
		child.on("exit", (code) => reject(new Error(`server exited ${code}\n${out}`)));
	});
}

class Phone {
	constructor(name, token) {
		this.name = name;
		this.token = token;
	}
	async open() {
		this.db = new DatabaseSync(`.state/${this.name}.db`);
		this.store = createMergeableStore();
		this.persister = createSqliteNodePersister(this.store, this.db, "sprig");
		await this.persister.startAutoPersisting();
		return this;
	}
	async online() {
		const ws = new WebSocket(`ws://localhost:${PORT}/${HOUSEHOLD}?token=${this.token}`);
		this.sync = await createWsSynchronizer(this.store, ws, 1);
		await this.sync.startSync();
	}
	async offline() {
		await this.sync?.destroy();
		this.sync = undefined;
	}
	async close() {
		await this.offline();
		await this.persister.destroy();
		this.db.close();
	}
	entry(id) {
		return this.store.getRow("entries", id);
	}
}

async function until(label, check, timeout = 5000) {
	const start = performance.now();
	while (!check()) {
		if (performance.now() - start > timeout) throw new Error(`timed out: ${label}`);
		await new Promise((r) => setTimeout(r, 10));
	}
	console.log(`ok  ${label} (${Math.round(performance.now() - start)} ms)`);
}

const id = () => crypto.randomUUID();
// Row order in getTables() follows arrival order, so compare with sorted keys.
const canon = (v) => (v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const tables = (phone) => JSON.stringify(canon(phone.store.getTables()));
const now = Date.now();
const [d1, d2, d3, d5, f1] = [id(), id(), id(), id(), id()];
const seg = (side, mins) => ({ side, start: now, end: now + mins * 60_000 });

let server = await startServer();
process.on("uncaughtException", async (e) => { console.error(e.message); console.error("A:", JSON.stringify(a?.store.getTables())); console.error("B:", JSON.stringify(b?.store.getTables())); await server.stop(); process.exit(1); });
process.on("unhandledRejection", (e) => process.emit("uncaughtException", e));
let a = await new Phone("a", "token-a").open();
let b = await new Phone("b", "token-b").open();
await a.online();
await b.online();

// Online: create, edit, soft delete.
a.store.setRow("entries", d1, { kind: "diaper", at: now, pee: true, poop: false, deleted: false });
await until("create on A reaches B", () => b.entry(d1).pee === true);
b.store.setCell("entries", d1, "poop", true);
await until("edit on B reaches A", () => a.entry(d1).poop === true);
a.store.setCell("entries", d1, "deleted", true);
await until("soft delete on A reaches B", () => b.entry(d1).deleted === true);
a.store.setRow("entries", f1, { kind: "feed", at: now, segments: JSON.stringify([seg("left", 10)]), note: "", deleted: false });
a.store.setRow("entries", d5, { kind: "diaper", at: now, pee: true, poop: false, deleted: false });
await until("feed and second diaper reach B", () => b.entry(f1).kind === "feed" && b.entry(d5).kind === "diaper");

// A write outside `entries` is refused by canWriteCell and converges back.
a.store.setCell("settings", "x", "y", 1);
await new Promise((r) => setTimeout(r, 300));
assert.equal(b.store.hasTable("settings"), false);
console.log(`ok  refused write never reached B; A still has it: ${a.store.hasTable("settings")}`);

// Offline: both phones edit, A first, then B. Same feed: A changes segments and the note, B changes segments.
await a.offline();
await b.offline();
a.store.setRow("entries", d2, { kind: "diaper", at: now, pee: true, poop: false, deleted: false });
a.store.setCell("entries", f1, "segments", JSON.stringify([seg("left", 10), seg("right", 5)]));
a.store.setCell("entries", f1, "note", "spit up");
a.store.delRow("entries", d5); // a hard delete, to see what CRDT tombstones do
await new Promise((r) => setTimeout(r, 5));
b.store.setRow("entries", d3, { kind: "diaper", at: now, pee: false, poop: true, deleted: false });
b.store.setCell("entries", f1, "segments", JSON.stringify([seg("left", 12)]));
b.store.setCell("entries", d5, "note", "blowout");

// Kill both apps and restart the server; offline edits must survive on disk.
await a.close();
await b.close();
await server.stop();
server = await startServer();
a = await new Phone("a", "token-a").open();
b = await new Phone("b", "token-b").open();
assert.equal(a.entry(d2).kind, "diaper");
assert.equal(b.entry(d3).kind, "diaper");
console.log("ok  offline edits survived an app restart on both phones");

// B (the later edit) reaches the server first, then A (the earlier edit).
await b.online();
await new Promise((r) => setTimeout(r, 300));
await a.online();
const same = () => tables(a) === tables(b);
await until("phones converge after reconnect", () => same() && a.store.hasRow("entries", d3) && b.store.hasRow("entries", d2));

const f = a.entry(f1);
assert.deepEqual(JSON.parse(f.segments), [seg("left", 12)]); // the later edit wins, though it synced first
assert.equal(f.note, "spit up"); // a different cell merges
assert.deepEqual({ ...a.entry(d1) }, { kind: "diaper", at: now, pee: true, poop: true, deleted: true });
console.log("ok  feed: B's later segments won though A synced last; A's note kept (per-cell, by edit time)");
console.log("    d5 after A's hard delete (refused by the server) and B's later note:", JSON.stringify(a.entry(d5)));

// With both phones gone and the server restarted, a new phone gets everything from the Durable Object's SQLite.
const expected = tables(a);
await Promise.all([a.close(), b.close()]);
await server.stop();
server = await startServer();
const c = await new Phone("c", "token-a").open();
await c.online();
await until("new phone C gets the household from the server alone", () => tables(c) === expected);
console.log("    entries on C:", Object.keys(c.store.getTable("entries")).length);

await c.close();
await server.stop();
console.log("done");
process.exit(0);
