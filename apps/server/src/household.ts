import { DurableObject } from "cloudflare:workers";
import type { UserId } from "./auth.ts";

/** What a client pushes: one whole record. `updatedAt` is when the edit was made, in ms; `payload` is any JSON. */
export type SyncRecord = { id: string; updatedAt: number; deleted: boolean; payload: unknown };
/** What the server holds: the record plus its place in the household's write order. */
export type StoredRecord = SyncRecord & { seq: number; author: UserId };

export type PushResult = { cursor: number; results: { id: string; applied: boolean; record: StoredRecord }[] };
export type PullResult = { cursor: number; records: StoredRecord[]; more: boolean };
export type Forbidden = "forbidden";

/** Set by the Worker after it verifies the session; the Worker overwrites any client-sent value. */
export const USER_HEADER = "X-Sprig-User";

const PAGE = 500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Row = { id: string; seq: number; updated_at: number; deleted: number; payload: string; author: string };

const toRecord = (row: Row): StoredRecord => ({
	id: row.id,
	seq: row.seq,
	updatedAt: row.updated_at,
	deleted: row.deleted === 1,
	payload: JSON.parse(row.payload),
	author: row.author as UserId,
});

export function parseRecords(body: unknown): SyncRecord[] | null {
	const list = (body as { records?: unknown } | null)?.records;
	if (!Array.isArray(list) || list.length === 0 || list.length > PAGE) return null;
	const records: SyncRecord[] = [];
	for (const item of list) {
		const { id, updatedAt, deleted, payload } = (item ?? {}) as Record<string, unknown>;
		if (typeof id !== "string" || !UUID.test(id)) return null;
		if (typeof updatedAt !== "number" || !Number.isSafeInteger(updatedAt) || updatedAt < 0) return null;
		if (typeof deleted !== "boolean" || payload === undefined) return null;
		records.push({ id, updatedAt, deleted, payload });
	}
	return records;
}

/** One household: its members and every record, in one SQLite database. All writes run here, in order. */
export class Household extends DurableObject {
	private sql = this.ctx.storage.sql;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.sql.exec("CREATE TABLE IF NOT EXISTS members (user_id TEXT PRIMARY KEY, joined_at INTEGER NOT NULL)");
		this.sql.exec(`CREATE TABLE IF NOT EXISTS records (
			id TEXT PRIMARY KEY,
			seq INTEGER NOT NULL UNIQUE,
			updated_at INTEGER NOT NULL,
			deleted INTEGER NOT NULL,
			payload TEXT NOT NULL,
			author TEXT NOT NULL
		)`);
	}

	addMember(user: UserId): void {
		this.sql.exec("INSERT OR IGNORE INTO members VALUES (?, ?)", user, Date.now());
	}

	isMember(user: UserId): boolean {
		return this.sql.exec("SELECT 1 FROM members WHERE user_id = ?", user).toArray().length > 0;
	}

	push(user: UserId, records: SyncRecord[]): PushResult | Forbidden {
		if (!this.isMember(user)) return "forbidden";
		const results = this.ctx.storage.transactionSync(() => records.map((r) => this.write(user, r)));
		const cursor = this.cursor();
		if (results.some((r) => r.applied)) {
			const notice = JSON.stringify({ type: "changed", cursor });
			for (const ws of this.ctx.getWebSockets()) ws.send(notice);
		}
		return { cursor, results };
	}

	pull(user: UserId, since: number): PullResult | Forbidden {
		if (!this.isMember(user)) return "forbidden";
		const rows = this.sql.exec<Row>("SELECT * FROM records WHERE seq > ? ORDER BY seq LIMIT ?", since, PAGE + 1).toArray();
		const page = rows.slice(0, PAGE);
		return { cursor: page.at(-1)?.seq ?? since, records: page.map(toRecord), more: rows.length > PAGE };
	}

	/** Live channel: a "changed" notice after each applied push; the client then pulls. */
	async fetch(request: Request): Promise<Response> {
		const user = request.headers.get(USER_HEADER) as UserId | null;
		if (!user || !this.isMember(user)) return new Response("forbidden", { status: 403 });
		if (request.headers.get("Upgrade") !== "websocket") return new Response("expected a WebSocket", { status: 426 });
		const [client, server] = Object.values(new WebSocketPair());
		this.ctx.acceptWebSocket(server);
		return new Response(null, { status: 101, webSocket: client });
	}

	// Last write wins by the edit's own time. An equal time keeps the stored version, so a retried push is a no-op.
	private write(user: UserId, r: SyncRecord): PushResult["results"][number] {
		const current = this.sql.exec<Row>("SELECT * FROM records WHERE id = ?", r.id).toArray()[0];
		if (current && r.updatedAt <= current.updated_at) return { id: r.id, applied: false, record: toRecord(current) };
		const row = this.sql
			.exec<Row>(
				`INSERT INTO records (id, seq, updated_at, deleted, payload, author)
				VALUES (?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM records), ?, ?, ?, ?)
				ON CONFLICT (id) DO UPDATE SET
					seq = excluded.seq, updated_at = excluded.updated_at, deleted = excluded.deleted,
					payload = excluded.payload, author = excluded.author
				RETURNING *`,
				r.id,
				r.updatedAt,
				r.deleted ? 1 : 0,
				JSON.stringify(r.payload),
				user,
			)
			.one();
		return { id: r.id, applied: true, record: toRecord(row) };
	}

	private cursor(): number {
		return this.sql.exec<{ seq: number }>("SELECT COALESCE(MAX(seq), 0) AS seq FROM records").one().seq;
	}
}
