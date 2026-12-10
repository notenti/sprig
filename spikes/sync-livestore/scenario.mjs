// Two phones (A, B) against a local Worker + Durable Object. Each phone keeps its event log and read
// model in SQLite files on disk (Node adapter standing in for the Expo adapter). Run: npm run scenario
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import assert from "node:assert/strict";
import { createStorePromise, queryDb, StoreInternalsSymbol } from "@livestore/livestore";
import { Effect } from "effect";
import { makeAdapter } from "@livestore/adapter-node";
import { makeWsSync } from "@livestore/sync-cf/client";
import { events, schema, tables } from "./schema.mjs";

const PORT = 8789;
const HOUSEHOLD = "household-1";
rmSync(".cloudflare/state", { recursive: true, force: true });
rmSync(".state", { recursive: true, force: true });

let server;
function startServer() {
	const child = spawn("npx", ["cf", "dev", "--port", String(PORT)], { detached: true, stdio: ["ignore", "pipe", "pipe"] });
	return new Promise((resolve, reject) => {
		let out = "";
		const onData = (d) => {
			out += d;
			for (const line of String(d).split("\n")) if (line.includes("push household")) console.log(`    server: ${line.trim()}`);
			if (out.includes("Local:")) resolve({ stop: () => new Promise((r) => { child.on("exit", r); process.kill(-child.pid, "SIGTERM"); }) });
		};
		child.stdout.on("data", onData);
		child.stderr.on("data", onData);
		child.on("exit", (code) => reject(new Error(`server exited ${code}\n${out}`)));
	});
}

async function openPhone(name, token) {
	const adapter = makeAdapter({
		storage: { type: "fs", baseDirectory: `.state/${name}` },
		clientId: name,
		sync: { backend: makeWsSync({ url: `ws://localhost:${PORT}` }) },
	});
	const store = await createStorePromise({ schema, adapter, storeId: HOUSEHOLD, syncPayload: { authToken: token }, logLevel: "Warning" });
	const rows = () => [...store.query(queryDb(tables.entries))].sort((x, y) => x.id.localeCompare(y.id));
	// The session's syncStatus() only says the local leader has the events; ask the leader what the server lacks.
	const unsent = async () => (await Effect.runPromise(store[StoreInternalsSymbol].clientSession.leaderThread.syncState.get)).pending.length;
	return { store, rows, unsent, entry: (id) => rows().find((r) => r.id === id), close: () => store.shutdownPromise() };
}

async function until(label, check, timeout = 10_000) {
	const start = performance.now();
	while (!check()) {
		if (performance.now() - start > timeout) throw new Error(`timed out: ${label}`);
		await new Promise((r) => setTimeout(r, 10));
	}
	console.log(`ok  ${label} (${Math.round(performance.now() - start)} ms)`);
}

const id = () => crypto.randomUUID();
const now = Date.now();
const [d1, d2, d3, f1] = [id(), id(), id(), id()];
const seg = (side, mins) => JSON.stringify([{ side, start: now, end: now + mins * 60_000 }]);

server = await startServer();
let a = await openPhone("a", "token-a");
let b = await openPhone("b", "token-b");
process.on("uncaughtException", async (e) => { console.error(e); await server?.stop(); process.exit(1); });
process.on("unhandledRejection", (e) => process.emit("uncaughtException", e));

// Online: create, edit, soft delete.
a.store.commit(events.entryLogged({ id: d1, kind: "diaper", at: now, pee: true }));
await until("create on A reaches B", () => b.entry(d1)?.pee === true);
b.store.commit(events.entryEdited({ id: d1, poop: true }));
await until("edit on B reaches A", () => a.entry(d1)?.poop === true);
a.store.commit(events.entryDeleted({ id: d1, deletedAt: Date.now() }));
await until("soft delete on A reaches B", () => b.entry(d1)?.deletedAt != null);
a.store.commit(events.entryLogged({ id: f1, kind: "feed", at: now, segments: seg("left", 10) }));
await until("feed reaches B", () => b.entry(f1)?.kind === "feed");

// Offline: the server goes away. A edits the feed first, B edits it later.
await server.stop();
server = undefined;
a.store.commit(events.entryLogged({ id: d2, kind: "diaper", at: now, pee: true }));
a.store.commit(events.entryEdited({ id: f1, segments: seg("right", 5), note: "spit up" }));
await new Promise((r) => setTimeout(r, 5));
b.store.commit(events.entryLogged({ id: d3, kind: "diaper", at: now, poop: true }));
b.store.commit(events.entryEdited({ id: f1, segments: seg("left", 12) }));

// Kill both apps while offline; edits must survive on disk.
await a.close();
await b.close();
a = await openPhone("a", "token-a");
b = await openPhone("b", "token-b");
assert.equal(a.entry(d2)?.kind, "diaper");
assert.equal(b.entry(d3)?.kind, "diaper");
console.log(`ok  offline edits survived an app restart (session pending: A ${a.store.syncStatus().pendingCount}, B ${b.store.syncStatus().pendingCount}; unsent to server: A ${await a.unsent()}, B ${await b.unsent()})`);
await a.close();

// Back online. B (the later edit) reaches the server first, then A.
server = await startServer();
let bUnsent = await b.unsent();
await until("B pushes its offline edits", () => { b.unsent().then((n) => (bUnsent = n)); return bUnsent === 0; });
a = await openPhone("a", "token-a");
const same = () => JSON.stringify(a.rows()) === JSON.stringify(b.rows());
await until("phones converge after reconnect", () => same() && a.entry(d3) && b.entry(d2));
const f = a.entry(f1);
console.log(`    feed segments: ${f.segments === seg("right", 5) ? "A's (earlier edit, synced last)" : "B's (later edit, synced first)"}; note: ${f.note}`);
assert.equal(a.entry(d1).poop, true);
assert.notEqual(a.entry(d1).deletedAt, null);

// With both phones gone and the server restarted, a new phone rebuilds everything from the Durable Object.
const expected = JSON.stringify(a.rows());
await a.close();
await b.close();
await server.stop();
server = await startServer();
const c = await openPhone("c", "token-a");
await until("new phone C gets the household from the server alone", () => JSON.stringify(c.rows()) === expected);
console.log("    entries on C:", c.rows().length);

// A wrong token is refused.
const bad = await openPhone("x", "token-wrong");
bad.store.commit(events.entryLogged({ id: id(), kind: "diaper", at: now, pee: true }));
await new Promise((r) => setTimeout(r, 1500));
console.log(`    wrong token: unsent ${await bad.unsent()}, C sees ${c.rows().length} entries`);

await c.close();
await bad.close().catch(() => {});
await server.stop();
console.log("done");
process.exit(0);
