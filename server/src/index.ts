import { env } from "cloudflare:workers";
import {
	authConfig,
	issueInvite,
	issueSession,
	verifyGoogleIdToken,
	verifyInvite,
	verifySession,
	type AuthConfig,
	type HouseholdId,
	type UserId,
} from "./auth.ts";
import { Household, parseRecords, USER_HEADER } from "./household.ts";

export { Household };

type Households = DurableObjectNamespace<Household>;

const json = (body: unknown, status = 200) => Response.json(body, { status });
const error = (status: number, message: string) => json({ error: message }, status);
const readJson = (request: Request) => request.json<Record<string, unknown>>().catch(() => null);

async function authenticate(request: Request, config: AuthConfig): Promise<UserId | null> {
	const token = request.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
	if (!token) return null;
	return verifySession(token, config).catch(() => null);
}

async function handle(request: Request, config: AuthConfig, households: Households): Promise<Response> {
	const url = new URL(request.url);
	const method = request.method;

	if (method === "POST" && url.pathname === "/auth/google") {
		const idToken = (await readJson(request))?.idToken;
		if (typeof idToken !== "string") return error(400, "idToken required");
		const user = await verifyGoogleIdToken(idToken, config).catch(() => null);
		if (!user) return error(401, "invalid Google token");
		return json({ user, session: await issueSession(user, config) });
	}

	const user = await authenticate(request, config);
	if (!user) return error(401, "sign in required");

	if (method === "POST" && url.pathname === "/households") {
		const household = crypto.randomUUID() as HouseholdId;
		await households.getByName(household).addMember(user);
		return json({ household }, 201);
	}

	if (method === "POST" && url.pathname === "/join") {
		const invite = (await readJson(request))?.invite;
		const household = typeof invite === "string" ? await verifyInvite(invite, config).catch(() => null) : null;
		if (!household) return error(400, "invalid invite");
		await households.getByName(household).addMember(user);
		return json({ household });
	}

	const match = url.pathname.match(/^\/households\/([0-9a-f-]{36})\/(invites|push|pull|live)$/);
	if (!match) return error(404, "not found");
	const id = match[1] as HouseholdId;
	const household = households.getByName(id);

	switch (`${method} ${match[2]}`) {
		case "POST invites":
			if (!(await household.isMember(user))) return error(403, "not a member");
			return json({ invite: await issueInvite(id, config) }, 201);
		case "POST push": {
			const records = parseRecords(await readJson(request));
			if (!records) return error(400, "invalid records");
			const result = await household.push(user, records);
			return result === "forbidden" ? error(403, "not a member") : json(result);
		}
		case "GET pull": {
			const since = Number(url.searchParams.get("since") ?? "0");
			if (!Number.isSafeInteger(since) || since < 0) return error(400, "invalid cursor");
			const result = await household.pull(user, since);
			return result === "forbidden" ? error(403, "not a member") : json(result);
		}
		case "GET live": {
			const forwarded = new Request(request);
			forwarded.headers.set(USER_HEADER, user);
			return household.fetch(forwarded);
		}
	}
	return error(405, "method not allowed");
}

export default {
	// Annotated: cloudflare.config.ts infers Env from this module, so an inferred signature is circular.
	fetch(request: Request, _env: Env, ctx: ExecutionContext): Promise<Response> {
		return handle(request, authConfig(env), ctx.exports.Household);
	},
} satisfies ExportedHandler<Env>;
