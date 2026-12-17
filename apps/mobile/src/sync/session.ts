// The account and household: who is signed in, which household this phone's log belongs to, and
// the sync client for it. Without an account the app works fully on its own; sharing is a
// Settings step, never a gate.
//
// The server is the judge of the household (GET /me). This phone checks it at launch, on resume
// and when sync stops working, and follows it:
// - the same household: keep syncing;
// - none (left, deleted, or not set up yet): stop syncing, keep the log;
// - a different one: a log that synced with another household is emptied first, so an old (maybe
//   deleted) log never merges into the new one. A log that never synced stays and joins.
// - 401: the session is gone. Sign out quietly; the log stays.
import {
  ERROR_STATUS,
  type AccountDeletion,
  type ErrorCode,
  type HouseholdResponse,
  type InviteResponse,
  type MeResponse,
  type SignInResponse,
} from '@sprig/shared';
import * as AppleAuthentication from 'expo-apple-authentication';
import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { signInWithGoogle, signOutOfGoogle } from '../../modules/google-sign-in';
import { setAuthor } from '../data/author';
import { resetLog, store } from '../data/store';
import { startSync, type SyncClient, type SyncStatus } from './client';
import { GOOGLE_SERVER_CLIENT_ID, OLD_SERVER_URL, SERVER_URL } from './config';
import { onPushToken, pushToken, type PushToken } from './pushToken';

const KEY = 'sprig.session';
/** The household this phone's log last synced with. Its log came from there. */
const SYNCED_KEY = 'sprig.syncedHousehold';
/** A random id for this install, kept for as long as the app is: the server keys push tokens by it. */
const INSTALL_KEY = 'sprig.install';
/** When this phone last had a live connection to the household (ms), so Today can say how stale it is. */
const SYNCED_AT_KEY = 'sprig.syncedAt';

/**
 * iPhone: readable from the phone's first unlock after it starts, not only while it's unlocked, so a silent push can
 * sync a locked phone (src/sync/wake.ts). Android ignores it.
 */
const KEYCHAIN: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };
const keep = (key: string, value: string) => SecureStore.setItemAsync(key, value, KEYCHAIN);

let install: Promise<string> | undefined;
function installId(): Promise<string> {
  install ??= SecureStore.getItemAsync(INSTALL_KEY).then(
    async (id) => {
      if (id) return id;
      const fresh = randomUUID().toLowerCase();
      await keep(INSTALL_KEY, fresh);
      return fresh;
    },
    (error: unknown) => {
      // The keychain is locked: ask again next time.
      install = undefined;
      throw error;
    },
  );
  return install;
}

/** The account and token the server last accepted, so a launch doesn't send them again. */
let registered: string | undefined;
/** Tells the server where to wake this phone when the other parent logs something. Best effort. */
async function registerDevice(token?: PushToken | null) {
  const as = account;
  if (!as) return;
  token ??= await pushToken();
  if (!token) return;
  const key = `${as.user} ${token.token}`;
  if (key === registered) return;
  const body = JSON.stringify({ install: await installId(), ...token });
  await call<void>('/device', { method: 'PUT', body }, as)
    .then(() => (registered = key))
    .catch(() => undefined);
}

/** `label` is what Settings shows: the Google or Apple email (maybe Apple's relay address), or the user id. */
type Account = { server: string; token: string; user: string; label: string };
type Saved = Account & { household: string | null };

export type SharingState = {
  /** Null when signed out. */
  user: string | null;
  /** The signed-in account, as Settings shows it. */
  label: string | null;
  household: string | null;
  status: SyncStatus;
  /** When the phone was last in step with the household (ms), or null if it never has been. */
  syncedAt: number | null;
  /** The log came from a household this phone is no longer in: joining or creating one empties it. */
  logFromAnotherHousehold: boolean;
};

let account: Account | null = null;
let household: string | null = null;
let synced: string | null = null;
let client: SyncClient | undefined;
let status: SyncStatus = 'off';
let syncedAt: number | null = null;
let snapshot: SharingState = {
  user: null,
  label: null,
  household: null,
  status: 'off',
  syncedAt: null,
  logFromAnotherHousehold: false,
};
const listeners = new Set<() => void>();

