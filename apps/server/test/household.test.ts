import { formatInviteCode, INVITE_ALPHABET } from '@sprig/shared';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { expectError, household, Parent } from './helpers.ts';

const HOUR = 60 * 60 * 1000;

afterEach(() => vi.useRealTimers());

/** Moves the clock the Worker and the Directory read. */
function advance(ms: number) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.now() + ms);
}

/** A well-formed code that is not `code`. */
const otherThan = (code: string) => (code === 'ABCDEF' ? 'ABCDEG' : 'ABCDEF');

describe('creating a household', () => {
  it('makes one, and returns the same one when asked again', async () => {
    const parent = await Parent.signIn();
    const first = await parent.create();
    expect(first.status).toBe(201);
    expect(first.body.household).toMatch(/^[0-9a-f-]{36}$/);
    expect(await parent.create()).toEqual({ status: 200, body: first.body });
    expect(await parent.household()).toBe(first.body.household);
  });
});

describe('invites', () => {
  it('gives a six-character code from the unambiguous alphabet that lasts 48 hours', async () => {
    const parent = await Parent.signIn();
    await parent.create();
    const { status, body } = await parent.invite();
    expect(status).toBe(200);
    expect(body.code).toHaveLength(6);
    expect([...body.code].every((char) => INVITE_ALPHABET.includes(char))).toBe(true);
    expect(body.expiresAt).toBeGreaterThan(Date.now() + 47 * HOUR);
    expect(body.expiresAt).toBeLessThanOrEqual(Date.now() + 48 * HOUR);
  });

  it('needs a household', async () => {
    expectError(await (await Parent.signIn()).invite(), 'no_household', 404);
  });

  it('joins with the code however it was typed', async () => {
    const [a, b] = await Promise.all([Parent.signIn(), Parent.signIn('apple')]);
    const { household: id } = (await a.create()).body;
    const { code } = (await a.invite()).body;
    expect(await b.join(` ${formatInviteCode(code).toLowerCase()} `)).toEqual({
      status: 200,
      body: { household: id },
    });
    expect(await b.household()).toBe(id);
  });

  it('works once', async () => {
    const [a, b, c] = await Promise.all([Parent.signIn(), Parent.signIn(), Parent.signIn()]);
    await a.create();
    const { code } = (await a.invite()).body;
    expect((await b.join(code)).status).toBe(200);
    expectError(await c.join(code), 'invite_not_found', 404);
    expect(await c.household()).toBeNull();
  });

  it('is replaced by a new code', async () => {
    const [a, b] = await Promise.all([Parent.signIn(), Parent.signIn()]);
    await a.create();
    const old = (await a.invite()).body.code;
    const current = (await a.invite()).body.code;
    expectError(await b.join(old), 'invite_not_found', 404);
    expect((await b.join(current)).status).toBe(200);
  });

  it('expires after 48 hours', async () => {
    const [a, b] = await Promise.all([Parent.signIn(), Parent.signIn()]);
    await a.create();
    const { code } = (await a.invite()).body;
    advance(48 * HOUR + 1);
    expectError(await b.join(code), 'invite_expired', 410);
    expect(await b.household()).toBeNull();
  });

  it('refuses a wrong code and a malformed one', async () => {
    const [a, b] = await Promise.all([Parent.signIn(), Parent.signIn()]);
    await a.create();
    const { code } = (await a.invite()).body;
    expectError(await b.join(otherThan(code)), 'invite_not_found', 404);
    for (const typed of ['ABC-23O', 'ABCDE', '']) expectError(await b.join(typed), 'bad_request', 400);
    expectError(await b.call('POST', '/household/join', { invite: code }), 'bad_request', 400);
  });

  it('stops a user after five wrong codes in an hour, even with the right one', async () => {
    const [a, guesser] = await Promise.all([Parent.signIn(), Parent.signIn()]);
    await a.create();
    const { code } = (await a.invite()).body;
    const wrong = otherThan(code);
    for (let attempt = 0; attempt < 5; attempt++) expectError(await guesser.join(wrong), 'invite_not_found', 404);
    expectError(await guesser.join(code), 'too_many_attempts', 429);
    expect(await guesser.household()).toBeNull();

    // Other people are not held back by one guesser.
    const partner = await Parent.signIn();
    expect((await partner.join(code)).status).toBe(200);

    advance(HOUR + 1);
    const fresh = (await a.invite()).body.code;
    expect((await guesser.join(fresh)).status).toBe(200);
  });

  it('counts expired codes as wrong ones', async () => {
    const [a, b] = await Promise.all([Parent.signIn(), Parent.signIn()]);
    await a.create();
    const { code } = (await a.invite()).body;
    advance(49 * HOUR);
    for (let attempt = 0; attempt < 5; attempt++) expectError(await b.join(code), 'invite_expired', 410);
    const fresh = (await a.invite()).body.code;
    expectError(await b.join(fresh), 'too_many_attempts', 429);
  });

  it("doesn't move a member of another household, and is a no-op for a member of this one", async () => {
    const { a, b, id } = await household();
    const outsider = await Parent.signIn();
    const theirs = (await outsider.create()).body.household;
    const { code } = (await a.invite()).body;
    expectError(await outsider.join(code), 'already_in_household', 409);
    expect(await outsider.household()).toBe(theirs);
    expect(await b.join(code)).toEqual({ status: 200, body: { household: id } });
  });
});

describe('leaving', () => {
  it('takes a member out and leaves the others in', async () => {
    const { a, b, id } = await household();
    expect((await b.leave()).status).toBe(204);
    expect(await b.household()).toBeNull();
    expect(await a.household()).toBe(id);
  });

  it('refuses the last member, who deletes the household instead', async () => {
    const { a, b, id } = await household();
    await b.leave();
    expectError(await a.leave(), 'last_member', 409);
    expect(await a.household()).toBe(id);
  });

  it('is done already for someone in no household', async () => {
    expect((await (await Parent.signIn()).leave()).status).toBe(204);
  });
});

describe('deleting a household', () => {
  it('takes every member out and kills its invite, and a retry is a no-op', async () => {
    const { a, b } = await household();
    const { code } = (await a.invite()).body;
    expect((await b.deleteHousehold()).status).toBe(204);
    expect(await a.household()).toBeNull();
    expect(await b.household()).toBeNull();
    expect((await b.deleteHousehold()).status).toBe(204);

    const stranger = await Parent.signIn();
    expectError(await stranger.join(code), 'invite_not_found', 404);
  });

  it('lets its members start a new, empty one', async () => {
    const { a, id } = await household();
    await a.deleteHousehold();
    const fresh = (await a.create()).body.household;
    expect(fresh).not.toBe(id);
  });
});
