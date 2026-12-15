import { type Entry, type EntryId, type HouseholdId } from '@sprig/shared';
import { runDurableObjectAlarm } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { expectError, household, Parent, type Phone } from './helpers.ts';

const diaper = (): Entry => ({
  id: crypto.randomUUID() as EntryId,
  kind: 'diaper',
  at: Date.now(),
  deleted: false,
  note: '',
  pee: true,
  poop: false,
});
const install = () => crypto.randomUUID();
/** A plausible token: 64 hex characters for APNs, longer and with a colon for FCM. */
const apnsToken = () => crypto.randomUUID().replaceAll('-', '').repeat(2);
const fcmToken = () => `fcm:${crypto.randomUUID()}`;

/** The pushes the Household sent, by token. APNs answers 410 for the tokens in `gone`. */
let sent: { host: string; token: string; body: unknown; headers: Headers }[] = [];
let gone = new Set<string>();

beforeEach(() => {
  sent = [];
  gone = new Set();
  const real = globalThis.fetch;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.host === 'oauth2.googleapis.com') return Response.json({ access_token: 'test-access', expires_in: 3600 });
    if (url.host.endsWith('push.apple.com')) {
      const token = url.pathname.split('/').pop()!;
      sent.push({
        host: url.host,
        token,
        body: await request.json(),
        headers: request.headers,
      });
      return gone.has(token)
        ? Response.json({ reason: 'Unregistered' }, { status: 410 })
        : new Response(null, { status: 200 });
    }
    if (url.host === 'fcm.googleapis.com') {
      const body = await request.json<{ message: { token: string } }>();
      sent.push({
        host: url.host,
        token: body.message.token,
        body,
        headers: request.headers,
      });
      return Response.json({ name: 'projects/sprig-test/messages/1' });
    }
    return real(input, init);
  });
});
afterEach(() => vi.restoreAllMocks());

/** Fires the household's push alarm now, instead of PUSH_DELAY_MS later. */
async function pushNow(id: HouseholdId) {
  expect(await runDurableObjectAlarm(exports.Household.getByName(id))).toBe(true);
}

async function changeFrom(phone: Phone) {
  await phone.online();
  phone.save(diaper());
  // The write reaches the Household, which sets its alarm.
  await new Promise((resolve) => setTimeout(resolve, 100));
  await phone.offline();
}

describe('registering a device', () => {
  it('refuses a malformed one', async () => {
    const parent = await Parent.signIn();
    expectError(
      await parent.call('PUT', '/device', {
        install: 'nope',
        platform: 'ios',
        token: apnsToken(),
      }),
      'bad_request',
      400,
    );
    expectError(
      await parent.call('PUT', '/device', {
        install: install(),
        platform: 'web',
        token: apnsToken(),
      }),
      'bad_request',
      400,
    );
    expectError(
      await parent.call('PUT', '/device', {
        install: install(),
        platform: 'ios',
        token: 'a b',
      }),
      'bad_request',
      400,
    );
    expectError(await parent.call('DELETE', '/device', {}), 'bad_request', 400);
  });

  it('needs a session', async () => {
    const reply = await exports.default.fetch('https://sync.test/device', {
      method: 'PUT',
      body: '{}',
    });
    expect(reply.status).toBe(401);
  });
});

describe('waking the other phones', () => {
  it('pushes to every other install in the household, not the one that made the change', async () => {
    const { a, b, id } = await household();
    const [aPhone, aIpad, bIphone, bAndroid] = [install(), install(), install(), install()];
    const tokens = {
      aIpad: apnsToken(),
      aPhone: apnsToken(),
      bIphone: apnsToken(),
      bAndroid: fcmToken(),
    };
    expect(
      (
        await a.call('PUT', '/device', {
          install: aPhone,
          platform: 'ios',
          token: tokens.aPhone,
          sandbox: true,
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await a.call('PUT', '/device', {
          install: aIpad,
          platform: 'ios',
          token: tokens.aIpad,
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await b.call('PUT', '/device', {
          install: bIphone,
          platform: 'ios',
          token: tokens.bIphone,
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await b.call('PUT', '/device', {
          install: bAndroid,
          platform: 'android',
          token: tokens.bAndroid,
        })
      ).status,
    ).toBe(204);

    await changeFrom(a.phone(aPhone));
    await pushNow(id);

    expect(sent.map((push) => push.token).sort()).toEqual([tokens.aIpad, tokens.bIphone, tokens.bAndroid].sort());
    const ios = sent.find((push) => push.token === tokens.bIphone)!;
    expect(ios.host).toBe('api.push.apple.com');
    expect(ios.body).toEqual({ aps: { 'content-available': 1 } });
    expect(ios.headers.get('apns-push-type')).toBe('background');
    expect(ios.headers.get('apns-priority')).toBe('5');
    expect(ios.headers.get('apns-topic')).toBe('app.sprig.test');
    const android = sent.find((push) => push.token === tokens.bAndroid)!;
    expect(android.body).toMatchObject({
      message: { data: { sprig: 'sync' }, android: { priority: 'HIGH' } },
    });
    expect(android.body).not.toHaveProperty('message.notification');

    // Nothing changed since: the alarm doesn't fire again.
    sent = [];
    expect(await runDurableObjectAlarm(exports.Household.getByName(id))).toBe(false);
    expect(sent).toEqual([]);
  });

  it("uses APNs's development server for a debug build's token", async () => {
    const { a, b, id } = await household();
    const token = apnsToken();
    await b.call('PUT', '/device', {
      install: install(),
      platform: 'ios',
      token,
      sandbox: true,
    });
    await changeFrom(a.phone(install()));
    await pushNow(id);
    expect(sent).toMatchObject([{ host: 'api.sandbox.push.apple.com', token }]);
  });

  it('forgets a token APNs says is gone', async () => {
    const { a, b, id } = await household();
    const token = apnsToken();
    await b.call('PUT', '/device', { install: install(), platform: 'ios', token });
    gone.add(token);
    await changeFrom(a.phone(install()));
    await pushNow(id);
    expect(sent.map((push) => push.token)).toEqual([token]);

    sent = [];
    await changeFrom(a.phone(install()));
    await pushNow(id);
    expect(sent).toEqual([]);
  });

  it('stops waking a parent who left, or an install that signed out', async () => {
    const { a, b, id } = await household();
    const c = await Parent.signIn();
    const { code } = (await a.invite()).body;
    await c.join(code);
    const bInstall = install();
    const cToken = apnsToken();
    await b.call('PUT', '/device', {
      install: bInstall,
      platform: 'android',
      token: fcmToken(),
    });
    await c.call('PUT', '/device', { install: install(), platform: 'ios', token: cToken });
    expect((await b.call('DELETE', '/device', { install: bInstall })).status).toBe(204);
    expect((await c.leave()).status).toBe(204);

    await changeFrom(a.phone(install()));
    await pushNow(id);
    expect(sent).toEqual([]);
  });

  it('moves a token to the install that registers it last', async () => {
    const { a, b, id } = await household();
    const token = fcmToken();
    await b.call('PUT', '/device', { install: install(), platform: 'android', token });
    await b.call('PUT', '/device', { install: install(), platform: 'android', token });
    await changeFrom(a.phone(install()));
    await pushNow(id);
    expect(sent.map((push) => push.token)).toEqual([token]);
  });
});