function emit() {
  setAuthor(account?.user ?? null);
  snapshot = {
    user: account?.user ?? null,
    label: account?.label ?? null,
    household,
    status,
    syncedAt,
    logFromAnotherHousehold: synced != null && synced !== household,
  };
  for (const l of listeners) l();
}

/** A failed call: `code` is the server's error, or `network` when it couldn't be reached. */
export class SharingError extends Error {
  constructor(readonly code: ErrorCode | 'network') {
    super(code);
  }
}

async function call<T>(path: string, init: RequestInit = {}, as: Account | null = account): Promise<T> {
  if (!as) throw new SharingError('unauthorized');
  let res: Response;
  try {
    res = await fetch(as.server.replace(/\/$/, '') + path, {
      ...init,
      headers: { Authorization: `Bearer ${as.token}`, 'Content-Type': 'application/json' },
    });
  } catch {
    throw new SharingError('network');
  }
  if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;
  const body = (await res.json().catch(() => ({}))) as { error?: ErrorCode };
  const code =
    body.error && body.error in ERROR_STATUS ? body.error : res.status === 401 ? 'unauthorized' : 'server_error';
  // The session expired or was revoked: sign out quietly, the log stays.
  if (code === 'unauthorized' && as === account) await signOut();
  throw new SharingError(code);
}

/** A signed-in call for other parts of sharing (caregiver links: src/sync/caregivers.ts). */
export const request = <T>(path: string, init: RequestInit = {}) => call<T>(path, init);
/** The server this phone is signed in to: the deployed Worker, or a local one in a debug build. */
export const currentServer = () => account?.server ?? null;

async function save() {
  if (account) await keep(KEY, JSON.stringify({ ...account, household } satisfies Saved));
  else await SecureStore.deleteItemAsync(KEY);
}

function stopClient() {
  const old = client;
  client = undefined;
  status = 'off';
  return old?.stop();
}

/** Points this phone at `next`, emptying a log that came from another household first. */
async function follow(next: string | null) {
  if (next === household && (next == null || client)) return;
  await stopClient();
  household = next;
  await save();
  if (next) {
    if (synced && synced !== next) await resetLog();
    synced = next;
    await keep(SYNCED_KEY, next);
    run(next);
  }
  emit();
}

function markSynced() {
  syncedAt = Date.now();
  keep(SYNCED_AT_KEY, String(syncedAt)).catch(() => undefined);
}

let lastCheck = 0;
/** Read once at start, so run() stays synchronous. */
let installed: string | undefined;
function run(h: string) {
  if (!account) return;
  const c = startSync(store, {
    server: account.server,
    token: account.token,
    household: h,
    install: installed,
  });
  client = c;
  c.subscribe((s) => {
    if (client !== c) return;
    // Entering or leaving "synced" is when the phone was last known to be in step.
    if (s === 'synced' || status === 'synced') markSynced();
    status = s;
    emit();
    // Removed from the household, or a socket that keeps failing (the server refuses one for a
    // household the user left, household_changed): ask the server where this phone belongs now.
    if (s === 'removed' || (s === 'offline' && Date.now() - lastCheck > 30_000)) void checkMe();
  });
  status = c.status();
}

let checking: Promise<void> | undefined;
/** Asks the server which household this account is in, and follows it. Offline: keeps going as is. */
export function checkMe(): Promise<void> {
  if (!account) return Promise.resolve();
  lastCheck = Date.now();
  checking ??= call<MeResponse>('/me')
    .then((me) => follow(me.household))
    .catch(() => undefined)
    .finally(() => (checking = undefined));
  return checking;
}

let starting: Promise<void> | undefined;
/** At launch: picks up the saved session, syncs at once with the household it had, then checks. */
export function startSharing(): Promise<void> {
  starting ??= start();
  return starting;
}

let listening = false;
/** False until the saved session has been read: a locked iPhone's keychain can refuse it. */
let loaded = false;

