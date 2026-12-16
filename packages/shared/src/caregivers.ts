// Caregiver links: a household member makes one for someone who looks after the baby without the app or an account
// (a grandparent, a sitter). The link's token is its only credential: whoever opens it sees one baby's last 48 hours
// and can log a feed (a bottle), a diaper or a sleep (asleep, then woke up), marked with the caregiver's name. A link lasts 30 days, can be renewed,
// and a revoked or expired one gets nothing. The server keeps only a hash of the token, so the phone that made a
// link is the one that can send it again; any member can renew or revoke it.
//
//   POST   /caregivers           CaregiverRequest -> CaregiverCreated (201)
//   GET    /caregivers           -> CaregiversResponse (the household's links, expired ones too, without tokens)
//   POST   /caregivers/renew     CaregiverRef -> CaregiverLink (30 more days from now)
//   POST   /caregivers/revoke    CaregiverRef -> 204
//
// No session: the token in the path.
//   GET    /c/<token>            the caregiver's page (HTML)
//   GET    /c/<token>/data       -> CaregiverView
//   POST   /c/<token>/log        CaregiverLog -> 201 CaregiverLogged (200 when the same id was logged before)
//   POST   /c/<token>/undo       CaregiverRef -> 204 (only an entry this link logged, in the last 48 hours)
//   POST   /c/<token>/wake       CaregiverWake -> 204 (ends the baby's running sleep, whoever started it)
import { isEntryId, MAX_TEXT, type Entry, type EntryId, type Medicine, type Reminder } from './entries.ts';

export const CAREGIVER_DAYS = 30;
export const CAREGIVER_LINK_MS = CAREGIVER_DAYS * 24 * 3600_000;
/** What a link reads, and how far back it may log or undo. */
export const CAREGIVER_WINDOW_MS = 48 * 3600_000;
/** Links one household may hold at once. */
export const MAX_CAREGIVER_LINKS = 20;
export const MAX_CAREGIVER_NAME = 40;
/** What a caregiver may log. A caregiver's feed is a bottle; a sleep starts running and ends with a wake. */
export const CAREGIVER_KINDS = ['bottle', 'diaper', 'sleep'] as const;
export type CaregiverKind = (typeof CAREGIVER_KINDS)[number];

/** 32 random bytes, base64url: 43 characters. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const isCaregiverToken = (value: unknown): value is string => typeof value === 'string' && TOKEN.test(value);

/** `baby`: the baby's id, null for the household's first baby. */
export type CaregiverRequest = { name: string; baby: string | null };
export type CaregiverRef = { id: string };
/** `createdBy` is the member who made it. Times in ms. */
export type CaregiverLink = {
  id: string;
  name: string;
  baby: string | null;
  createdBy: string;
  createdAt: number;
  expiresAt: number;
};
/** The token is given once, here: the server keeps only its hash. */
export type CaregiverCreated = CaregiverLink & { token: string };
export type CaregiversResponse = { links: CaregiverLink[] };

/** The path a link opens, on the site that serves caregiver pages. */
export const caregiverPath = (token: string) => `/c/${token}`;

/**
 * What a link's page reads: the baby's entries of the last 48 hours (deleted ones left out), the household's reminders
 * still to come in that span, and the baby's medicines in use, for Coming up. `now` is the server's clock.
 */
export type CaregiverView = {
  caregiver: string;
  baby: { name: string | null };
  now: number;
  expiresAt: number;
  entries: Entry[];
  reminders: Reminder[];
  medicines: Medicine[];
};

/**
 * A feed or diaper from a caregiver. `id` is a new lowercase UUID the page makes, so a retried tap logs once. `at`
 * defaults to now and may be up to 48 hours back. A bottle's amount (mL) and contents are optional; a diaper says pee,
 * poop or both (both false: a dry diaper).
 */
