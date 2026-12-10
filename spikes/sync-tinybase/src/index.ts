import { createMergeableStore } from "tinybase";
import { createDurableObjectSqlStoragePersister } from "tinybase/persisters/persister-durable-object-sql-storage";
import { WsServerDurableObject } from "tinybase/synchronizers/synchronizer-ws-server-durable-object";

// Spike stand-in for the real session check: a token names the member.
const MEMBERS: Record<string, string> = { "token-a": "parent-a", "token-b": "parent-b" };
const USER_HEADER = "X-Sprig-User";

/** One household: a MergeableStore persisted in this object's SQLite, synced over hibernating WebSockets. */
export class Household extends WsServerDurableObject {
	createPersister() {
		return createDurableObjectSqlStoragePersister(createMergeableStore(), this.ctx.storage.sql, { mode: "fragmented" });
	}

	authorize(_pathId: string, request: Request) {
		const user = request.headers.get(USER_HEADER);
		return user ? { context: { user } } : undefined;
	}

	// Members may only write log entries, and only soft deletes: removing a cell is refused and converges back.
	canWriteCell(_pathId: string, tableId: string, _rowId: string, _cellId: string, cell: unknown) {
		return tableId === "entries" && cell !== undefined;
	}
}

export default {
	fetch(request: Request, _env: unknown, ctx: any): Promise<Response> | Response {
		const url = new URL(request.url);
		const user = MEMBERS[url.searchParams.get("token") ?? ""];
		if (!user) return new Response("sign in required", { status: 401 });
		const household = url.pathname.slice(1);
		const forwarded = new Request(new URL(`/${household}`, url), request);
		forwarded.headers.set(USER_HEADER, user);
		return ctx.exports.Household.getByName(household).fetch(forwarded);
	},
};
