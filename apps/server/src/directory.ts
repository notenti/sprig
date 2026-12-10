import { DurableObject } from "cloudflare:workers";
import { INVITE_ALPHABET, INVITE_LENGTH, type HouseholdId, type InviteCode, type InviteResponse, type UserId } from "@sprig/shared";

/** The one Directory instance's name. */
export const DIRECTORY = "directory";

const HOUR = 60 * 60 * 1000;
const INVITE_MS = 48 * HOUR;
/** Wrong or expired codes a user may try per hour. With 31^6 codes, guessing a live one is hopeless. */
const MAX_FAILED_JOINS = 5;

type Membership = { household_id: string };
type Invite = { household_id: string; expires_at: number };

export type JoinResult =
	| { household: HouseholdId }
	| { error: "too_many_attempts" | "invite_not_found" | "invite_expired" | "already_in_household" };

/** A random code, uniform over INVITE_ALPHABET: bytes past the last whole multiple of its length are redrawn. */
function randomInviteCode(): InviteCode {
	const limit = 256 - (256 % INVITE_ALPHABET.length);
	let code = "";
	while (code.length < INVITE_LENGTH) {
		for (const byte of crypto.getRandomValues(new Uint8Array(INVITE_LENGTH))) {
			if (byte < limit && code.length < INVITE_LENGTH) code += INVITE_ALPHABET[byte % INVITE_ALPHABET.length];
		}
	}
	return code as InviteCode;
}

/**
 * The single owner of membership and invites: which household each user is in (at most one), and each household's
 * one live invite code. A household exists while it has members, so the last member can't leave, only delete it.
 */
export class Directory extends DurableObject<Env> {
	private sql = this.ctx.storage.sql;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS members (
				user_id TEXT PRIMARY KEY,
				household_id TEXT NOT NULL,
				joined_at INTEGER NOT NULL
			);
			CREATE INDEX IF NOT EXISTS members_by_household ON members (household_id);
			CREATE TABLE IF NOT EXISTS invites (
				household_id TEXT PRIMARY KEY,
				code TEXT NOT NULL UNIQUE,
				expires_at INTEGER NOT NULL
			);
			CREATE TABLE IF NOT EXISTS failed_joins (user_id TEXT NOT NULL, at INTEGER NOT NULL);
			CREATE INDEX IF NOT EXISTS failed_joins_by_user ON failed_joins (user_id, at);
		`);
	}

	householdOf(user: UserId): HouseholdId | null {
		const row = this.sql.exec<Membership>("SELECT household_id FROM members WHERE user_id = ?", user).toArray()[0];
		return row ? (row.household_id as HouseholdId) : null;
	}

	/** The caller's household, made if they have none. Retrying returns the same one. */
	createHousehold(user: UserId): { household: HouseholdId; created: boolean } {
		const existing = this.householdOf(user);
		if (existing) return { household: existing, created: false };
		const household = crypto.randomUUID() as HouseholdId;
		this.sql.exec("INSERT INTO members VALUES (?, ?, ?)", user, household, Date.now());
		return { household, created: true };
	}

	/** A new code for the caller's household. It replaces the household's previous code. */
	createInvite(user: UserId): InviteResponse | { error: "no_household" } {
		const household = this.householdOf(user);
		if (!household) return { error: "no_household" };
		const expiresAt = Date.now() + INVITE_MS;
		for (;;) {
			const code = randomInviteCode();
			// Another household's code, live or expired, keeps its place; draw again.
			if (this.sql.exec("SELECT 1 FROM invites WHERE code = ?", code).toArray().length > 0) continue;
			this.sql.exec(
				`INSERT INTO invites VALUES (?, ?, ?)
				ON CONFLICT (household_id) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at`,
				household,
				code,
				expiresAt,
			);
			return { code, expiresAt };
		}
	}

	/** Uses a code once. Wrong and expired codes count against the caller, five an hour. */
	join(user: UserId, code: InviteCode): JoinResult {
		const now = Date.now();
		this.sql.exec("DELETE FROM failed_joins WHERE at <= ?", now - HOUR);
		const failures = this.sql.exec("SELECT 1 FROM failed_joins WHERE user_id = ?", user).toArray().length;
		if (failures >= MAX_FAILED_JOINS) return { error: "too_many_attempts" };

		const invite = this.sql.exec<Invite>("SELECT household_id, expires_at FROM invites WHERE code = ?", code).toArray()[0];
		if (!invite || invite.expires_at <= now) {
			this.sql.exec("INSERT INTO failed_joins VALUES (?, ?)", user, now);
			return { error: invite ? "invite_expired" : "invite_not_found" };
		}
		const household = invite.household_id as HouseholdId;
		const current = this.householdOf(user);
		if (current === household) return { household };
		if (current) return { error: "already_in_household" };

		this.ctx.storage.transactionSync(() => {
			this.sql.exec("INSERT INTO members VALUES (?, ?, ?)", user, household, now);
			this.sql.exec("DELETE FROM invites WHERE household_id = ?", household);
		});
		return { household };
	}

	/** Takes the caller out of their household and closes their sync sockets. Not being in one is already done. */
	async leave(user: UserId): Promise<{ left: HouseholdId | null } | { error: "last_member" }> {
		const household = this.householdOf(user);
		if (!household) return { left: null };
		const members = this.sql.exec("SELECT 1 FROM members WHERE household_id = ?", household).toArray().length;
		if (members === 1) return { error: "last_member" };
		this.sql.exec("DELETE FROM members WHERE user_id = ?", user);
		// After the row is gone: a socket the Household accepts from now on fails its own membership check.
		await this.ctx.exports.Household.getByName(household).disconnect(user);
		return { left: household };
	}

	/**
	 * Deletes the caller's household for every member. The Household wipes its log first; only then do the members and
	 * invite go, so a retry after a failure finds the household and finishes the job.
	 */
	async deleteHousehold(user: UserId): Promise<{ deleted: HouseholdId | null }> {
		const household = this.householdOf(user);
		if (!household) return { deleted: null };
		await this.ctx.exports.Household.getByName(household).wipe();
		this.ctx.storage.transactionSync(() => {
			this.sql.exec("DELETE FROM members WHERE household_id = ?", household);
			this.sql.exec("DELETE FROM invites WHERE household_id = ?", household);
		});
		return { deleted: household };
	}
}
