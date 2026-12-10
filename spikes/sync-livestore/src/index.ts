import { handleSyncRequest, makeDurableObject, matchSyncRequest } from "@livestore/sync-cf/cf-worker";

// Spike stand-in for the real session check: a token names the member.
const MEMBERS: Record<string, string> = { "token-a": "parent-a", "token-b": "parent-b" };

/** One household's event log, in this object's SQLite. LiveStore owns the tables and the protocol. */
export class SyncBackendDO extends makeDurableObject({
	onPush: (message, { storeId }) => console.log(`push ${storeId}: ${message.batch.map((e) => e.name).join(", ")}`),
}) {}

export default {
	fetch(request: Request, _env: unknown, ctx: any): Promise<Response> | Response {
		const searchParams = matchSyncRequest(request as any);
		if (searchParams === undefined) return new Response("not found", { status: 404 });
		return handleSyncRequest({
			request: request as any,
			searchParams,
			env: { SYNC: ctx.exports.SyncBackendDO },
			ctx,
			syncBackendBinding: "SYNC",
			validatePayload: (payload: any) => {
				if (!MEMBERS[payload?.authToken]) throw new Error("sign in required");
			},
		}) as any;
	},
};
