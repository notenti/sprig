// The contract between the phones and the Worker: ids, request and response bodies, error codes, invite codes and
// the sync socket. Every request is JSON with `Authorization: Bearer <session>`, except sign-in.
//
//   POST   /auth/google, /auth/apple  SignInRequest -> SignInResponse
//   GET    /me                        -> MeResponse
//   POST   /household                 -> HouseholdResponse (201 when created; 200 with the caller's own if they have one)
//   POST   /household/invite          -> InviteResponse (replaces the household's previous code)
//   POST   /household/join            JoinRequest -> HouseholdResponse
//   POST   /household/leave           -> 204 (409 last_member: offer to delete the household instead)
//   DELETE /household                 -> 204 (deletes the log for every member)
//   GET    /household/sync?household= WebSocket to the caller's household's TinyBase MergeableStore (syncPath)
//
// A failed request answers `ErrorResponse` with the status in ERROR_STATUS.

/** `google:<sub>` or `apple:<sub>`: the provider's stable subject id. */
export type UserId = string & { readonly __brand: "UserId" };
/** A lowercase UUID. */
export type HouseholdId = string & { readonly __brand: "HouseholdId" };
/** Six characters from INVITE_ALPHABET, uppercase, without the dash. Show it with formatInviteCode. */
export type InviteCode = string & { readonly __brand: "InviteCode" };

export const PROVIDERS = ["google", "apple"] as const;
export type Provider = (typeof PROVIDERS)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isHouseholdId = (value: unknown): value is HouseholdId => typeof value === "string" && UUID.test(value);
export const isUserId = (value: unknown): value is UserId =>
	typeof value === "string" && /^(google|apple):[^\s]+$/.test(value);

export type SignInRequest = { idToken: string };
/** `expiresAt` is in ms. Sign in again before then. */
export type SignInResponse = { user: UserId; session: string; expiresAt: number };
/** `household` changes when the user joins, leaves or deletes one: a phone that sees a new value resets its local log. */
export type MeResponse = { user: UserId; household: HouseholdId | null };
export type HouseholdResponse = { household: HouseholdId };
/** `expiresAt` is in ms. The code works once. */
export type InviteResponse = { code: InviteCode; expiresAt: number };
/** `code` as the person typed it: parseInviteCode accepts lowercase, spaces and the dash. */
export type JoinRequest = { code: string };

export const ERROR_STATUS = {
	/** The body or a parameter isn't what the endpoint takes. */
	bad_request: 400,
	/** The provider's ID token didn't verify. */
	sign_in_failed: 401,
	/** No session, or it expired or didn't verify. Sign in again. */
	unauthorized: 401,
	/** The server has no client ids for this provider. */
	provider_disabled: 403,
	/** The caller isn't in a household. */
	no_household: 404,
	/** No live invite has this code: wrong, or already used. */
	invite_not_found: 404,
	not_found: 404,
	method_not_allowed: 405,
	/** Joining needs leaving the current household first. */
	already_in_household: 409,
	/** The last member can't leave; deleting the household is the way out. */
	last_member: 409,
	/**
	 * The phone's log belongs to a household the user is no longer in. Reset the local log, ask GET /me, and sync with
	 * the current household. Otherwise the old log, maybe one that was deleted, would merge into the new one.
	 */
	household_changed: 409,
	/** The code was right but is older than 48 hours. Ask for a new one. */
	invite_expired: 410,
	/** /household/sync without a WebSocket upgrade. */
	upgrade_required: 426,
	/** Five wrong codes in the past hour. */
	too_many_attempts: 429,
	server_error: 500,
} as const satisfies Record<string, number>;

export type ErrorCode = keyof typeof ERROR_STATUS;
export type ErrorResponse = { error: ErrorCode };

/**
 * The close code of a sync socket whose user is no longer in its household: they left, or it was deleted. The phone
 * stops syncing, asks GET /me, and resets its local log before syncing with another household.
 */
export const CLOSE_NOT_A_MEMBER = 4003;

/** No 0/O or 1/I/L, so a code read aloud or off a screen can't be mistyped into another valid one. */
export const INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const INVITE_LENGTH = 6;

/** Reads a typed code: case, spaces and dashes don't matter. */
export function parseInviteCode(typed: string): InviteCode | undefined {
	const code = typed.toUpperCase().replace(/[\s-]/g, "");
	return code.length === INVITE_LENGTH && [...code].every((char) => INVITE_ALPHABET.includes(char))
		? (code as InviteCode)
		: undefined;
}

/**
 * Where a phone syncs the log it holds for `household`, the one GET /me named when the log was empty. The server routes
 * by the session alone and only checks that the two still match.
 */
export const syncPath = (household: HouseholdId): string => `/household/sync?household=${household}`;

/** `ABC-234`. */
export const formatInviteCode = (code: InviteCode): string => `${code.slice(0, 3)}-${code.slice(3)}`;

const fieldsOf = (body: unknown): Record<string, unknown> | undefined =>
	typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : undefined;

export function parseSignInRequest(body: unknown): SignInRequest | undefined {
	const idToken = fieldsOf(body)?.idToken;
	return typeof idToken === "string" && idToken.length > 0 ? { idToken } : undefined;
}

/** Returns the parsed code, ready to look up. */
export function parseJoinRequest(body: unknown): InviteCode | undefined {
	const code = fieldsOf(body)?.code;
	return typeof code === "string" ? parseInviteCode(code) : undefined;
}
