import {
  BABIES,
  babyToRow,
  CAREGIVER_LINK_MS,
  ENTRIES,
  entriesTableOf,
  entryToRow,
  MAX_CAREGIVER_LINKS,
  parseEntry,
  type CaregiverCreated,
  type CaregiverLink,
  type CaregiversResponse,
  type CaregiverView,
  type Entry,
  type EntryId,
} from '@sprig/shared';
import { runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { hashToken } from '../src/directory.ts';
import { call, expectError, household, Parent, until } from './helpers.ts';

const HOUR = 3600_000;
const newId = () => crypto.randomUUID() as EntryId;

afterEach(() => vi.useRealTimers());

function advance(ms: number) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.now() + ms);
}

const create = (parent: Parent, name = 'Grandma', baby: string | null = null) =>
  parent.call<CaregiverCreated>('POST', '/caregivers', { name, baby });
const view = (token: string) => call<CaregiverView>('GET', `/c/${token}/data`);
const log = (token: string, body: Record<string, unknown>) =>
  call<{ id: string }>('POST', `/c/${token}/log`, undefined, body);
const diaper = (extra: Record<string, unknown> = {}) => ({
  kind: 'diaper',
  id: newId(),
  pee: true,
  poop: false,
  ...extra,
});

describe('making links', () => {
  it('gives an unguessable token once, stores only its hash, and lasts 30 days', async () => {
    const { a, id } = await household();
    const { status, body } = await create(a, '  Grandma   Jo ');
    expect(status).toBe(201);
    expect(body).toMatchObject({ name: 'Grandma Jo', baby: null, createdBy: a.user });
    expect(body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(body.expiresAt - body.createdAt).toBe(CAREGIVER_LINK_MS);

    const listed = await a.call<CaregiversResponse>('GET', '/caregivers');
    expect(listed.body.links).toEqual([
      {
        id: body.id,
        name: 'Grandma Jo',
        baby: null,
        createdBy: a.user,
        createdAt: body.createdAt,
        expiresAt: body.expiresAt,
      },
    ]);
    expect(JSON.stringify(listed.body)).not.toContain(body.token);

    const stored = await runInDurableObject(exports.Directory.getByName('directory'), (_, state) =>
      state.storage.sql.exec('SELECT * FROM caregiver_links WHERE household_id = ?', id).toArray(),
    );
    expect(JSON.stringify(stored)).not.toContain(body.token);
    expect(stored[0].token_hash).toBe(await hashToken(body.token));
  });

  it('needs a household, a name and a baby id', async () => {
    const loner = await Parent.signIn();
    expectError(await create(loner), 'no_household', 404);
    const { a } = await household();
    expectError(await create(a, '   '), 'bad_request', 400);
    expectError(await create(a, 'x'.repeat(41)), 'bad_request', 400);
    expectError(await create(a, 'Sam', 'not-a-baby'), 'bad_request', 400);
    expectError(await call('POST', '/caregivers', undefined, { name: 'Sam', baby: null }), 'unauthorized', 401);
  });

  it('holds at most MAX_CAREGIVER_LINKS a household', async () => {
    const { a } = await household();
    for (let i = 0; i < MAX_CAREGIVER_LINKS; i++) expect((await create(a, `Sitter ${i}`)).status).toBe(201);
    expectError(await create(a), 'too_many_links', 409);
  });

  it("is the household's: the other member sees, renews and revokes it, a stranger can't", async () => {
    const { a, b } = await household();
    const { body: link } = await create(a);
    const other = await household();
    expectError(await other.a.call('POST', '/caregivers/revoke', { id: link.id }), 'link_not_found', 404);
    expect((await other.a.call<CaregiversResponse>('GET', '/caregivers')).body.links).toEqual([]);
    expectError(await other.a.call('POST', '/caregivers/renew', { id: link.id }), 'link_not_found', 404);

    expect((await b.call<CaregiversResponse>('GET', '/caregivers')).body.links.map((l) => l.id)).toEqual([link.id]);
    expect((await b.call('POST', '/caregivers/revoke', { id: link.id })).status).toBe(204);
    expect((await a.call<CaregiversResponse>('GET', '/caregivers')).body.links).toEqual([]);
  });
});

describe('the page', () => {
  it('is the same for every link, never cached, indexed or sent on as a referrer', async () => {
    const { a } = await household();
    const { body: link } = await create(a, 'Grandma');
    for (const token of [link.token, 'not-a-token']) {
      const response = await exports.default.fetch(`https://sync.test/c/${token}`);
      expect(response.status).toBe(200);
      expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
      expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
      const html = await response.text();
      expect(html).toContain('Log a bottle');
      expect(html).toContain('id="log-sleep"');
      expect(html).not.toContain('Grandma');
    }
    expectError(await call('POST', `/c/${link.token}`), 'method_not_allowed', 405);
  });
});

describe('a link', () => {
  it("reads the baby's last 48 hours, its reminders and medicines, and nothing older", async () => {
    const { a } = await household();
    const phone = a.phone();
    await phone.online();
    const now = Date.now();
    const recent: Entry = {
      id: newId(),
      kind: 'diaper',
      at: now - HOUR,
      deleted: false,
      note: '',
      pee: true,
      poop: true,
    };
    const old: Entry = {
      id: newId(),
      kind: 'diaper',
      at: now - 49 * HOUR,
      deleted: false,
      note: '',
      pee: true,
      poop: false,
    };
    const gone: Entry = {
      id: newId(),
      kind: 'diaper',
      at: now - HOUR,
      deleted: true,
      note: '',
      pee: true,
      poop: false,
    };
    for (const entry of [recent, old, gone]) phone.save(entry);
    phone.store.setValue('babyName', 'Juniper');
    const { body: link } = await create(a, 'Sam');
    await until(async () => expect((await view(link.token)).body.entries).toHaveLength(1));

    const { status, body } = await view(link.token);
    expect(status).toBe(200);
    expect(body).toMatchObject({
      caregiver: 'Sam',
      baby: { name: 'Juniper' },
      entries: [recent],
      reminders: [],
      medicines: [],
      expiresAt: link.expiresAt,
    });
    await phone.offline();
  });

  it('is scoped to one baby', async () => {
    const { a } = await household();
    const phone = a.phone();
    await phone.online();
    const baby = { id: newId(), name: 'Wren', createdAt: Date.now(), deleted: false };
    phone.store.setPartialRow(BABIES, baby.id, babyToRow(baby));
    const first: Entry = {
      id: newId(),
      kind: 'diaper',
      at: Date.now(),
      deleted: false,
      note: '',
      pee: true,
      poop: false,
    };
    const second: Entry = { ...first, id: newId() };
    phone.save(first);
    phone.store.setPartialRow(entriesTableOf(baby.id), second.id, entryToRow(second));
    const { body: link } = await create(a, 'Sam', baby.id);
    await until(async () => expect((await view(link.token)).body.entries?.map((e) => e.id)).toEqual([second.id]));
    expect((await view(link.token)).body.baby.name).toBe('Wren');

    const logged = diaper();
    expect((await log(link.token, logged)).status).toBe(201);
    await until(() => expect(phone.store.getCell(entriesTableOf(baby.id), logged.id, 'loggedByName')).toBe('Sam'));
    expect(phone.store.hasRow(ENTRIES, logged.id)).toBe(false);

    // A removed baby's link opens nothing.
    phone.store.setCell(BABIES, baby.id, 'deleted', true);
    await until(async () => expectError(await view(link.token), 'link_not_found', 404));
    await phone.offline();
  });

  it("logs a diaper and a bottle that reach the parents' phones, marked with the caregiver's name", async () => {
    const { a, b } = await household();
    const [pa, pb] = [a.phone(), b.phone()];
    await Promise.all([pa.online(), pb.online()]);
    const { body: link } = await create(a, 'Grandma');

    const wet = diaper({ poop: true });
    expect(await log(link.token, wet)).toEqual({ status: 201, body: { id: wet.id } });
    const bottle = { kind: 'bottle', id: newId(), amountML: 90, contents: 'formula', zone: 'Europe/London' };
    expect((await log(link.token, bottle)).status).toBe(201);

    for (const phone of [pa, pb]) {
      await until(() => {
        expect(parseEntry(wet.id, phone.row(wet.id))).toMatchObject({
          ok: true,
          entry: { kind: 'diaper', pee: true, poop: true, loggedByName: 'Grandma' },
        });
        expect(parseEntry(bottle.id, phone.row(bottle.id))).toMatchObject({
          ok: true,
          entry: {
            kind: 'bottle',
            amountML: 90,
            contents: 'formula',
            loggedByName: 'Grandma',
            zone: 'Europe/London',
          },
        });
      });
    }
    expect(pa.row(wet.id).loggedBy).toBeUndefined();
    // The caregiver's browser didn't say its zone: none is kept.
    expect(pa.row(wet.id).zone).toBeUndefined();

    // A retried tap logs once.
    expect(await log(link.token, wet)).toEqual({ status: 200, body: { id: wet.id } });
    await Promise.all([pa.offline(), pb.offline()]);
  });

  it('writes only feeds (bottles), diapers and sleeps, valid, now or in the last 48 hours', async () => {
    const { a } = await household();
    const { body: link } = await create(a);
    const refused = [
      { kind: 'feed', id: newId(), segments: [] },
      { kind: 'medicine', id: newId(), name: 'Tylenol', dose: '1 mL' },
      { kind: 'sleep', id: newId(), durationSeconds: 600 },
      { kind: 'tummyTime', id: newId() },
      diaper({ id: 'NOT-AN-ID' }),
      diaper({ pee: 'yes' }),
      diaper({ note: 'hi' }),
      diaper({ loggedByName: 'Mom' }),
      diaper({ zone: 'Not a zone; DROP' }),
      diaper({ zone: 5 }),
      diaper({ deleted: true }),
      diaper({ at: Date.now() - 49 * HOUR }),
      diaper({ at: Date.now() + HOUR }),
      { kind: 'bottle', id: newId(), amountML: -5 },
      { kind: 'bottle', id: newId(), contents: 'juice' },
    ];
    for (const body of refused) expectError(await log(link.token, body), 'bad_request', 400);
    expect((await log(link.token, diaper({ at: Date.now() - 47 * HOUR }))).status).toBe(201);
  });

  it('starts a sleep, refuses a second while it runs, and ends it with a wake', async () => {
    const { a } = await household();
    const phone = a.phone();
    await phone.online();
    const { body: link } = await create(a);
    const nap = newId();
    const fell = Date.now() - 20 * 60_000;
    expect((await log(link.token, { kind: 'sleep', id: nap, at: fell })).status).toBe(201);
    await until(() =>
      expect(phone.row(nap)).toMatchObject({ kind: 'sleep', at: fell, durationSeconds: null, loggedByName: 'Grandma' }),
    );
    expectError(await log(link.token, { kind: 'sleep', id: newId() }), 'conflict', 409);
    expectError(await call('POST', `/c/${link.token}/wake`, undefined, { id: nap, extra: 1 }), 'bad_request', 400);
    expectError(await call('POST', `/c/${link.token}/wake`, undefined, { id: newId() }), 'conflict', 409);
    const woke = fell + 15 * 60_000;
    expect((await call('POST', `/c/${link.token}/wake`, undefined, { id: nap, at: woke })).status).toBe(204);
    await until(() => expect(phone.row(nap)).toMatchObject({ durationSeconds: 15 * 60 }));
    // A second wake changes nothing.
    expect((await call('POST', `/c/${link.token}/wake`, undefined, { id: nap })).status).toBe(204);
    expect(phone.row(nap)).toMatchObject({ durationSeconds: 15 * 60 });
    await phone.offline();
  });

  it('wakes a sleep a parent started', async () => {
    const { a } = await household();
    const phone = a.phone();
    await phone.online();
    const sleep: Entry = { id: newId(), kind: 'sleep', at: Date.now() - 30 * 60_000, deleted: false, note: '' };
    phone.save(sleep);
    const { body: link } = await create(a);
    await until(async () => expect((await view(link.token)).body.entries).toHaveLength(1));
    expectError(await log(link.token, { kind: 'sleep', id: newId() }), 'conflict', 409);
    expect((await call('POST', `/c/${link.token}/wake`, undefined, { id: sleep.id })).status).toBe(204);
    await until(() => expect(phone.row(sleep.id)?.durationSeconds).toBeGreaterThanOrEqual(30 * 60));
    // Ending it doesn't sign it with the caregiver's name: a parent started it.
    expect(phone.row(sleep.id)?.loggedByName ?? null).toBeNull();
    await phone.offline();
  });

  it("can't overwrite an entry it didn't log", async () => {
    const { a } = await household();
    const phone = a.phone();
    await phone.online();
    const mine: Entry = {
      id: newId(),
      kind: 'diaper',
      at: Date.now(),
      deleted: false,
      note: "parent's",
      pee: true,
      poop: false,
    };
    phone.save(mine);
    const { body: link } = await create(a);
    await until(async () => expect((await view(link.token)).body.entries).toHaveLength(1));
    expectError(await log(link.token, diaper({ id: mine.id, poop: true })), 'conflict', 409);
    expectError(await call('POST', `/c/${link.token}/undo`, undefined, { id: mine.id }), 'conflict', 409);
    await until(() => expect(phone.row(mine.id)).toMatchObject({ poop: false, deleted: false }));
    await phone.offline();
  });

  it('undoes its own entry, softly', async () => {
    const { a } = await household();
    const phone = a.phone();
    await phone.online();
    const { body: link } = await create(a);
    const wet = diaper();
    await log(link.token, wet);
    expect((await call('POST', `/c/${link.token}/undo`, undefined, { id: wet.id })).status).toBe(204);
    await until(() => expect(phone.row(wet.id)).toMatchObject({ deleted: true, loggedByName: 'Grandma' }));
    expect((await view(link.token)).body.entries).toEqual([]);
    // Another link of the household can't undo it.
    const { body: other } = await create(a, 'Sitter');
    const again = diaper();
    await log(link.token, again);
    expectError(await call('POST', `/c/${other.token}/undo`, undefined, { id: again.id }), 'conflict', 409);
    await phone.offline();
  });

  it('gets nothing once revoked', async () => {
    const { a } = await household();
    const { body: link } = await create(a);
    expect((await view(link.token)).status).toBe(200);
    await a.call('POST', '/caregivers/revoke', { id: link.id });
    expectError(await view(link.token), 'link_not_found', 404);
    expectError(await log(link.token, diaper()), 'link_not_found', 404);
  });

  it("gets nothing once expired, until it's renewed", async () => {
    const { a } = await household();
    const { body: link } = await create(a);
    advance(CAREGIVER_LINK_MS + 1);
    expectError(await view(link.token), 'link_not_found', 404);
    expectError(await log(link.token, diaper()), 'link_not_found', 404);
    // The parent's session would have run out by now: sign in afresh, a month later.
    vi.useRealTimers();
    await runInDurableObject(exports.Directory.getByName('directory'), (_, state) =>
      state.storage.sql.exec('UPDATE caregiver_links SET expires_at = ? WHERE id = ?', Date.now() - 1, link.id),
    );
    expectError(await view(link.token), 'link_not_found', 404);
    const before = Date.now();
    const renewed = await a.call<CaregiverLink>('POST', '/caregivers/renew', { id: link.id });
    expect(renewed.status).toBe(200);
    expect(renewed.body.expiresAt).toBeGreaterThanOrEqual(before + CAREGIVER_LINK_MS);
    expect(renewed.body.expiresAt).toBeLessThanOrEqual(Date.now() + CAREGIVER_LINK_MS);
    expect((await view(link.token)).status).toBe(200);
  });

  it('gets nothing once the household is deleted', async () => {
    const { a } = await household();
    const { body: link } = await create(a);
    await a.deleteHousehold();
    expectError(await view(link.token), 'link_not_found', 404);
  });

  it('turns away a wrong token', async () => {
    const { a } = await household();
    const { body: link } = await create(a);
    const wrong = (link.token[0] === 'A' ? 'B' : 'A') + link.token.slice(1);
    expectError(await view(wrong), 'link_not_found', 404);
    expectError(await view('short'), 'link_not_found', 404);
    expectError(await log(wrong, diaper()), 'link_not_found', 404);
  });
});
