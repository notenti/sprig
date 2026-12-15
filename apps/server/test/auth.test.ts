import type { Provider, SignInResponse } from '@sprig/shared';
import { createExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { generateKeyPair, SignJWT } from 'jose';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import worker from '../src/index.ts';
import { AUDIENCES, BASE, call, expectError, idToken, Parent } from './helpers.ts';

const DAY = 24 * 60 * 60 * 1000;

afterEach(() => vi.useRealTimers());

describe('sign-in', () => {
  it.each([
    ['google', AUDIENCES.google],
    ['google', AUDIENCES.googleIos],
    ['apple', AUDIENCES.apple],
  ] as const)('takes a %s token issued to %s and returns a 30-day session', async (provider, aud) => {
    const sub = crypto.randomUUID();
    const reply = await call<SignInResponse>('POST', `/auth/${provider}`, undefined, {
      idToken: await idToken(provider, { sub, aud }),
    });
    expect(reply.status).toBe(200);
    expect(reply.body.user).toBe(`${provider}:${sub}`);
    expect(reply.body.expiresAt).toBeGreaterThan(Date.now() + 29 * DAY);
    expect(reply.body.expiresAt).toBeLessThanOrEqual(Date.now() + 30 * DAY);
    expect(await call('GET', '/me', reply.body.session)).toEqual({
      status: 200,
      body: { user: reply.body.user, household: null },
    });
  });

  it('gives the same user the same id on every sign-in', async () => {
    const sub = crypto.randomUUID();
    const first = await call<SignInResponse>('POST', '/auth/apple', undefined, {
      idToken: await idToken('apple', { sub }),
    });
    const second = await call<SignInResponse>('POST', '/auth/apple', undefined, {
      idToken: await idToken('apple', { sub }),
    });
    expect(second.body.user).toBe(first.body.user);
  });

  it.each(['google', 'apple'] as const)(
    'refuses %s tokens that are forged, for another app, from another issuer or expired',
    async (provider: Provider) => {
      const otherKey = (await generateKeyPair('RS256')).privateKey;
      const bad = await Promise.all([
        idToken(provider, { key: otherKey }),
        idToken(provider, { aud: 'someone-elses-app' }),
        idToken(provider, { iss: 'https://evil.example.com' }),
        idToken(provider, { exp: Math.floor(Date.now() / 1000) - 60 }),
        // The other provider's genuine token.
        idToken(provider === 'google' ? 'apple' : 'google'),
      ]);
      for (const token of [...bad, 'not.a.jwt']) {
        expectError(await call('POST', `/auth/${provider}`, undefined, { idToken: token }), 'sign_in_failed', 401);
      }
    },
  );

  it('refuses a body without a token', async () => {
    for (const body of [undefined, {}, { idToken: '' }, { token: 'x' }]) {
      expectError(await call('POST', '/auth/google', undefined, body), 'bad_request', 400);
    }
    expectError(await call('GET', '/auth/google'), 'method_not_allowed', 405);
  });

  it('refuses a provider with no client ids configured', async () => {
    const noApple = { ...env, APPLE_CLIENT_IDS: '' };
    const request = new Request(`${BASE}/auth/apple`, {
      method: 'POST',
      body: JSON.stringify({ idToken: await idToken('apple') }),
    });
    const response = await worker.fetch(request, noApple, createExecutionContext());
    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 403,
      body: { error: 'provider_disabled' },
    });
  });

  it('refuses everything when the session secret is short', async () => {
    const weak = { ...env, SESSION_SECRET: 'too-short' };
    const request = new Request(`${BASE}/auth/google`, {
      method: 'POST',
      body: JSON.stringify({ idToken: await idToken('google') }),
    });
    const response = await worker.fetch(request, weak, createExecutionContext());
    expect(response.status).toBe(500);
    await response.body?.cancel();
  });
});

describe('sessions', () => {
  it('refuses a missing, malformed, forged or expired session', async () => {
    const parent = await Parent.signIn();
    const forged = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('sprig')
      .setAudience('sprig-session')
      .setSubject(parent.user)
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('not-the-secret-not-the-secret-not-the-secret'));
    // A provider's ID token is not a session.
    const providerToken = await idToken('google');
    for (const session of [undefined, 'garbage', forged, providerToken]) {
      expectError(await call('GET', '/me', session), 'unauthorized', 401);
      expectError(await call('POST', '/household', session), 'unauthorized', 401);
    }

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 31 * DAY);
    expectError(await parent.call('GET', '/me'), 'unauthorized', 401);
  });

  it('answers unknown paths and methods', async () => {
    const parent = await Parent.signIn();
    expectError(await parent.call('GET', '/households'), 'not_found', 404);
    expectError(await parent.call('PUT', '/household'), 'method_not_allowed', 405);
    expectError(await call('GET', '/nowhere'), 'not_found', 404);
  });
});
