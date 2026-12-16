// Drives the Worker the way the phones will: HTTP for sign-in and the household, and a TinyBase MergeableStore synced
// over a real WebSocket. Tests in one file share the Directory, so every parent signs in with a fresh subject.
import {
  ENTRIES,
  entryToRow,
  syncPath,
  type Entry,
  type ErrorCode,
  type HouseholdId,
  type InviteResponse,
  type MeResponse,
  type Provider,
  type SignInResponse,
  type UserId,
} from '@sprig/shared';
import { env, exports } from 'cloudflare:workers';
import { importJWK, SignJWT, type CryptoKey } from 'jose';
import { createMergeableStore, type MergeableStore } from 'tinybase';
import { createWsSynchronizer, type WsSynchronizer } from 'tinybase/synchronizers/synchronizer-ws-client';
import { expect, vi } from 'vite-plus/test';

export const BASE = 'https://sync.test';

const testEnv = env as unknown as Record<'TEST_GOOGLE_PRIVATE_JWK' | 'TEST_APPLE_PRIVATE_JWK', string>;
const privateJwks = {
  google: JSON.parse(testEnv.TEST_GOOGLE_PRIVATE_JWK),
  apple: JSON.parse(testEnv.TEST_APPLE_PRIVATE_JWK),
};
const providerKeys = {
  google: await importJWK(privateJwks.google, 'RS256'),
  apple: await importJWK(privateJwks.apple, 'RS256'),
};
/** What vitest.config.ts configures: Android's token names the web client id, iOS's the iOS client id. */
export const AUDIENCES = {
  google: 'test-web.apps.googleusercontent.com',
  googleIos: 'test-ios.apps.googleusercontent.com',
  apple: 'app.sprig.test',
};
const ISSUERS = { google: 'https://accounts.google.com', apple: 'https://appleid.apple.com' };

export type Claims = {
  sub?: string;
  aud?: string;
  iss?: string;
  exp?: string | number;
  key?: CryptoKey;
};

/** An ID token as the provider would sign it. Each claim can be overridden to make a bad one. */
export function idToken(provider: Provider, claims: Claims = {}): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'RS256', kid: privateJwks[provider].kid })
    .setIssuer(claims.iss ?? ISSUERS[provider])
    .setAudience(claims.aud ?? AUDIENCES[provider])
    .setSubject(claims.sub ?? crypto.randomUUID())
    .setIssuedAt()
    .setExpirationTime(claims.exp ?? '1h')
    .sign(claims.key ?? providerKeys[provider]);
}

export type Reply<T = unknown> = { status: number; body: T };

export async function call<T = unknown>(
  method: string,
  path: string,
  session?: string,
  body?: unknown,
): Promise<Reply<T>> {
  const response = await exports.default.fetch(BASE + path, {
    method,
    headers: session ? { Authorization: `Bearer ${session}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : undefined };
}

/** Asserts a failed reply: its status and the error code a phone branches on. */
export function expectError(reply: Reply, error: ErrorCode, status: number) {
  expect(reply).toEqual({ status, body: { error } });
}

/** Waits for a synced value to arrive. */
export const until = (assertion: () => void) => vi.waitFor(assertion, { timeout: 2_000, interval: 5 });

/** A signed-in person and the HTTP calls the app makes for them. */
export class Parent {
  private constructor(
    readonly user: UserId,
    readonly session: string,
  ) {}

  static async signIn(provider: Provider = 'google'): Promise<Parent> {
    const reply = await call<SignInResponse>('POST', `/auth/${provider}`, undefined, {
      idToken: await idToken(provider),
    });
    expect(reply.status).toBe(200);
    return new Parent(reply.body.user, reply.body.session);
  }

  call<T = unknown>(method: string, path: string, body?: unknown) {
    return call<T>(method, path, this.session, body);
  }

  async household(): Promise<HouseholdId | null> {
    const reply = await this.call<MeResponse>('GET', '/me');
    expect(reply.status).toBe(200);
    return reply.body.household;
  }

  create = () => this.call<{ household: HouseholdId }>('POST', '/household');
  invite = () => this.call<InviteResponse>('POST', '/household/invite');
  join = (code: string) => this.call<{ household: HouseholdId }>('POST', '/household/join', { code });
  leave = () => this.call('POST', '/household/leave');
  deleteHousehold = () => this.call('DELETE', '/household');

  /** A phone signed in as this parent, with its own local store. */
  phone(install?: string): Phone {
    return new Phone(this, undefined, install);
  }
}

/** Two parents in one household: A creates it and invites B. */
export async function household(): Promise<{ a: Parent; b: Parent; id: HouseholdId }> {
  const [a, b] = await Promise.all([Parent.signIn('google'), Parent.signIn('apple')]);
  expect((await a.create()).status).toBe(201);
  const { code } = (await a.invite()).body;
  expect((await b.join(code)).status).toBe(200);
  const id = (await a.household())!;
  expect(await b.household()).toBe(id);
  return { a, b, id };
}

/** Opens the sync socket the way a phone does, forwarded by the Worker. */
export function openSyncSocket(
  session: string | undefined,
  household: string | null,
  headers: Record<string, string> = {},
  install?: string,
): Promise<Response> {
  return exports.default.fetch(BASE + (household ? syncPath(household as HouseholdId, install) : '/household/sync'), {
    headers: {
      Upgrade: 'websocket',
      'Sec-WebSocket-Key': btoa(crypto.randomUUID()),
      ...(session ? { Authorization: `Bearer ${session}` } : {}),
      ...headers,
    },
  });
}

/**
 * A phone's local log: a MergeableStore that syncs with the household while online. Like the app, it belongs to the
 * household GET /me named when it first went online.
 */
export class Phone {
  readonly store: MergeableStore = createMergeableStore();
  private synchronizer?: WsSynchronizer<WebSocket>;
  /** Resolves with the close code when the server closes the socket. */
  closed?: Promise<number>;

  constructor(
    private readonly parent: Parent,
    public household?: HouseholdId,
    /** The app install the sync URL names, as the app sends it. */
    public install?: string,
  ) {}

  async online(headers?: Record<string, string>): Promise<void> {
    this.household ??= (await this.parent.household()) ?? undefined;
    const response = await openSyncSocket(this.parent.session, this.household ?? null, headers, this.install);
    expect(response.status).toBe(101);
    await this.sync(response.webSocket!);
  }

  /** Syncs over a socket that is already open. */
  async sync(socket: WebSocket): Promise<void> {
    socket.accept();
    this.closed = new Promise((resolve) => socket.addEventListener('close', (event) => resolve(event.code)));
    this.synchronizer = await createWsSynchronizer(this.store, socket, 1);
    await this.synchronizer.startSync();
  }

  async offline(): Promise<void> {
    await this.synchronizer?.destroy();
    this.synchronizer = undefined;
  }

  /** Saves an entry the way the app will: every cell of its kind, without removing any. */
  save(entry: Entry): void {
    this.store.setPartialRow(ENTRIES, entry.id, entryToRow(entry));
  }

  row(id: string) {
    return this.store.getRow(ENTRIES, id);
  }
}
