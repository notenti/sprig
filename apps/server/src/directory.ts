import { DurableObject } from 'cloudflare:workers';
import {
  CAREGIVER_LINK_MS,
  INVITE_ALPHABET,
  INVITE_LENGTH,
  MAX_CAREGIVER_LINKS,
  type CaregiverCreated,
  type CaregiverLink,
  type CaregiverRequest,
  type DeviceRequest,
  type HouseholdId,
  type InviteCode,
  type InviteResponse,
  type UserId,
} from '@sprig/shared';
import type { Device } from './push.ts';

/** The one Directory instance's name. */
export const DIRECTORY = 'directory';

const HOUR = 60 * 60 * 1000;
const INVITE_MS = 48 * HOUR;
/** Wrong or expired codes a user may try per hour. With 31^6 codes, guessing a live one is hopeless. */
const MAX_FAILED_JOINS = 5;
/**
 * Households one user may make a day. Each one made leaves a Household object behind, even deleted (its tombstone),
 * so this keeps a stranger from making them by the thousand. A family makes one, or a few while trying things out.
 */
export const MAX_HOUSEHOLDS_PER_DAY = 10;
/** Requests one user may make a minute, sync connects included. A phone makes a handful when it opens. */
export const MAX_REQUESTS_PER_MINUTE = 120;
const MINUTE = 60 * 1000;

type Membership = { household_id: string };
type Invite = { household_id: string; expires_at: number };
type DeviceRow = { install_id: string; platform: string; token: string; sandbox: number };
type LinkRow = {
  id: string;
  household_id: string;
  baby_id: string | null;
  name: string;
  created_by: string;
  created_at: number;
  expires_at: number;
};

/** A live caregiver link, as the Worker acts on it. */
export type LiveLink = {
  id: string;
  household: HouseholdId;
  baby: string | null;
  name: string;
  expiresAt: number;
};

const toLink = (row: LinkRow): CaregiverLink => ({
  id: row.id,
  name: row.name,
  baby: row.baby_id,
  createdBy: row.created_by,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
});

