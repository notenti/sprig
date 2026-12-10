import { CLOSE_NOT_A_MEMBER, ENTRIES, isUserId, isValidCell, isValidValue, type HouseholdId, type UserId } from "@sprig/shared";
import { createMergeableStore, type MergeableStore } from "tinybase";
import { createDurableObjectSqlStoragePersister } from "tinybase/persisters/persister-durable-object-sql-storage";
import { WsServerDurableObject } from "tinybase/synchronizers/synchronizer-ws-server-durable-object";
import { DIRECTORY } from "./directory.ts";

/** Set by the Worker on the upgrade request it forwards, after it checks the session. It overwrites any client value. */
export const USER_HEADER = "X-Sprig-User";

type Access = { context: { user: UserId } };
const userOf = (socket: WebSocket) => (socket.deserializeAttachment() as Access | null)?.context.user;

/**
 * One household's log: a TinyBase MergeableStore in this object's SQLite, synced with each member's phone over a
 * hibernating WebSocket. Every write a phone sends passes through canWriteCell and canWriteValue; a refused write is
 * corrected on that phone alone, so every phone converges on what the server holds.
 */
export class Household extends WsServerDurableObject<Env> {
	// Assigned in createPersister, which the base constructor calls before this class's fields are initialized.
	private declare store: MergeableStore;
	/** A deleted household keeps one row in `sprig_deleted`, so no socket can open on it and re-upload a phone's copy. */
	private deleted: boolean;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS sprig_deleted (at INTEGER NOT NULL)");
		this.deleted = ctx.storage.sql.exec("SELECT 1 FROM sprig_deleted").toArray().length > 0;
	}

	createPersister() {
		this.store = createMergeableStore();
		// No TinyBase schema here: a schema would drop cells it doesn't know when loading old data.
		return createDurableObjectSqlStoragePersister(this.store, this.ctx.storage.sql, { mode: "fragmented" });
	}

	async authorize(_pathId: string, request: Request): Promise<Access | undefined> {
		// TinyBase starts the server's own synchronizer on a timer once the store loads, and ignores sync messages
		// until then, so the first phone on a just-woken household waited out a 1 s request timeout. Yielding once lets
		// that timer run first.
		await new Promise((resolve) => setTimeout(resolve, 0));
		const user = request.headers.get(USER_HEADER);
		return isUserId(user) && !this.deleted ? { context: { user } } : undefined;
	}

	// The Worker checked membership before forwarding the socket, but the user may have left since. Checking again
	// once the socket is accepted closes that gap: a leave that lands after this check closes the socket (disconnect).
	onClientId(pathId: string, clientId: string, addedOrRemoved: 1 | -1) {
		const socket = addedOrRemoved === 1 ? this.ctx.getWebSockets(clientId)[0] : undefined;
		const user = socket && userOf(socket);
		if (!socket || !user) return;
		this.ctx.waitUntil(
			this.ctx.exports.Directory.getByName(DIRECTORY)
				.householdOf(user)
				.then(
					(household) => household !== (pathId as HouseholdId) && socket.close(CLOSE_NOT_A_MEMBER, "not a member"),
					() => socket.close(1011, "membership check failed"),
				),
		);
	}

	/** Only valid cells of `entries`. No removals, so deletes stay soft, and an entry's kind never changes. */
	canWriteCell(_pathId: string, tableId: string, rowId: string, cellId: string, cell: unknown) {
		if (this.deleted || !isValidCell(tableId, rowId, cellId, cell)) return false;
		if (cellId !== "kind") return true;
		const kind = this.store.getCell(ENTRIES, rowId, "kind");
		return kind === undefined || kind === cell;
	}

	/** The baby's profile values. Clearing one writes null; removing it is refused. */
	canWriteValue(_pathId: string, valueId: string, value: unknown) {
		return !this.deleted && isValidValue(valueId, value);
	}

	/** Closes the user's sockets after they leave. */
	disconnect(user: UserId) {
		for (const socket of this.ctx.getWebSockets()) {
			if (userOf(socket) === user) socket.close(CLOSE_NOT_A_MEMBER, "not a member");
		}
	}

	/** Deletes the log and leaves the tombstone in one transaction, then closes every socket. Safe to repeat. */
	wipe() {
		const sql = this.ctx.storage.sql;
		this.ctx.storage.transactionSync(() => {
			// Every table but the tombstone: TinyBase's, whatever their names. `_cf_` and `sqlite_` tables are internal.
			const tables = sql
				.exec<{ name: string }>(
					`SELECT name FROM sqlite_master WHERE type = 'table' AND name != 'sprig_deleted'
					AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'`,
				)
				.toArray();
			for (const { name } of tables) sql.exec(`DELETE FROM "${name}"`);
			sql.exec("DELETE FROM sprig_deleted");
			sql.exec("INSERT INTO sprig_deleted VALUES (?)", Date.now());
		});
		this.deleted = true;
		for (const socket of this.ctx.getWebSockets()) socket.close(CLOSE_NOT_A_MEMBER, "household deleted");
	}
}
