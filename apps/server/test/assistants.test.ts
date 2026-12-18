import {
  DAY_NOTES,
  dayNoteId,
  entryToRow,
  ENTRIES,
  MEDICINES,
  medicineToRow,
  REMINDERS,
  parseEntry,
  type AssistantRequest,
  type AssistantsResponse,
  type Entry,
  type EntryId,
} from '@sprig/shared';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { exports } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { BASE, expectError, household, Parent, until } from './helpers.ts';

const REDIRECT = 'https://assistant.test/callback';
const MINUTE = 60_000;
const newId = () => crypto.randomUUID() as EntryId;

afterEach(() => vi.useRealTimers());

const fetchWorker = (input: string | URL | Request, init?: RequestInit) => exports.default.fetch(input, init);

const base64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** An assistant registering itself (Dynamic Client Registration) as a public client with PKCE. */
async function register(name = 'Test Assistant') {
  const response = await fetchWorker(`${BASE}/oauth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_name: name, redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none' }),
  });
  expect(response.status).toBe(201);
  return (await response.json<{ client_id: string }>()).client_id;
}

/** The authorize page as the assistant's browser opens it: its code, form fields and consent cookie. */
async function openAuthorize(clientId: string, scope = 'sprig:read sprig:log') {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: REDIRECT,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state: 'state-123',
    scope,
    resource: `${BASE}/mcp`,
  });
  const response = await fetchWorker(`${BASE}/authorize?${query.toString()}`);
  const page = await response.text();
  expect(response.status, page).toBe(200);
  const field = (name: string) => page.match(new RegExp(`name="${name}" value="([^"]+)"`))![1];
  return {
    page,
    code: page.match(/class="code"[^>]*>([A-Z0-9]{3}-[A-Z0-9]{3})</)![1],
    handle: field('handle'),
    secret: field('secret'),
    cookie: response.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; '),
    verifier,
    headers: response.headers,
  };
}

type Opened = Awaited<ReturnType<typeof openAuthorize>>;

async function status(secret: string) {
  const response = await fetchWorker(`${BASE}/authorize/status`, { method: 'POST', body: JSON.stringify({ secret }) });
  return (await response.json<{ status: string }>()).status;
}

/** The page's form, posted once the phone allowed it. */
const finish = (opened: Opened, decision = 'approve') =>
  fetchWorker(`${BASE}/authorize`, {
    method: 'POST',
    redirect: 'manual',
    headers: { Cookie: opened.cookie, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ handle: opened.handle, secret: opened.secret, decision }),
  });