async function start() {
  if (!listening) {
    listening = true;
    AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      // Started by a silent push while the keychain was locked: read the session now.
      if (!loaded) void startSharing();
      else void checkMe();
    });
    onPushToken((token) => registerDevice(token));
  }
  let raw: string | null;
  let at: string | null;
  try {
    installed = await installId();
    synced = await SecureStore.getItemAsync(SYNCED_KEY);
    at = await SecureStore.getItemAsync(SYNCED_AT_KEY);
    raw = await SecureStore.getItemAsync(KEY);
  } catch {
    // The keychain is locked (a silent push started the app before the phone's first unlock, or one saved by an
    // older build while it's locked). Nothing is dropped: the next start, on coming to the front or the next push,
    // tries again. Until then sharing waits and the log works on its own.
    starting = undefined;
    return;
  }
  loaded = true;
  // Saved by an older build, readable only while unlocked: save once more, readable after first unlock. Awaited, so a
  // newer save below can't be overwritten by these.
  const saved: [string, string | null][] = [
    [INSTALL_KEY, installed],
    [SYNCED_KEY, synced],
    [SYNCED_AT_KEY, at],
    [KEY, raw],
  ];
  for (const [key, value] of saved) if (value) await keep(key, value).catch(() => undefined);
  const ms = Number(at);
  syncedAt = Number.isFinite(ms) && ms > 0 ? ms : null;
  try {
    const session = raw ? (JSON.parse(raw) as Partial<Saved>) : null;
    if (session?.server && session.token && session.user) {
      // Signed in at the Worker's workers.dev address: the same Worker, so the session holds at its own name.
      const moved = session.server.replace(/\/$/, '') === OLD_SERVER_URL;
      account = {
        server: moved ? SERVER_URL : session.server,
        token: session.token,
        user: session.user,
        label: session.label ?? session.user,
      };
      household = session.household ?? null;
      if (moved) await save().catch(() => undefined);
      if (household) run(household);
    } else if (raw) {
      // A session from before sign-in (no user) can't be checked: drop it.
      await SecureStore.deleteItemAsync(KEY);
    }
  } catch {
    // A broken saved session leaves the app working on its own.
  }
  emit();
  void checkMe();
  void registerDevice();
}

/**
 * Syncs now, for a silent push: a socket left open while the app was suspended may be dead, so
 * this opens a fresh one and waits until it has synced (or gives up after `timeoutMs`).
 */
export async function resync(timeoutMs = 20_000): Promise<void> {
  await startSharing();
  if (!account || !household) return;
  // On screen and connected: the change already came over the socket.
  if (AppState.currentState === 'active' && status === 'synced') return;
  await stopClient();
  run(household);
  emit();
  const c = client;
  if (!c) return;
  await new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      off();
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    const off = c.subscribe((s) => {
      if (s === 'synced' || s === 'removed') done();
    });
    if (c.status() === 'synced') done();
  });
}

/**
 * After a write from a widget, the Lock Screen or Android's feed notification, with Sprig not on screen: sends it to
 * the household now, so the other phone gets it without this one opening Sprig. A socket left open while the app was
 * in the background may be dead, so this opens a fresh one (resync). Once it has synced, the server asks for what it
 * lacks, a round trip or two later, so this stays a moment longer. Within `budgetMs` in all, for the task it runs in.
 */
export async function sendChanges(budgetMs = 7_000): Promise<void> {
  if (AppState.currentState === 'active') return;
  const grace = 1_500;
  await resync(budgetMs - grace);
  if (status === 'synced') await new Promise((r) => setTimeout(r, grace));
}

async function signedIn(next: Account) {
  await stopClient();
  account = next;
  household = null;
  await save();
  emit();
  await checkMe();
  registered = undefined;
  void registerDevice();
}

/** Google, through Credential Manager. Rejects with code CANCELLED or NO_ACCOUNT, or a SharingError. */
export async function signInGoogle(server = SERVER_URL) {
  const google = await signInWithGoogle(GOOGLE_SERVER_CLIENT_ID);
  const res = await call<SignInResponse>(
    '/auth/google',
    { method: 'POST', body: JSON.stringify({ idToken: google.idToken }) },
    { server, token: '', user: '', label: '' },
  );
  await signedIn({ server, token: res.session, user: res.user, label: google.email });
}