export type CaregiverLog =
  | {
      kind: 'bottle';
      id: EntryId;
      at?: number;
      zone?: string;
      amountML?: number;
      contents?: 'breastMilk' | 'formula';
    }
  | { kind: 'diaper'; id: EntryId; at?: number; zone?: string; pee: boolean; poop: boolean }
  | { kind: 'sleep'; id: EntryId; at?: number; zone?: string };
export type CaregiverLogged = { id: EntryId };
/** Ends a running sleep: `id` is the sleep, `at` when the baby woke (defaults to now). */
export type CaregiverWake = { id: EntryId; at?: number };

const fieldsOf = (body: unknown): Record<string, unknown> | undefined =>
  typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : undefined;

/** The name trimmed, 1 to 40 characters with no line breaks. */
export function parseCaregiverName(name: unknown): string | undefined {
  if (typeof name !== 'string') return undefined;
  const trimmed = name.replace(/\s+/g, ' ').trim();
  return trimmed.length > 0 && trimmed.length <= MAX_CAREGIVER_NAME && trimmed.length <= MAX_TEXT ? trimmed : undefined;
}

export function parseCaregiverRequest(body: unknown): CaregiverRequest | undefined {
  const fields = fieldsOf(body);
  const name = parseCaregiverName(fields?.name);
  const baby = fields?.baby ?? null;
  if (!name || (baby !== null && !(typeof baby === 'string' && isEntryId(baby)))) return undefined;
  return { name, baby };
}

export function parseCaregiverRef(body: unknown): CaregiverRef | undefined {
  const id = fieldsOf(body)?.id;
  return typeof id === 'string' && isEntryId(id) ? { id } : undefined;
}

const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1000;

/** A caregiver's log, or undefined for anything else (another kind, an unknown field, a bad value). */
export function parseCaregiverLog(body: unknown): CaregiverLog | undefined {
  const fields = fieldsOf(body);
  if (!fields) return undefined;
  const { kind, id, at, zone, ...rest } = fields;
  if (typeof id !== 'string' || !isEntryId(id)) return undefined;
  if (at !== undefined && !(typeof at === 'number' && Number.isFinite(at) && at >= 0)) return undefined;
  // The caregiver's time zone, as their browser names it ("Europe/London"): kept with the entry, like a phone's.
  if (zone !== undefined && !(typeof zone === 'string' && /^[A-Za-z0-9_+\-/]{1,64}$/.test(zone))) return undefined;
  const when = { ...(at === undefined ? {} : { at }), ...(zone === undefined ? {} : { zone }) };
  if (kind === 'bottle') {
    const { amountML, contents, ...extra } = rest;
    if (Object.keys(extra).length > 0) return undefined;
    if (amountML !== undefined && !isAmount(amountML)) return undefined;
    if (contents !== undefined && contents !== 'breastMilk' && contents !== 'formula') return undefined;
    return {
      kind,
      id,
      ...when,
      ...(amountML === undefined ? {} : { amountML }),
      ...(contents === undefined ? {} : { contents }),
    };
  }
  if (kind === 'diaper') {
    const { pee, poop, ...extra } = rest;
    if (Object.keys(extra).length > 0 || typeof pee !== 'boolean' || typeof poop !== 'boolean') return undefined;
    return { kind, id, ...when, pee, poop };
  }
  if (kind === 'sleep') return Object.keys(rest).length > 0 ? undefined : { kind, id, ...when };
  return undefined;
}

/** A caregiver's wake, or undefined for anything else. */
export function parseCaregiverWake(body: unknown): CaregiverWake | undefined {
  const fields = fieldsOf(body);
  if (!fields) return undefined;
  const { id, at, ...extra } = fields;
  if (Object.keys(extra).length > 0 || typeof id !== 'string' || !isEntryId(id)) return undefined;
  if (at !== undefined && !(typeof at === 'number' && Number.isFinite(at) && at >= 0)) return undefined;
  return at === undefined ? { id } : { id, at };
}
