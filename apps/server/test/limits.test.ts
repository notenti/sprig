import { ENTRIES, MAX_TEXT, REMINDERS, reminderToRow, type Entry, type EntryId, type HouseholdId } from '@sprig/shared';
import { runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { MAX_HOUSEHOLDS_PER_DAY, MAX_REQUESTS_PER_MINUTE } from '../src/directory.ts';
import { LIMITS } from '../src/household.ts';
import { expectError, household, Parent, until } from './helpers.ts';

const HOUR = 60 * 60 * 1000;
const at = Date.UTC(2026, 11, 10, 3, 0);
const settle = () => new Promise((resolve) => setTimeout(resolve, 100));
const diaper = (note = ''): Entry => ({
  id: crypto.randomUUID() as EntryId,
  kind: 'diaper',
  at,
  deleted: false,
  note,
  pee: true,
  poop: false,
});

afterEach(() => vi.useRealTimers());

/** Moves the clock the Worker and the Directory read. */
function advance(ms: number) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.now() + ms);
}

/** Lowers one household's limits, for as long as its object stays in memory. */
const limit = (id: HouseholdId, change: Partial<typeof LIMITS>) =>
  runInDurableObject(exports.Household.getByName(id), (instance) => Object.assign(instance.limits, change));

async function onlinePair() {
  const { a, b, id } = await household();
  const [pa, pb] = [a.phone(), b.phone()];
  await Promise.all([pa.online(), pb.online()]);
  return { id, pa, pb };
}

describe('limits per user', () => {
  it(`makes at most ${MAX_HOUSEHOLDS_PER_DAY} households a day`, async () => {
    const parent = await Parent.signIn();
    for (let made = 0; made < MAX_HOUSEHOLDS_PER_DAY; made++) {
      expect((await parent.create()).status).toBe(201);
      expect((await parent.deleteHousehold()).status).toBe(204);
    }
    expectError(await parent.create(), 'too_many_requests', 429);
    expect(await parent.household()).toBeNull();
    advance(24 * HOUR + 1);
    expect((await parent.create()).status).toBe(201);
  });

  it(`answers ${MAX_REQUESTS_PER_MINUTE} requests a minute, then asks to wait`, async () => {
    advance(0);
    vi.setSystemTime(Math.ceil(Date.now() / 60_000) * 60_000);
    const [busy, other] = await Promise.all([Parent.signIn(), Parent.signIn()]);
    for (let i = 0; i < MAX_REQUESTS_PER_MINUTE; i++) expect((await busy.call('GET', '/me')).status).toBe(200);
    expectError(await busy.call('GET', '/me'), 'too_many_requests', 429);
    // Someone else isn't held up, and the next minute starts afresh.
    expect((await other.call('GET', '/me')).status).toBe(200);
    advance(60_000);
    expect((await busy.call('GET', '/me')).status).toBe(200);
  });
});

describe('limits per household', () => {
  it('stops new rows at the row limit, counting rows that arrive together', async () => {
    const { id, pa, pb } = await onlinePair();
    await limit(id, { rows: 3 });
    pa.store.transaction(() => {
      for (let i = 0; i < 5; i++) pa.save(diaper());
    });
    await settle();
    await until(() => expect(pb.store.getRowCount(ENTRIES)).toBe(3));
    await settle();
    expect(pb.store.getRowCount(ENTRIES)).toBe(3);
    // Rows already in are still edited.
    const kept = pb.store.getRowIds(ENTRIES)[0];
    pb.store.setCell(ENTRIES, kept, 'note', 'Changed');
    await until(() => expect(pa.store.getCell(ENTRIES, kept, 'note')).toBe('Changed'));
  });

  it('stops new tables at the table limit', async () => {
    const { id, pa, pb } = await onlinePair();
    pa.save(diaper());
    await until(() => expect(pb.store.getRowCount(ENTRIES)).toBe(1));
    await limit(id, { tables: 1 });
    const reminder = crypto.randomUUID() as EntryId;
    pa.store.setRow(
      REMINDERS,
      reminder,
      reminderToRow({ id: reminder, at, title: 'Vitamin D', createdAt: at, deleted: false }),
    );
    await settle();
    expect(pb.store.hasTable(REMINDERS)).toBe(false);
  });

  it(`refuses text past ${MAX_TEXT} characters, and takes it up to that`, async () => {
    const { pa, pb } = await onlinePair();
    const entry = diaper('Short');
    pa.save(entry);
    await until(() => expect(pb.row(entry.id).note).toBe('Short'));
    pa.store.setCell(ENTRIES, entry.id, 'note', 'x'.repeat(MAX_TEXT + 1));
    await settle();
    expect(pb.row(entry.id).note).toBe('Short');
    pa.store.setCell(ENTRIES, entry.id, 'note', 'y'.repeat(MAX_TEXT));
    await until(() => expect(pb.row(entry.id).note).toBe('y'.repeat(MAX_TEXT)));
  });
});