/** Sign in with Apple, on iPhone. Rejects with code CANCELLED, or a SharingError. */
export async function signInApple(server = SERVER_URL) {
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED')
      throw Object.assign(new Error('Cancelled'), { code: 'CANCELLED' });
    throw e;
  }
  if (!credential.identityToken) throw new SharingError('sign_in_failed');
  const res = await call<SignInResponse>(
    '/auth/apple',
    { method: 'POST', body: JSON.stringify({ idToken: credential.identityToken }) },
    { server, token: '', user: '', label: '' },
  );
  // Apple sends the email itself only the first time; the token carries it (or a relay address) every time.
  const label = credential.email ?? emailIn(credential.identityToken) ?? res.user;
  await signedIn({ server, token: res.session, user: res.user, label });
}

function emailIn(jwt: string): string | undefined {
  try {
    const part = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '=');
    const email = JSON.parse(atob(payload)).email;
    return typeof email === 'string' ? email : undefined;
  } catch {
    return undefined;
  }
}

/** Debug builds: a session signed by a local Worker's secret (README › The Expo app). */
export async function signInWithSession(server: string, token: string) {
  const me = await call<MeResponse>('/me', {}, { server, token, user: '', label: '' });
  await signedIn({ server, token, user: me.user, label: me.user });
}

/** Stops syncing and forgets the account. The log stays on this phone. */
export async function signOut() {
  await stopClient();
  const was = account;
  account = null;
  household = null;
  registered = undefined;
  // Stop waking this phone for that household. Sent with the old session; failing is fine.
  if (was) {
    const body = JSON.stringify({ install: await installId() });
    call<void>('/device', { method: 'DELETE', body }, was).catch(() => undefined);
  }
  await save();
  await signOutOfGoogle();
  emit();
}

/**
 * Deletes the account on the server: out of the household (deleted with its shared log if no one else is in it), and
 * forgotten. An Apple account signs in with Apple once more, so the server can revoke Sign in with Apple. Rejects with
 * code CANCELLED, or a SharingError. The log stays on this phone.
 */
export async function deleteAccount() {
  let body: AccountDeletion = {};
  if (account?.user.startsWith('apple:') && Platform.OS === 'ios') {
    let credential: AppleAuthentication.AppleAuthenticationCredential;
    try {
      credential = await AppleAuthentication.signInAsync({ requestedScopes: [] });
    } catch (e) {
      if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED')
        throw Object.assign(new Error('Cancelled'), { code: 'CANCELLED' });
      throw e;
    }
    if (!credential.identityToken || !credential.authorizationCode) throw new SharingError('sign_in_failed');
    body = {
      apple: {
        idToken: credential.identityToken,
        authorizationCode: credential.authorizationCode,
      },
    };
  }
  await call<void>('/account', { method: 'DELETE', body: JSON.stringify(body) });
  // The server forgot this phone's push token with the account; signing out sends a harmless second removal.
  await signOut();
}

export async function createHousehold() {
  const { household: h } = await call<HouseholdResponse>('/household', { method: 'POST' });
  await follow(h);
}

/** A new code for a partner to join with. It replaces the previous one. */
export const createInvite = () => call<InviteResponse>('/household/invite', { method: 'POST' });

export async function joinHousehold(code: string) {
  const { household: h } = await call<HouseholdResponse>('/household/join', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
  await follow(h);
}

/** Rejects with last_member when no one else is in the household: deleting it is the way out. */
export async function leaveHousehold() {
  await call<void>('/household/leave', { method: 'POST' });
  await follow(null);
}

/** Deletes the household and its shared log for every member. Each phone keeps its own copy. */
export async function deleteHousehold() {
  await call<void>('/household', { method: 'DELETE' });
  await follow(null);
}

export const sharingState = (): SharingState => snapshot;

export function useSharing(): SharingState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot,
  );
}
