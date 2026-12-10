import { evictAllDurableObjects, SELF } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { generateKeyPair, importJWK, SignJWT, type CryptoKey } from "jose";
import { describe, expect, it } from "vite-plus/test";
import type { PullResult, PushResult, SyncRecord } from "../src/household.ts";

const BASE = "https://sync.test";
const ANDROID_CLIENT = "test-android.apps.googleusercontent.com";
const googleJwk = JSON.parse((env as unknown as { TEST_GOOGLE_PRIVATE_JWK: string }).TEST_GOOGLE_PRIVATE_JWK);
const googleKey = await importJWK(googleJwk, "RS256");

type Claims = { sub: string; aud?: string; iss?: string; exp?: string | number; key?: CryptoKey };

function googleIdToken({ sub, aud = ANDROID_CLIENT, iss = "https://accounts.google.com", exp = "1h", key }: Claims) {
	return new SignJWT({ email_verified: true })
		.setProtectedHeader({ alg: "RS256", kid: googleJwk.kid })
		.setIssuer(iss)
		.setAudience(aud)
		.setSubject(sub)
		.setIssuedAt()
		.setExpirationTime(exp)
		.sign(key ?? googleKey);
}

async function call(method: string, path: string, session?: string, body?: unknown) {
	const response = await SELF.fetch(BASE + path, {
		method,
		headers: session ? { Authorization: `Bearer ${session}` } : {},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	return { status: response.status, body: (await response.json()) as any };
}

/** A phone: signs in with Google, keeps its household and pull cursor. */
async function signIn(sub: string) {
	const { status, body } = await call("POST", "/auth/google", undefined, { idToken: await googleIdToken({ sub }) });
	expect(status).toBe(200);
	const client = {
		session: body.session as string,
		household: "",
		cursor: 0,
		async create() {
			client.household = (await call("POST", "/households", client.session)).body.household;
		},
		async invite(): Promise<string> {
			return (await call("POST", `/households/${client.household}/invites`, client.session)).body.invite;
		},
		async join(invite: string) {
			client.household = (await call("POST", "/join", client.session, { invite })).body.household;
		},
		async push(...records: SyncRecord[]): Promise<PushResult> {
			const { status, body } = await call("POST", `/households/${client.household}/push`, client.session, { records });
			expect(status).toBe(200);
			return body;
		},
		async pull() {
			const { status, body } = await call("GET", `/households/${client.household}/pull?since=${client.cursor}`, client.session);
			expect(status).toBe(200);
			client.cursor = (body as PullResult).cursor;
			return (body as PullResult).records;
		},
	};
	return client;
}

/** Two parents in one household: A creates it and invites B. */
async function household() {
	const [a, b] = await Promise.all([signIn("parent-a"), signIn("parent-b")]);
	await a.create();
	await b.join(await a.invite());
	expect(b.household).toBe(a.household);
	return { a, b };
}

const diaper = (id: string, updatedAt: number, payload: object, deleted = false): SyncRecord => ({
	id,
	updatedAt,
	deleted,
	payload: { kind: "diaper", ...payload },
});

describe("sync between two members", () => {
	it("carries a create, an edit and a soft delete across", async () => {
		const { a, b } = await household();
		const id = crypto.randomUUID();

		expect((await a.push(diaper(id, 1_000, { pee: true }))).results[0].applied).toBe(true);
		await evictAllDurableObjects(); // B's pull is served from SQLite, not memory.
		expect(await b.pull()).toMatchObject([{ id, updatedAt: 1_000, deleted: false, payload: { pee: true } }]);

		await b.push(diaper(id, 2_000, { pee: true, poop: true }));
		expect(await a.pull()).toMatchObject([{ id, updatedAt: 2_000, payload: { pee: true, poop: true }, author: "google:parent-b" }]);

		await a.push(diaper(id, 3_000, { pee: true, poop: true }, true));
		expect(await b.pull()).toMatchObject([{ id, updatedAt: 3_000, deleted: true, payload: { poop: true } }]);
		expect(await b.pull()).toEqual([]);
	});

	it("keeps the newer edit when an older one arrives later", async () => {
		const { a, b } = await household();
		const id = crypto.randomUUID();
		await a.push(diaper(id, 1_000, { pee: true }));
		await b.pull();
		// B edits offline at 1,500; A edits at 2,000 and reaches the server first.
		const winner = await a.push(diaper(id, 2_000, { poop: true }));

		const late = await b.push(diaper(id, 1_500, { pee: false }));
		expect(late.results[0]).toMatchObject({ applied: false, record: { updatedAt: 2_000, payload: { poop: true } } });
		expect(late.cursor).toBe(winner.cursor);
		expect(await b.pull()).toMatchObject([{ id, updatedAt: 2_000, payload: { poop: true } }]);

		// A retried push is a no-op: same version back, cursor unmoved.
		const retry = await a.push(diaper(id, 2_000, { poop: true }));
		expect(retry.results[0]).toMatchObject({ applied: false, record: winner.results[0].record });
		expect(retry.cursor).toBe(winner.cursor);
	});

	it("sends a change notice over the WebSocket", async () => {
		const { a, b } = await household();
		const response = await SELF.fetch(`${BASE}/households/${b.household}/live`, {
			headers: { Upgrade: "websocket", Authorization: `Bearer ${b.session}` },
		});
		expect(response.status).toBe(101);
		const socket = response.webSocket!;
		socket.accept();
		const notice = new Promise<string>((resolve) => socket.addEventListener("message", (e) => resolve(e.data as string)));

		const { cursor } = await a.push(diaper(crypto.randomUUID(), 1_000, { pee: true }));
		expect(JSON.parse(await notice)).toEqual({ type: "changed", cursor });
		socket.close();
	});
});

describe("access", () => {
	it("rejects missing, forged and misused tokens", async () => {
		const { a } = await household();
		const otherGoogleKey = (await generateKeyPair("RS256")).privateKey;
		const forgedSession = await new SignJWT({})
			.setProtectedHeader({ alg: "HS256" })
			.setIssuer("sprig-sync")
			.setAudience("session")
			.setSubject("google:parent-a")
			.setExpirationTime("1h")
			.sign(new TextEncoder().encode("not-the-secret"));
		const invite = await a.invite();

		for (const session of [undefined, "garbage", forgedSession, invite]) {
			expect((await call("POST", "/households", session)).status).toBe(401);
			expect((await call("GET", `/households/${a.household}/pull?since=0`, session)).status).toBe(401);
		}

		const badGoogleTokens = await Promise.all([
			googleIdToken({ sub: "x", key: otherGoogleKey }),
			googleIdToken({ sub: "x", aud: "someone-elses-app.apps.googleusercontent.com" }),
			googleIdToken({ sub: "x", iss: "https://evil.example.com" }),
			googleIdToken({ sub: "x", exp: Math.floor(Date.now() / 1000) - 60 }),
		]);
		for (const idToken of badGoogleTokens) {
			expect((await call("POST", "/auth/google", undefined, { idToken })).status).toBe(401);
		}
		expect((await call("POST", "/auth/google", undefined, { idToken: await googleIdToken({ sub: "x", aud: "test-ios.apps.googleusercontent.com" }) })).status).toBe(200);
	});

	it("keeps a household closed to members of another", async () => {
		const { a } = await household();
		await a.push(diaper(crypto.randomUUID(), 1_000, { pee: true }));
		const outsider = await signIn("outsider");
		await outsider.create();

		const theirs = `/households/${a.household}`;
		expect((await call("GET", `${theirs}/pull?since=0`, outsider.session)).status).toBe(403);
		expect((await call("POST", `${theirs}/push`, outsider.session, { records: [diaper(crypto.randomUUID(), 1, {})] })).status).toBe(403);
		expect((await call("POST", `${theirs}/invites`, outsider.session)).status).toBe(403);
		const live = await SELF.fetch(`${BASE}${theirs}/live`, { headers: { Upgrade: "websocket", Authorization: `Bearer ${outsider.session}` } });
		expect(live.status).toBe(403);
		await live.text();
		expect(await outsider.pull()).toEqual([]);
	});

	it("rejects malformed records", async () => {
		const { a } = await household();
		const bad = [{ id: "not-a-uuid", updatedAt: 1, deleted: false, payload: {} }];
		expect((await call("POST", `/households/${a.household}/push`, a.session, { records: bad })).status).toBe(400);
	});
});