async function token(clientId: string, opened: Opened, location: string) {
  const code = new URL(location).searchParams.get('code')!;
  const response = await fetchWorker(`${BASE}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT,
      client_id: clientId,
      code_verifier: opened.verifier,
      resource: `${BASE}/mcp`,
    }),
  });
  expect(response.status).toBe(200);
  return (await response.json<{ access_token: string }>()).access_token;
}

/** A parent connects an assistant end to end: register, authorize page, the code typed on the phone, the token. */
async function connect(parent: Parent, scopes = ['sprig:read', 'sprig:log']) {
  const clientId = await register();
  const opened = await openAuthorize(clientId);
  expect((await parent.call('POST', '/assistants/approve', { code: opened.code, scopes })).status).toBe(204);
  const done = await finish(opened);
  expect(done.status).toBe(302);
  return token(clientId, opened, done.headers.get('Location')!);
}

/** An MCP client (the SDK's own), talking to the Worker with the assistant's token. */
async function mcp(accessToken: string) {
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
      fetch: fetchWorker,
      requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
    }),
  );
  return client;
}

async function tool(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as { type: string; text: string }[])[0].text;
  return { error: result.isError === true, text, value: result.isError ? undefined : JSON.parse(text) };
}

describe('connecting an assistant', () => {
  it('publishes OAuth metadata and challenges an unauthenticated MCP request', async () => {
    const resource = await fetchWorker(`${BASE}/.well-known/oauth-protected-resource/mcp`);
    expect(await resource.json()).toMatchObject({
      resource: `${BASE}/mcp`,
      authorization_servers: [BASE],
      scopes_supported: ['sprig:read', 'sprig:log'],
    });
    const metadata = await fetchWorker(`${BASE}/.well-known/oauth-authorization-server`);
    const server = await metadata.json<Record<string, unknown>>();
    expect(server).toMatchObject({ issuer: BASE, authorization_endpoint: `${BASE}/authorize` });
    expect(server.client_id_metadata_document_supported).toBe(true);
    const challenge = await fetchWorker(`${BASE}/mcp`, { method: 'POST', body: '{}' });
    expect(challenge.status).toBe(401);
    expect(challenge.headers.get('WWW-Authenticate')).toContain('resource_metadata=');
  });

  it('shows a code the parent checks and allows on the phone, then signs the assistant in as them', async () => {
    const { a } = await household();
    const clientId = await register('Claude');
    const opened = await openAuthorize(clientId);
    expect(opened.page).toContain('Connect Claude to Sprig');
    expect(opened.headers.get('X-Frame-Options')).toBe('DENY');
    expect(await status(opened.secret)).toBe('waiting');

    // Too early: nothing was allowed.
    expect((await finish(opened)).status).toBe(400);

    const check = await a.call<AssistantRequest>('POST', '/assistants/check', { code: opened.code.toLowerCase() });
    expect(check.body).toMatchObject({
      name: 'Claude',
      domain: null,
      redirectHost: 'assistant.test',
      local: false,
      scopes: ['sprig:read', 'sprig:log'],
    });
    expect((await a.call('POST', '/assistants/approve', { code: opened.code, scopes: ['sprig:read'] })).status).toBe(
      204,
    );
    expect(await status(opened.secret)).toBe('approved');

    // A fresh page from the beginning, so the consent handle is unused.
    const again = await openAuthorize(clientId);
    await a.call('POST', '/assistants/approve', { code: again.code, scopes: ['sprig:read', 'sprig:log'] });
    const done = await finish(again);
    expect(done.status).toBe(302);
    const location = new URL(done.headers.get('Location')!);
    expect(location.origin + location.pathname).toBe(REDIRECT);
    expect(location.searchParams.get('state')).toBe('state-123');
    expect(location.searchParams.get('iss')).toBe(BASE);
    const accessToken = await token(clientId, again, location.href);

    const listed = await a.call<AssistantsResponse>('GET', '/assistants');
    expect(listed.body.assistants).toEqual([
      {
        id: expect.any(String),
        name: 'Claude',
        domain: null,
        scopes: ['sprig:read', 'sprig:log'],
        connectedAt: expect.any(Number),
      },
    ]);
    expect(Math.abs(listed.body.assistants[0].connectedAt - Date.now())).toBeLessThan(MINUTE);

    const client = await mcp(accessToken);
    expect((await tool(client, 'get_status')).error).toBe(false);

    // Disconnecting in the app ends it at once.
    expect((await a.call('POST', '/assistants/revoke', { id: listed.body.assistants[0].id })).status).toBe(204);
    expect((await a.call<AssistantsResponse>('GET', '/assistants')).body.assistants).toEqual([]);
    await expect(tool(client, 'get_status')).rejects.toThrow(/invalid_token|not_a_member/);
  });

  it('refuses wrong codes, counting them like wrong invite codes, and needs a household', async () => {
    const loner = await Parent.signIn();
    const opened = await openAuthorize(await register());
    expectError(await loner.call('POST', '/assistants/check', { code: opened.code }), 'no_household', 404);
    await loner.create();
    expectError(await loner.call('POST', '/assistants/check', { code: 'ZZZ-ZZZ' }), 'code_not_found', 404);
    expectError(await loner.call('POST', '/assistants/check', { code: 'nope' }), 'bad_request', 400);
    expectError(
      await loner.call('POST', '/assistants/approve', { code: opened.code, scopes: ['sprig:log'] }),
      'bad_request',
      400,
    );
    for (let i = 0; i < 4; i++) await loner.call('POST', '/assistants/check', { code: 'ZZZ-ZZZ' });
    expectError(await loner.call('POST', '/assistants/check', { code: opened.code }), 'too_many_attempts', 429);
  });

  it('expires the code after ten minutes, and a code works once', async () => {
    const { a } = await household();
    const clientId = await register();
    const opened = await openAuthorize(clientId);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 11 * MINUTE);
    expectError(await a.call('POST', '/assistants/check', { code: opened.code }), 'code_not_found', 404);
    expect(await status(opened.secret)).toBe('gone');
    vi.useRealTimers();

    const fresh = await openAuthorize(clientId);
    await a.call('POST', '/assistants/approve', { code: fresh.code, scopes: ['sprig:read'] });
    expectError(
      await a.call('POST', '/assistants/approve', { code: fresh.code, scopes: ['sprig:read'] }),
      'code_not_found',
      404,
    );
  });

  it('cancels back to the assistant with access_denied', async () => {
    const opened = await openAuthorize(await register());
    const denied = await finish(opened, 'deny');
    expect(denied.status).toBe(302);
    expect(new URL(denied.headers.get('Location')!).searchParams.get('error')).toBe('access_denied');
  });

  it('stops working when the parent leaves the household, and is disconnected', async () => {
    const { a, b } = await household();
    const accessToken = await connect(b);
    const client = await mcp(accessToken);
    expect((await tool(client, 'get_status')).error).toBe(false);
    expect((await b.leave()).status).toBe(204);
    await expect(tool(client, 'get_status')).rejects.toThrow(/invalid_token|not_a_member/);
    expect((await b.call<AssistantsResponse>('GET', '/assistants')).body.assistants).toEqual([]);
    expect(a).toBeDefined();
  });
});

describe('what an assistant reads', () => {
  it("answers Today's questions from the household's entries", async () => {
    const { a, b } = await household();
    const phone = a.phone();
    await phone.online();
    const now = Date.now();
    const feed: Entry = {
      id: newId(),
      kind: 'feed',
      at: now - 160 * MINUTE,
      deleted: false,
      note: '',
      segments: [{ side: 'left', start: now - 160 * MINUTE, end: now - 146 * MINUTE }],
      endAt: now - 146 * MINUTE,
    };
    const bottle: Entry = {
      id: newId(),
      kind: 'bottle',
      at: now - 300 * MINUTE,
      deleted: false,
      note: '',
      amountML: 90,
      contents: 'formula',
    };
    phone.save(feed);
    phone.save(bottle);
    phone.store.setPartialRow(ENTRIES, feed.id, { loggedBy: a.user, zone: 'America/New_York' });
    phone.store.setValue('babyName', 'Olive');
    const client = await mcp(await connect(b));
    await until(async () => expect((await tool(client, 'list_entries')).value.count).toBe(2));

    const s = (await tool(client, 'get_status')).value;
    // A finished bottle (it has an amount) isn't a running timer.
    expect(s.running).toEqual([]);
    expect(s.timeZone).toBe('America/New_York');
    expect(s.baby.name).toBe('Olive');
    expect(s.nextNursingSide).toBe('right');
    expect(s.sinceLastFeed).toBe('2h 40m');
    expect(s.lastFeed).toMatchObject({
      kind: 'nursing',
      sides: [{ side: 'left', minutes: 14 }],
      loggedBy: 'another household member',
    });
    expect(s.time ?? s.now).toMatch(/-0[45]:00$/);

    const list = (await tool(client, 'list_entries', { kinds: ['bottle'] })).value;
    expect(list.entries).toEqual([expect.objectContaining({ kind: 'bottle', amountML: 90, contents: 'formula' })]);
    await phone.offline();
  });

  it('totals days on the household clock and marks days with nothing logged', async () => {
    const { a } = await household();
    const client = await mcp(await connect(a));
    // Two diapers today, through the assistant itself.
    await tool(client, 'log_entry', { kind: 'diaper', pee: true });
    await tool(client, 'log_entry', { kind: 'diaper', pee: true, poop: true, poopColor: 'yellow' });
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const sum = (await tool(client, 'get_summary', { from: yesterday, to: today, timeZone: 'UTC' })).value;
    expect(sum.period).toMatchObject({ days: 2, daysWithEntries: 1, timeZone: 'UTC' });
    expect(sum.days[0]).toMatchObject({ date: yesterday, logged: false });
    expect(sum.days[1]).toMatchObject({ date: today, logged: true, diapers: { changes: 2, wet: 2, dirty: 1 } });
    expect(sum.averagePerDay.wetDiapers).toBe(2);
  });

  it('asks which baby when there are two', async () => {
    const { a } = await household();
    const phone = a.phone();
    await phone.online();
    const twin = newId();
    phone.store.setValue('babyName', 'Ava');
    phone.store.setRow('babies', twin, { name: 'Ben', createdAt: Date.now(), deleted: false });
    const client = await mcp(await connect(a));
    await until(async () => expect((await tool(client, 'get_status')).error).toBe(true));
    expect((await tool(client, 'get_status')).text).toContain('Ava, Ben');
    expect((await tool(client, 'get_status', { baby: 'ben' })).value.baby).toMatchObject({ id: twin, name: 'Ben' });
    await phone.offline();
  });
});

describe('what an assistant logs', () => {
  it('adds entries as the parent, which reach the phones, and undoes only its own', async () => {
    const { a, b } = await household();
    const phone = a.phone();
    await phone.online();
    const client = await mcp(await connect(b));

    const logged = await tool(client, 'log_entry', { kind: 'bottle', amountML: 120, contents: 'formula' });
    expect(logged.error).toBe(false);
    const id = logged.value.logged.id as string;
    await until(() => expect(phone.row(id)).toMatchObject({ kind: 'bottle', amountML: 120, loggedBy: b.user }));

    const theirs: Entry = { id: newId(), kind: 'bath', at: Date.now(), deleted: false, note: '' };
    phone.save(theirs);
    await until(async () => expect((await tool(client, 'list_entries', { kinds: ['bath'] })).value.count).toBe(1));
    const refused = await tool(client, 'undo_entry', { id: theirs.id });
    expect(refused.error).toBe(true);
    expect((await tool(client, 'undo_entry', { id })).error).toBe(false);
    await until(() => expect(phone.row(id).deleted).toBe(true));
    await phone.offline();
  });

  it('runs Today’s timers: nursing switches sides and ends a sleep, Done and Woke up end them', async () => {
    const { a } = await household();
    const client = await mcp(await connect(a));
    expect((await tool(client, 'start_timer', { timer: 'sleep' })).value.result).toBe('Sleep started.');
    expect((await tool(client, 'start_timer', { timer: 'sleep' })).error).toBe(true);
    const started = await tool(client, 'start_timer', { timer: 'nursing' });
    expect(started.value.result).toBe('Nursing started on the left.');
    let s = (await tool(client, 'get_status')).value;
    // The feed woke the baby: only the feed runs.
    expect(s.running.map((r: { kind: string }) => r.kind)).toEqual(['nursing']);
    expect((await tool(client, 'start_timer', { timer: 'nursing', side: 'right' })).value.result).toBe(
      'Switched to the right.',
    );
    const done = await tool(client, 'stop_timer', { timer: 'nursing' });
    expect(done.value.finished.sides.map((x: { side: string }) => x.side)).toEqual(['left', 'right']);
    s = (await tool(client, 'get_status')).value;
    expect(s.running).toEqual([]);
    expect(s.nextNursingSide).toBe('right');
    expect((await tool(client, 'stop_timer', { timer: 'sleep' })).error).toBe(true);
  });

  it('checks what it logs: kinds, units, times', async () => {
    const { a } = await household();
    const client = await mcp(await connect(a));
    const cases: [Record<string, unknown>, string][] = [
      [{ kind: 'bottle' }, 'amountML'],
      [{ kind: 'diaper' }, 'pee, poop'],
      [{ kind: 'temperature', temperatureC: 101.2 }, '°F'],
      [{ kind: 'growth', weightKG: 16, lengthCM: 300 }, 'units'],
      [{ kind: 'sleep', time: '2026-01-01T10:00:00Z' }, 'endTime'],
      [{ kind: 'bath', time: new Date(Date.now() + 3600_000).toISOString() }, 'future'],
      [{ kind: 'bath', time: 'yesterday' }, 'ISO 8601'],
      [{ kind: 'medicine', name: 'Tylenol' }, 'dose'],
    ];
    for (const [args, message] of cases) {
      const result = await tool(client, 'log_entry', args);
      expect(result.error, JSON.stringify(args)).toBe(true);
      expect(result.text).toContain(message);
    }
    const sleep = await tool(client, 'log_entry', {
      kind: 'sleep',
      time: '2026-12-01T13:00',
      endTime: '2026-12-01T15:30',
      timeZone: 'America/Chicago',
    });
    expect(sleep.text).not.toContain('rror');
    expect(sleep.value?.logged, sleep.text).toMatchObject({
      kind: 'sleep',
      time: '2026-12-01T13:00:00-06:00',
      endTime: '2026-12-01T15:30:00-06:00',
      durationMinutes: 150,
    });
  });

  it('fixes anyone’s entry: its time and amounts, never who logged it or whether it exists', async () => {
    const { a, b } = await household();
    const phone = a.phone();
    await phone.online();
    const client = await mcp(await connect(b));
    const now = Date.now();
    const bottle: Entry = {
      id: newId(),
      kind: 'bottle',
      at: now - 60 * MINUTE,
      deleted: false,
      note: '',
      amountML: 90,
    };
    const feed: Entry = {
      id: newId(),
      kind: 'feed',
      at: now - 120 * MINUTE,
      deleted: false,
      note: '',
      segments: [
        { side: 'left', start: now - 120 * MINUTE, end: now - 110 * MINUTE },
        { side: 'right', start: now - 110 * MINUTE, end: now - 100 * MINUTE },
      ],
      endAt: now - 100 * MINUTE,
    };
    phone.save(bottle);
    phone.save(feed);
    phone.store.setCell(ENTRIES, bottle.id, 'loggedBy', a.user);
    await until(async () => expect((await tool(client, 'list_entries')).value.count).toBe(2));

    const fixed = await tool(client, 'edit_entry', { id: bottle.id, amountML: 120 });
    expect(fixed.error, fixed.text).toBe(false);
    await until(() => expect(phone.row(bottle.id)).toMatchObject({ amountML: 120, loggedBy: a.user, deleted: false }));

    // A feed moves whole; minutes rebuild its sides in the same order.
    const later = new Date(now - 90 * MINUTE).toISOString();
    expect((await tool(client, 'edit_entry', { id: feed.id, time: later })).error).toBe(false);
    await until(() => expect(phone.row(feed.id).endAt).toBe(now - 70 * MINUTE));
    expect((await tool(client, 'edit_entry', { id: feed.id, leftMinutes: 5 })).error).toBe(false);
    await until(() => expect(phone.row(feed.id).endAt).toBe(now - 75 * MINUTE));

    for (const wrong of [
      { id: feed.id, amountML: 100 },
      { id: bottle.id, temperatureC: 38 },
      { id: bottle.id, time: new Date(now + 60 * MINUTE).toISOString() },
      { id: bottle.id },
      { id: newId() },
    ])
      expect((await tool(client, 'edit_entry', wrong)).error, JSON.stringify(wrong)).toBe(true);
    await phone.offline();
  });

  it('gives a saved medicine with its dose, and holds a dose sooner than the wait the parents set', async () => {
    const { a, b } = await household();
    const phone = a.phone();
    await phone.online();
    const client = await mcp(await connect(b));
    const now = Date.now();
    const id = newId();
    phone.store.setPartialRow(
      MEDICINES,
      id,
      medicineToRow({ id, name: 'Tylenol', dose: '2.5 mL', gapHours: 4, createdAt: now - 86_400_000, deleted: false }),
    );
    await until(async () => expect((await tool(client, 'list_medicines')).value.medicines).toHaveLength(1));

    const given = await tool(client, 'give_medicine', {
      name: 'tylenol',
      time: new Date(now - 60 * MINUTE).toISOString(),
    });
    expect(given.error, given.text).toBe(false);
    expect(given.value.logged).toMatchObject({ kind: 'medicine', name: 'Tylenol', dose: '2.5 mL' });
    expect(given.value.medicine).toMatchObject({ allowedNow: false, minHoursBetweenDoses: 4 });

    const early = await tool(client, 'give_medicine', { name: 'Tylenol' });
    expect(early.error).toBe(true);
    expect(early.text).toContain('4 hours');
    expect((await tool(client, 'give_medicine', { name: 'Tylenol', early: true })).error).toBe(false);
    expect((await tool(client, 'give_medicine', { name: 'Motrin' })).error).toBe(true);
    const list = (await tool(client, 'list_medicines')).value.medicines[0];
    expect(list).toMatchObject({ name: 'Tylenol', given: 'as needed', dosesLast24h: 2, allowedNow: false });
    await phone.offline();
  });

  it('sets reminders for every phone and notes for a day', async () => {
    const { a, b } = await household();
    const phone = a.phone();
    await phone.online();
    const client = await mcp(await connect(b));
    const at = new Date(Date.now() + 3 * 60 * MINUTE).toISOString();
    const added = await tool(client, 'add_reminder', { title: 'Vitamin D', time: at, timeZone: 'UTC' });
    expect(added.error, added.text).toBe(false);
    await until(() =>
      expect(phone.store.getRow(REMINDERS, added.value.reminder.id)).toMatchObject({ title: 'Vitamin D' }),
    );
    expect((await tool(client, 'list_reminders')).value.reminders).toHaveLength(1);
    expect(
      (await tool(client, 'add_reminder', { title: 'Late', time: new Date(Date.now() - MINUTE).toISOString() })).error,
    ).toBe(true);

    const today = new Date().toISOString().slice(0, 10);
    expect((await tool(client, 'set_day_note', { text: 'First laugh', timeZone: 'UTC' })).error).toBe(false);
    const both = await tool(client, 'set_day_note', { text: 'Grandma visited', timeZone: 'UTC' });
    expect(both.value).toMatchObject({ before: 'First laugh', note: 'First laugh\nGrandma visited' });
    await until(() => expect(phone.store.getRow(DAY_NOTES, dayNoteId(null, today))).toMatchObject({ day: today }));
    const summary = await tool(client, 'get_summary', { from: today, timeZone: 'UTC' });
    expect(summary.value.days[0].dayNote).toBe('First laugh\nGrandma visited');
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    expect((await tool(client, 'set_day_note', { text: 'x', day: tomorrow, timeZone: 'UTC' })).error).toBe(true);
    await phone.offline();
  });

  it('can only read when the parent turned Log entries off', async () => {
    const { a } = await household();
    const client = await mcp(await connect(a, ['sprig:read']));
    expect((await tool(client, 'get_status')).error).toBe(false);
    const refused = await tool(client, 'log_entry', { kind: 'bath' });
    expect(refused.error).toBe(true);
    expect(refused.text).toContain('can only read');
    for (const [name, args] of [
      ['edit_entry', { id: newId(), note: 'x' }],
      ['give_medicine', { name: 'Tylenol' }],
      ['add_reminder', { title: 'x', time: new Date(Date.now() + 3_600_000).toISOString() }],
      ['set_day_note', { text: 'x' }],
    ] as const)
      expect((await tool(client, name, args)).text).toContain('can only read');
  });
});

it('keeps rows the shared schema reads', () => {
  // The assistant writes through entryToRow, like the phones: what it builds parses back unchanged.
  const e: Entry = { id: newId(), kind: 'diaper', at: 1, deleted: false, note: '', pee: true, poop: false };
  expect(parseEntry(e.id, entryToRow(e))).toEqual({ ok: true, entry: e });
});
