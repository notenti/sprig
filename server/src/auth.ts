import { createLocalJWKSet, createRemoteJWKSet, jwtVerify, SignJWT, type JWTVerifyGetKey } from "jose";

export type UserId = string & { readonly __brand: "UserId" };
export type HouseholdId = string & { readonly __brand: "HouseholdId" };

const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

const ISSUER = "sprig-sync";
const SESSION_DAYS = 30;
const INVITE_DAYS = 7;

export type AuthConfig = {
	clientIds: string[];
	sessionSecret: Uint8Array;
	// Tests inject a local key set; production fetches Google's.
	googleKeys: JWTVerifyGetKey;
};

export function authConfig(env: Env & { GOOGLE_JWKS?: string }): AuthConfig {
	const clientIds = (env.GOOGLE_CLIENT_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
	// jose skips the audience check when none is given, which would accept any Google app's token.
	if (clientIds.length === 0) throw new Error("GOOGLE_CLIENT_IDS is not set");
	if (!env.SESSION_SECRET) throw new Error("SESSION_SECRET is not set");
	return {
		clientIds,
		sessionSecret: new TextEncoder().encode(env.SESSION_SECRET),
		googleKeys: env.GOOGLE_JWKS ? createLocalJWKSet(JSON.parse(env.GOOGLE_JWKS)) : googleKeys,
	};
}

/** Verifies a Google ID token (signature, iss, aud, exp) and returns the Sprig user id. */
export async function verifyGoogleIdToken(idToken: string, config: AuthConfig): Promise<UserId> {
	const { payload } = await jwtVerify(idToken, config.googleKeys, {
		issuer: GOOGLE_ISSUERS,
		audience: config.clientIds,
		algorithms: ["RS256"],
		requiredClaims: ["sub", "exp"],
	});
	return `google:${payload.sub}` as UserId;
}

// Session and invite tokens are both HS256 JWTs. Distinct audiences keep one from passing as the other.
type Purpose = "session" | "invite";

async function sign(purpose: Purpose, sub: string, days: number, config: AuthConfig): Promise<string> {
	return new SignJWT({})
		.setProtectedHeader({ alg: "HS256" })
		.setIssuer(ISSUER)
		.setAudience(purpose)
		.setSubject(sub)
		.setIssuedAt()
		.setExpirationTime(`${days}d`)
		.sign(config.sessionSecret);
}

async function verify(purpose: Purpose, token: string, config: AuthConfig): Promise<string> {
	const { payload } = await jwtVerify(token, config.sessionSecret, {
		issuer: ISSUER,
		audience: purpose,
		algorithms: ["HS256"],
		requiredClaims: ["sub", "exp"],
	});
	return payload.sub!;
}

export const issueSession = (user: UserId, config: AuthConfig) => sign("session", user, SESSION_DAYS, config);
export const verifySession = async (token: string, config: AuthConfig) => (await verify("session", token, config)) as UserId;
export const issueInvite = (household: HouseholdId, config: AuthConfig) => sign("invite", household, INVITE_DAYS, config);
export const verifyInvite = async (token: string, config: AuthConfig) => (await verify("invite", token, config)) as HouseholdId;