/** 32 random bytes as base64url: the link's token, which is never stored. */
function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/** What the Directory keeps of a token: its SHA-256, hex. A leaked database gives no working link. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export type JoinResult =
  | { household: HouseholdId }
  | {
      error: 'too_many_attempts' | 'invite_not_found' | 'invite_expired' | 'already_in_household';
    };

/** A random code, uniform over INVITE_ALPHABET: bytes past the last whole multiple of its length are redrawn. */
function randomInviteCode(): InviteCode {
  const limit = 256 - (256 % INVITE_ALPHABET.length);
  let code = '';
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
			CREATE TABLE IF NOT EXISTS devices (
				install_id TEXT PRIMARY KEY,
				user_id TEXT NOT NULL,
				platform TEXT NOT NULL,
				token TEXT NOT NULL UNIQUE,
				sandbox INTEGER NOT NULL,
				updated_at INTEGER NOT NULL
			);
			CREATE INDEX IF NOT EXISTS devices_by_user ON devices (user_id);
			CREATE TABLE IF NOT EXISTS created_households (user_id TEXT NOT NULL, at INTEGER NOT NULL);
			CREATE INDEX IF NOT EXISTS created_households_by_user ON created_households (user_id, at);
			CREATE TABLE IF NOT EXISTS caregiver_links (
				id TEXT PRIMARY KEY,
				token_hash TEXT NOT NULL UNIQUE,
				household_id TEXT NOT NULL,
				baby_id TEXT,
				name TEXT NOT NULL,
				created_by TEXT NOT NULL,
				created_at INTEGER NOT NULL,
				expires_at INTEGER NOT NULL
			);
			CREATE INDEX IF NOT EXISTS caregiver_links_by_household ON caregiver_links (household_id);
		`);
  }

  /**
   * Requests this minute, per user. In memory only: it costs no storage writes, and an evicted Directory starting
   * afresh only lets someone through a minute early.
   */
  private requests = new Map<UserId, { minute: number; count: number }>();

  /** Counts a request; false once the user has made MAX_REQUESTS_PER_MINUTE this minute. */
  admit(user: UserId, now = Date.now()): boolean {
    const minute = Math.floor(now / MINUTE);
    if (this.requests.size > 10_000) {
      for (const [key, seen] of this.requests) if (seen.minute < minute) this.requests.delete(key);
    }
    const seen = this.requests.get(user);
    if (!seen || seen.minute !== minute) {
      this.requests.set(user, { minute, count: 1 });
      return true;
    }
    seen.count += 1;
    return seen.count <= MAX_REQUESTS_PER_MINUTE;
  }

  householdOf(user: UserId): HouseholdId | null {
    const row = this.sql.exec<Membership>('SELECT household_id FROM members WHERE user_id = ?', user).toArray()[0];
    return row ? (row.household_id as HouseholdId) : null;
  }

  /** The caller's household, made if they have none (MAX_HOUSEHOLDS_PER_DAY). Retrying returns the same one. */
  createHousehold(user: UserId): { household: HouseholdId; created: boolean } | { error: 'too_many_requests' } {
    const existing = this.householdOf(user);
    if (existing) return { household: existing, created: false };
    const now = Date.now();
    this.sql.exec('DELETE FROM created_households WHERE at <= ?', now - 24 * HOUR);
    const made = this.sql.exec('SELECT 1 FROM created_households WHERE user_id = ?', user).toArray().length;
    if (made >= MAX_HOUSEHOLDS_PER_DAY) return { error: 'too_many_requests' };
    const household = crypto.randomUUID() as HouseholdId;
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT INTO members VALUES (?, ?, ?)', user, household, now);
      this.sql.exec('INSERT INTO created_households VALUES (?, ?)', user, now);
    });
    return { household, created: true };
  }

  /** The caller's install and its push token. A token another install had moves here (the app was reinstalled). */
  registerDevice(user: UserId, device: DeviceRequest): void {
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM devices WHERE token = ? AND install_id != ?', device.token, device.install);
      this.sql.exec(
        `INSERT INTO devices VALUES (?, ?, ?, ?, ?, ?)
				ON CONFLICT (install_id) DO UPDATE SET user_id = excluded.user_id, platform = excluded.platform,
				token = excluded.token, sandbox = excluded.sandbox, updated_at = excluded.updated_at`,
        device.install,
        user,
        device.platform,
        device.token,
        device.sandbox ? 1 : 0,
        Date.now(),
      );
    });
  }

  /** Forgets the caller's install (signing out). Someone else's is left alone. */
  removeDevice(user: UserId, install: string): void {
    this.sql.exec('DELETE FROM devices WHERE install_id = ? AND user_id = ?', install, user);
  }

  /** Every registered install of the household's members, to wake after a change. */
  devicesOf(household: HouseholdId): Device[] {
    return this.sql
      .exec<DeviceRow>(
        `SELECT d.install_id, d.platform, d.token, d.sandbox FROM devices d
				JOIN members m ON m.user_id = d.user_id WHERE m.household_id = ?`,
        household,
      )
      .toArray()
      .map((row) => ({
        install: row.install_id,
        platform: row.platform as Device['platform'],
        token: row.token,
        sandbox: row.sandbox === 1,
      }));
  }

  /** Tokens APNs or FCM said are gone. */
  forgetTokens(tokens: string[]): void {
    for (const token of tokens) this.sql.exec('DELETE FROM devices WHERE token = ?', token);
  }

  /** A new code for the caller's household. It replaces the household's previous code. */
  createInvite(user: UserId): InviteResponse | { error: 'no_household' } {
    const household = this.householdOf(user);
    if (!household) return { error: 'no_household' };
    const expiresAt = Date.now() + INVITE_MS;
    for (;;) {
      const code = randomInviteCode();
      // Another household's code, live or expired, keeps its place; draw again.
      if (this.sql.exec('SELECT 1 FROM invites WHERE code = ?', code).toArray().length > 0) continue;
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
    this.sql.exec('DELETE FROM failed_joins WHERE at <= ?', now - HOUR);
    const failures = this.sql.exec('SELECT 1 FROM failed_joins WHERE user_id = ?', user).toArray().length;
    if (failures >= MAX_FAILED_JOINS) return { error: 'too_many_attempts' };

    const invite = this.sql
      .exec<Invite>('SELECT household_id, expires_at FROM invites WHERE code = ?', code)
      .toArray()[0];
    if (!invite || invite.expires_at <= now) {
      this.sql.exec('INSERT INTO failed_joins VALUES (?, ?)', user, now);
      return { error: invite ? 'invite_expired' : 'invite_not_found' };
    }
    const household = invite.household_id as HouseholdId;
    const current = this.householdOf(user);
    if (current === household) return { household };
    if (current) return { error: 'already_in_household' };

    this.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT INTO members VALUES (?, ?, ?)', user, household, now);
      this.sql.exec('DELETE FROM invites WHERE household_id = ?', household);
    });
    return { household };
  }

  /** Takes the caller out of their household and closes their sync sockets. Not being in one is already done. */
  async leave(user: UserId): Promise<{ left: HouseholdId | null } | { error: 'last_member' }> {
    const household = this.householdOf(user);
    if (!household) return { left: null };
    const members = this.sql.exec('SELECT 1 FROM members WHERE household_id = ?', household).toArray().length;
    if (members === 1) return { error: 'last_member' };
    this.sql.exec('DELETE FROM members WHERE user_id = ?', user);
    // After the row is gone: a socket the Household accepts from now on fails its own membership check.
    await this.ctx.exports.Household.getByName(household).disconnect(user);
    return { left: household };
  }

  /**
   * Forgets a user who deleted their account: out of their household (deleting it if they were the last one in), and
   * their devices, failed join attempts and households-made count gone. A retry after a failure finishes the job.
   */
  async deleteAccount(user: UserId): Promise<void> {
    const left = await this.leave(user);
    if ('error' in left) await this.deleteHousehold(user);
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM devices WHERE user_id = ?', user);
      this.sql.exec('DELETE FROM failed_joins WHERE user_id = ?', user);
      this.sql.exec('DELETE FROM created_households WHERE user_id = ?', user);
    });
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
      this.sql.exec('DELETE FROM members WHERE household_id = ?', household);
      this.sql.exec('DELETE FROM invites WHERE household_id = ?', household);
      this.sql.exec('DELETE FROM caregiver_links WHERE household_id = ?', household);
    });
    return { deleted: household };
  }

  // MARK: Caregiver links

  /** A new link for the caller's household. Its token is returned once; only its hash is kept. */
  async createCaregiverLink(
    user: UserId,
    request: CaregiverRequest,
  ): Promise<CaregiverCreated | { error: 'no_household' | 'too_many_links' }> {
    const token = randomToken();
    const hash = await hashToken(token);
    // No await from here on, so two requests at once can't both take the last place.
    const household = this.householdOf(user);
    if (!household) return { error: 'no_household' };
    const held = this.sql.exec('SELECT 1 FROM caregiver_links WHERE household_id = ?', household).toArray().length;
    if (held >= MAX_CAREGIVER_LINKS) return { error: 'too_many_links' };
    const now = Date.now();
    const row: LinkRow = {
      id: crypto.randomUUID(),
      household_id: household,
      baby_id: request.baby,
      name: request.name,
      created_by: user,
      created_at: now,
      expires_at: now + CAREGIVER_LINK_MS,
    };
    this.sql.exec(
      'INSERT INTO caregiver_links VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      row.id,
      hash,
      row.household_id,
      row.baby_id,
      row.name,
      row.created_by,
      row.created_at,
      row.expires_at,
    );
    return { ...toLink(row), token };
  }

  /** The caller's household's links, newest first, expired ones too (they can be renewed). */
  caregiverLinks(user: UserId): CaregiverLink[] | { error: 'no_household' } {
    const household = this.householdOf(user);
    if (!household) return { error: 'no_household' };
    return this.sql
      .exec<LinkRow>('SELECT * FROM caregiver_links WHERE household_id = ? ORDER BY created_at DESC', household)
      .toArray()
      .map(toLink);
  }

  /** 30 more days from now, for a link of the caller's household, expired or not. */
  renewCaregiverLink(user: UserId, id: string): CaregiverLink | { error: 'no_household' | 'link_not_found' } {
    const household = this.householdOf(user);
    if (!household) return { error: 'no_household' };
    const row = this.sql
      .exec<LinkRow>(
        'UPDATE caregiver_links SET expires_at = ? WHERE id = ? AND household_id = ? RETURNING *',
        Date.now() + CAREGIVER_LINK_MS,
        id,
        household,
      )
      .toArray()[0];
    return row ? toLink(row) : { error: 'link_not_found' };
  }

  /** Forgets a link of the caller's household: its token opens nothing from now on. link_not_found: already gone. */
  revokeCaregiverLink(user: UserId, id: string): { error: 'no_household' | 'link_not_found' } | { revoked: true } {
    const household = this.householdOf(user);
    if (!household) return { error: 'no_household' };
    const gone = this.sql
      .exec('DELETE FROM caregiver_links WHERE id = ? AND household_id = ? RETURNING id', id, household)
      .toArray();
    return gone.length > 0 ? { revoked: true } : { error: 'link_not_found' };
  }

  /** The live link a token opens, or null for a wrong, revoked or expired one. */
  async caregiverLink(token: string, now = Date.now()): Promise<LiveLink | null> {
    const row = this.sql
      .exec<LinkRow>('SELECT * FROM caregiver_links WHERE token_hash = ?', await hashToken(token))
      .toArray()[0];
    if (!row || row.expires_at <= now) return null;
    return {
      id: row.id,
      household: row.household_id as HouseholdId,
      baby: row.baby_id,
      name: row.name,
      expiresAt: row.expires_at,
    };
  }
}
