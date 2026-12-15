import type { Provider, UserId } from '@sprig/shared';
import { createLocalJWKSet, createRemoteJWKSet, jwtVerify, SignJWT, type JWTVerifyGetKey } from 'jose';

/** How each provider signs its ID tokens. Remote key sets cache the keys for the isolate's life. */
const PROVIDER_KEYS: Record<Provider, { issuers: string[]; keys: JWTVerifyGetKey }> = {
  google: {
    issuers: ['https://accounts.google.com', 'accounts.google.com'],
    keys: createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')),
  },
  apple: {
    issuers: ['https://appleid.apple.com'],
    keys: createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys')),
  },
};

const SESSION_ISSUER = 'sprig';
const SESSION_AUDIENCE = 'sprig-session';
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MIN_SECRET_LENGTH = 32;

export type AuthConfig = {
  sessionKey: Uint8Array;
  /** An empty list turns the provider off: jose skips the `aud` check without one, which would take any app's token. */
  clientIds: Record<Provider, string[]>;
  keys: Record<Provider, JWTVerifyGetKey>;
};

/** Env as the Worker gets it. The JWKS overrides exist only in the tests' Miniflare bindings. */
export type AuthEnv = {
  GOOGLE_CLIENT_IDS?: string;
  APPLE_CLIENT_IDS?: string;
  SESSION_SECRET?: string;
  TEST_GOOGLE_JWKS?: string;
  TEST_APPLE_JWKS?: string;
};

const list = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

const keysFor = (provider: Provider, testJwks: string | undefined) =>
  testJwks ? createLocalJWKSet(JSON.parse(testJwks)) : PROVIDER_KEYS[provider].keys;

/** Reads the Worker's secrets. Undefined when SESSION_SECRET is missing or short: the Worker then refuses everything. */
export function parseAuthConfig(env: AuthEnv): AuthConfig | undefined {
  const secret = env.SESSION_SECRET ?? '';
  if (secret.length < MIN_SECRET_LENGTH) return undefined;
  return {
    sessionKey: new TextEncoder().encode(secret),
    clientIds: { google: list(env.GOOGLE_CLIENT_IDS), apple: list(env.APPLE_CLIENT_IDS) },
    keys: {
      google: keysFor('google', env.TEST_GOOGLE_JWKS),
      apple: keysFor('apple', env.TEST_APPLE_JWKS),
    },
  };
}

/** Verifies an ID token's signature, `iss`, `aud` and `exp`, and returns the Sprig user it names. */
export async function verifyIdToken(
  provider: Provider,
  idToken: string,
  config: AuthConfig,
): Promise<{ user: UserId; audience: string } | { error: 'provider_disabled' | 'sign_in_failed' }> {
  const audience = config.clientIds[provider];
  if (audience.length === 0) return { error: 'provider_disabled' };
  try {
    const { payload } = await jwtVerify(idToken, config.keys[provider], {
      issuer: PROVIDER_KEYS[provider].issuers,
      audience,
      algorithms: ['RS256'],
      requiredClaims: ['sub', 'exp'],
    });
    const aud = [payload.aud ?? []].flat().find((a) => audience.includes(a))!;
    return { user: `${provider}:${payload.sub}` as UserId, audience: aud };
  } catch {
    return { error: 'sign_in_failed' };
  }
}

export async function issueSession(user: UserId, config: AuthConfig, now = Date.now()) {
  const expiresAt = now + SESSION_MS;
  const session = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(SESSION_ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .setSubject(user)
    .setIssuedAt(Math.floor(now / 1000))
    .setExpirationTime(Math.floor(expiresAt / 1000))
    .sign(config.sessionKey);
  return { session, expiresAt };
}

/** The session's user, or undefined for a bad, forged or expired session. */
export async function verifySession(session: string, config: AuthConfig): Promise<UserId | undefined> {
  try {
    const { payload } = await jwtVerify(session, config.sessionKey, {
      issuer: SESSION_ISSUER,
      audience: SESSION_AUDIENCE,
      algorithms: ['HS256'],
      requiredClaims: ['sub', 'exp'],
    });
    return payload.sub as UserId;
  } catch {
    return undefined;
  }
}
