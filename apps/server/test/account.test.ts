import { type SignInResponse } from '@sprig/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { AUDIENCES, call, expectError, household, idToken, Parent } from './helpers.ts';

const INSTALL = '8b5a2c4e-1f3d-4a6b-9c7e-0d2f4a6b8c1e';

type AppleCall = { path: string; form: URLSearchParams };
let appleCalls: AppleCall[] = [];

beforeEach(() => {
  appleCalls = [];
  const real = globalThis.fetch;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.host !== 'appleid.apple.com') return real(input, init);
    appleCalls.push({ path: url.pathname, form: new URLSearchParams(await request.text()) });
    if (url.pathname === '/auth/token')
      return Response.json({ access_token: 'a', refresh_token: 'r-token', id_token: 'x' });
    return new Response(null, { status: 200 });
  });
});
afterEach(() => vi.restoreAllMocks());

const deleteAccount = (parent: Parent, body?: unknown) => parent.call('DELETE', '/account', body);

describe('deleting an account', () => {
  it('takes a member out of a shared household and leaves the partner in it', async () => {
    const { a, b, id } = await household();
    expect((await deleteAccount(b)).status).toBe(204);
    expect(await b.household()).toBeNull();
    expect(await a.household()).toBe(id);
  });

  it('deletes the household when its last member goes, and a retry is a no-op', async () => {
    const { a, b } = await household();
    const { code } = (await a.invite()).body;
    await deleteAccount(b);
    expect((await deleteAccount(a)).status).toBe(204);
    expect(await a.household()).toBeNull();
    expectError(await (await Parent.signIn()).join(code), 'invite_not_found', 404);
    expect((await deleteAccount(a)).status).toBe(204);
  });

  it("forgets the user's devices", async () => {
    const parent = await Parent.signIn();
    await parent.create();
    expect(
      (
        await parent.call('PUT', '/device', {
          install: INSTALL,
          platform: 'android',
          token: 'fcm-token-123',
          sandbox: false,
        })
      ).status,
    ).toBe(204);
    expect((await deleteAccount(parent)).status).toBe(204);
    // The install is free for another account: its row went with the user.
    const other = await Parent.signIn();
    expect(
      (
        await other.call('PUT', '/device', {
          install: INSTALL,
          platform: 'android',
          token: 'fcm-token-123',
          sandbox: false,
        })
      ).status,
    ).toBe(204);
  });

  it("revokes Apple's tokens with the app's bundle id", async () => {
    const sub = crypto.randomUUID();
    const signedIn = await call<SignInResponse>('POST', '/auth/apple', undefined, {
      idToken: await idToken('apple', { sub }),
    });
    const session = signedIn.body.session;
    const reply = await call('DELETE', '/account', session, {
      apple: { idToken: await idToken('apple', { sub }), authorizationCode: 'c-123' },
    });
    expect(reply.status).toBe(204);
    expect(appleCalls.map((c) => c.path)).toEqual(['/auth/token', '/auth/revoke']);
    expect(appleCalls[0].form.get('code')).toBe('c-123');
    expect(appleCalls[0].form.get('client_id')).toBe(AUDIENCES.apple);
    expect(appleCalls[1].form.get('token')).toBe('r-token');
    expect(appleCalls[1].form.get('token_type_hint')).toBe('refresh_token');
  });

  it('still deletes the account when Apple fails', async () => {
    vi.mocked(globalThis.fetch).mockImplementation(async () => new Response(null, { status: 400 }));
    const sub = crypto.randomUUID();
    const { session } = (
      await call<SignInResponse>('POST', '/auth/apple', undefined, {
        idToken: await idToken('apple', { sub }),
      })
    ).body;
    await call('POST', '/household', session);
    const reply = await call('DELETE', '/account', session, {
      apple: { idToken: await idToken('apple', { sub }), authorizationCode: 'c' },
    });
    expect(reply.status).toBe(204);
    expect((await call<{ household: string | null }>('GET', '/me', session)).body.household).toBeNull();
  });

  it('refuses an Apple credential for someone else, and a malformed body', async () => {
    const parent = await Parent.signIn('apple');
    expectError(
      await deleteAccount(parent, {
        apple: { idToken: await idToken('apple'), authorizationCode: 'c' },
      }),
      'sign_in_failed',
      401,
    );
    expectError(await deleteAccount(parent, { apple: { idToken: '' } }), 'bad_request', 400);
    expect(appleCalls).toEqual([]);
  });
});
