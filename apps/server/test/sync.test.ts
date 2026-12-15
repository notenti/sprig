import {
  BABIES,
  babyToRow,
  CLOSE_NOT_A_MEMBER,
  ENTRIES,
  entriesTableOf,
  entryToRow,
  MILK_BAGS,
  milkBagToRow,
  parseBaby,
  parseEntry,
  parseMilkBag,
  parseReminder,
  reminderToRow,
  REMINDERS,
  type Entry,
  type EntryId,
} from '@sprig/shared';
import { evictAllDurableObjects, runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { createMergeableStore } from 'tinybase';
import { createDurableObjectSqlStoragePersister } from 'tinybase/persisters/persister-durable-object-sql-storage';
import { describe, expect, it } from 'vite-plus/test';
import { USER_HEADER } from '../src/household.ts';
import { expectError, household, openSyncSocket, Parent, Phone, until } from './helpers.ts';

const at = Date.UTC(2026, 11, 10, 3, 0);
const min = 60_000;
const newId = () => crypto.randomUUID() as EntryId;
const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

const feed = (id = newId()): Extract<Entry, { kind: 'feed' }> => ({
  id,
  kind: 'feed',
  at,
  deleted: false,
  note: '',
  segments: [{ side: 'left', start: at }],
});
const diaper = (id = newId()): Entry => ({
  id,
  kind: 'diaper',
  at,
  deleted: false,
  note: '',
  pee: true,
  poop: false,
});

/** Both phones hold the same log and profile. */
async function converged(...phones: Phone[]) {
  await until(() => {
    for (const phone of phones.slice(1)) expect(phone.store.getContent()).toEqual(phones[0].store.getContent());
  });
}

async function onlinePair() {
  const { a, b, id } = await household();
  const [pa, pb] = [a.phone(), b.phone()];
  await Promise.all([pa.online(), pb.online()]);
  return { a, b, id, pa, pb };
}

describe('two members', () => {
  it('carry a feed through start, side switch, end, resume and soft delete', async () => {
    const { pa, pb } = await onlinePair();
    const running = feed();
    const read = (phone: Phone) => parseEntry(running.id, phone.row(running.id));

    pa.save(running);
    await until(() => expect(read(pb)).toEqual({ ok: true, entry: running }));

    const ended = {
      ...running,
      endAt: at + 20 * min,
      segments: [
        { side: 'left' as const, start: at, end: at + 12 * min },
        { side: 'right' as const, start: at + 12 * min, end: at + 20 * min },
      ],
    };
    pb.save(ended);
    await until(() => expect(read(pa)).toEqual({ ok: true, entry: ended }));

    // Resuming clears endAt: a null on every phone, not a removed cell.
    const { endAt: _cleared, ...resumed } = {
      ...ended,
      segments: [...ended.segments, { side: 'left' as const, start: at + 25 * min }],
    };
    pa.save(resumed);
    await until(() => expect(read(pb)).toEqual({ ok: true, entry: resumed }));
    expect(pb.store.getCell(ENTRIES, running.id, 'endAt')).toBeNull();

    pb.save({ ...resumed, deleted: true });
    await until(() => expect(read(pa)).toEqual({ ok: true, entry: { ...resumed, deleted: true } }));
    await converged(pa, pb);
  });

  it("share the baby's profile, and clear a value with null", async () => {
    const { pa, pb } = await onlinePair();
    pa.store.setValues({ babyName: 'Wren', babySex: 'girl', babyBirthDate: '2026-10-31' });
    await until(() =>
      expect(pb.store.getValues()).toEqual({
        babyName: 'Wren',
        babySex: 'girl',
        babyBirthDate: '2026-10-31',
      }),
    );
    pb.store.setValue('babySex', null);
    await until(() => expect(pa.store.getValue('babySex')).toBeNull());
    await converged(pa, pb);
  });

  it('both keep their offline edits to different fields of one entry', async () => {
    const { pa, pb } = await onlinePair();
    const original = feed();
    pa.save(original);
    await until(() => expect(pb.row(original.id)).not.toEqual({}));
    await Promise.all([pa.offline(), pb.offline()]);

    // Each phone saves the whole entry, as the app does; only the field it changed gets a new stamp.
    pa.save({ ...original, note: 'spit up' });
    const switched = { ...original, segments: [{ side: 'right' as const, start: at }] };
    pb.save(switched);

    await pb.online();
    await pa.online();
    await converged(pa, pb);
    expect(parseEntry(original.id, pa.row(original.id))).toEqual({
      ok: true,
      entry: { ...switched, note: 'spit up' },
    });
  });

  it('keep the later of two offline edits to one field, whichever syncs first', async () => {
    const { pa, pb } = await onlinePair();
    const entry = feed();
    pa.save(entry);
    await until(() => expect(pb.row(entry.id)).not.toEqual({}));
    await Promise.all([pa.offline(), pb.offline()]);

    pa.save({ ...entry, note: 'earlier' });
    await settle();
    pb.save({ ...entry, note: 'later' });

    await pb.online();
    await pa.online();
    await converged(pa, pb);
    expect(pa.row(entry.id).note).toBe('later');
  });

  it("upload a phone's offline log the moment it reaches a household that was asleep", async () => {
    const { a, pb } = await onlinePair();
    const offlinePhone = a.phone();
    const entries = [feed(), diaper(), diaper()];
    for (const entry of entries) offlinePhone.save(entry);
    await pb.offline();
    await evictAllDurableObjects({ webSockets: 'close' });

    const started = Date.now();
    await offlinePhone.online();
    expect(Date.now() - started, 'first sync on a cold household').toBeLessThan(500);
    await pb.online();
    await converged(offlinePhone, pb);
    for (const entry of entries) expect(parseEntry(entry.id, pb.row(entry.id))).toEqual({ ok: true, entry });
  });
});

describe("the household's reminders", () => {
  it('syncs a reminder one phone sets to the other, and its delete', async () => {
    const { pa, pb } = await onlinePair();
    const reminder = {
      id: newId(),
      at: at + 3600_000,
      title: 'Vitamin D',
      createdAt: at,
      deleted: false,
    };
    pa.store.setPartialRow(REMINDERS, reminder.id, reminderToRow(reminder));
    pa.save(diaper());
    await converged(pa, pb);
    expect(parseReminder(reminder.id, pb.store.getRow(REMINDERS, reminder.id))).toEqual(reminder);
    pb.store.setCell(REMINDERS, reminder.id, 'deleted', true);
    await converged(pa, pb);
    expect(pa.store.getCell(REMINDERS, reminder.id, 'deleted')).toBe(true);
  });
});

describe('the freezer stash', () => {
  it('syncs a bag one phone adds to the other, and the other marking it used', async () => {
    const { pa, pb } = await onlinePair();
    const bag = { id: newId(), amountML: 120, pumpedAt: at, createdAt: at, deleted: false };
    pa.store.setPartialRow(MILK_BAGS, bag.id, milkBagToRow(bag));
    pa.save(diaper());
    await converged(pa, pb);
    expect(parseMilkBag(bag.id, pb.store.getRow(MILK_BAGS, bag.id))).toEqual(bag);
    pb.store.setPartialRow(MILK_BAGS, bag.id, { out: 'used', outAt: at + 1000 });
    await converged(pa, pb);
    expect(parseMilkBag(bag.id, pa.store.getRow(MILK_BAGS, bag.id))).toEqual({
      ...bag,
      out: 'used',
      outAt: at + 1000,
    });
  });
});

describe('more than one baby', () => {
  it("syncs a further baby and its own log, apart from the first baby's", async () => {
    const { pa, pb } = await onlinePair();
    const baby = {
      id: newId(),
      name: 'Fern',
      birthDate: '2026-11-02',
      sex: 'girl' as const,
      createdAt: at,
      deleted: false,
    };
    const table = entriesTableOf(baby.id);
    const nap: Entry = {
      id: newId(),
      kind: 'sleep',
      at,
      deleted: false,
      note: '',
      durationSeconds: 2700,
      place: 'crib',
    };
    pa.store.setPartialRow(BABIES, baby.id, babyToRow(baby));
    pa.store.setPartialRow(table, nap.id, entryToRow(nap));
    pa.save(diaper());
    await converged(pa, pb);
    expect(parseBaby(baby.id, pb.store.getRow(BABIES, baby.id))).toEqual(baby);
    expect(parseEntry(nap.id, pb.store.getRow(table, nap.id))).toEqual({
      ok: true,
      entry: nap,
    });
    // The first baby's log, which older builds read, holds only its own entries.
    expect(pb.store.getRowIds(ENTRIES)).not.toContain(nap.id);
  });

  it("keeps a further baby's entries to the same rules", async () => {
    const { pa, pb } = await onlinePair();
    const table = entriesTableOf(newId());
    const existing = feed();
    pa.store.setPartialRow(table, existing.id, entryToRow(existing));
    await converged(pa, pb);
    pa.store.setCell(table, existing.id, 'kind', 'diaper');
    pa.store.setCell(table, existing.id, 'mood', 'happy');
    pa.store.delCell(table, existing.id, 'note');
    pa.store.setCell('entries:not-a-baby', newId(), 'note', '');
    await settle();
    await converged(pa, pb);
    expect(parseEntry(existing.id, pb.store.getRow(table, existing.id))).toEqual({
      ok: true,
      entry: existing,
    });
    expect(pb.store.hasTable('entries:not-a-baby')).toBe(false);
  });
});

describe('the server keeps the log whole', () => {
  type Case = { refused: string; write: (phone: Phone, existing: Entry) => void };
  const cases: Case[] = [
    {
      refused: 'an unknown kind',
      write: (phone) => phone.store.setRow(ENTRIES, newId(), { ...entryToRow(diaper()), kind: 'nap' }),
    },
    {
      refused: 'a cell of the wrong type',
      write: (phone, existing) => phone.store.setCell(ENTRIES, existing.id, 'at', 'yesterday'),
    },
    {
      refused: 'a table other than entries',
      write: (phone) => phone.store.setCell('settings', 'theme', 'dark', true),
    },
    {
      refused: 'an unknown cell',
      write: (phone, existing) => phone.store.setCell(ENTRIES, existing.id, 'mood', 'happy'),
    },
    {
      refused: 'removing a cell',
      write: (phone, existing) => phone.store.delCell(ENTRIES, existing.id, 'note'),
    },
    {
      refused: 'a hard delete',
      write: (phone, existing) => phone.store.delRow(ENTRIES, existing.id),
    },
    {
      refused: "changing an entry's kind",
      write: (phone, existing) => phone.store.setCell(ENTRIES, existing.id, 'kind', 'diaper'),
    },
    {
      refused: 'an uppercase id',
      write: (phone) => phone.store.setRow(ENTRIES, newId().toUpperCase(), entryToRow(diaper())),
    },
    {
      refused: 'an unknown baby sex',
      write: (phone) => phone.store.setValue('babySex', 'other'),
    },
    { refused: 'removing a profile value', write: (phone) => phone.store.delValue('babyName') },
    { refused: 'an unknown value', write: (phone) => phone.store.setValue('theme', 'dark') },
  ];

  it.each(cases)("refuses $refused, and the writer's phone converges back", async ({ write }) => {
    const { pa, pb } = await onlinePair();
    const existing = feed();
    pa.save(existing);
    pa.store.setValues({ babyName: 'Wren', babySex: 'girl' });
    await converged(pa, pb);
    const before = pb.store.getContent();

    write(pa, existing);
    await settle();
    await converged(pa, pb);
    // Only what the server accepted survives: the profile and the existing entry are untouched, and nothing lands
    // outside `entries` or under an uppercase id. Cells are checked one by one, so a new row whose kind was refused
    // keeps its valid cells without a kind, and parseEntry reports it rather than reshaping it.
    const [tables, values] = pb.store.getContent();
    expect(values).toEqual(before[1]);
    expect(Object.keys(tables)).toEqual([ENTRIES]);
    expect(tables[ENTRIES][existing.id]).toEqual(before[0][ENTRIES][existing.id]);
    for (const [rowId, row] of Object.entries(tables[ENTRIES])) {
      if (rowId === existing.id) continue;
      expect(rowId).toBe(rowId.toLowerCase());
      expect(parseEntry(rowId, row)).toMatchObject({ ok: false });
    }
  });
});

describe('who can reach the log', () => {
  it("refuses a socket without a session, a household, the household's id or an upgrade", async () => {
    const madeUp = crypto.randomUUID();
    expectError(await toReply(await openSyncSocket(undefined, madeUp)), 'unauthorized', 401);
    const loner = await Parent.signIn();
    expectError(await toReply(await openSyncSocket(loner.session, madeUp)), 'no_household', 404);
    expectError(await toReply(await openSyncSocket(loner.session, null)), 'bad_request', 400);
    expectError(await toReply(await openSyncSocket(loner.session, 'not-a-household')), 'bad_request', 400);
    expectError(await loner.call('GET', `/household/sync?household=${madeUp}`), 'upgrade_required', 426);
  });

  it('gives a member of another household only their own log, whatever the socket claims', async () => {
    const { a, id, pa } = await onlinePair();
    pa.save(feed());
    const outsider = await Parent.signIn();
    await outsider.create();
    // Naming another household is refused, and claiming to be its member changes nothing: the Worker routes by the
    // session alone.
    expectError(await toReply(await openSyncSocket(outsider.session, id)), 'household_changed', 409);
    const theirPhone = outsider.phone();
    await theirPhone.online({ [USER_HEADER]: a.user });
    expect(await Promise.race([theirPhone.closed, settle().then(() => 'open')])).toBe('open');
    expect(theirPhone.store.getTables()).toEqual({});
  });

  it("closes a member's sockets when they leave, and their later writes go nowhere", async () => {
    const { b, pa, pb } = await onlinePair();
    expect((await b.leave()).status).toBe(204);
    expect(await pb.closed).toBe(CLOSE_NOT_A_MEMBER);

    const late = diaper();
    pb.save(late);
    await settle();
    expect(pa.row(late.id)).toEqual({});
    expectError(await toReply(await openSyncSocket(b.session, pb.household!)), 'no_household', 404);
  });

  it('closes a socket that reaches the household after its user left', async () => {
    const { b, id } = await household();
    await b.leave();
    // The Worker checked membership just before the leave landed, and forwards the socket anyway.
    const raced = await exports.Household.getByName(id).fetch(
      new Request(`https://household/${id}`, {
        headers: {
          Upgrade: 'websocket',
          'Sec-WebSocket-Key': btoa(crypto.randomUUID()),
          [USER_HEADER]: b.user,
        },
      }),
    );
    expect(raced.status).toBe(101);
    const phone = b.phone();
    await phone.sync(raced.webSocket!);
    expect(await phone.closed).toBe(CLOSE_NOT_A_MEMBER);
  });
});

describe('the log on the server', () => {
  it('survives the household being evicted, with its sockets hibernated or closed', async () => {
    const { a, pa, pb } = await onlinePair();
    const first = feed();
    pa.save(first);
    pa.store.setValue('babyName', 'Wren');
    await converged(pa, pb);

    await evictAllDurableObjects();
    const second = diaper();
    pa.save(second);
    await until(() => expect(parseEntry(second.id, pb.row(second.id))).toEqual({ ok: true, entry: second }));

    await evictAllDurableObjects({ webSockets: 'close' });
    const newPhone = a.phone();
    await newPhone.online();
    await until(() => expect(newPhone.store.getContent()).toEqual(pa.store.getContent()));
  });

  it("isn't rewritten when the household wakes, only the rows a change touches", async () => {
    const { id, pa, pb } = await onlinePair();
    const entries = [feed(), diaper(), diaper()];
    for (const entry of entries) pa.save(entry);
    pa.store.setValue('babyName', 'Wren');
    await converged(pa, pb);
    await settle();

    // A rewritten row is deleted and inserted again, so it comes back under a new rowid.
    const household = exports.Household.getByName(id);
    const stored = () =>
      runInDurableObject(household, (_instance, state) =>
        state.storage.sql
          .exec<{ rowid: number; row_id: string | null; cell_id: string | null }>(
            'SELECT rowid, row_id, cell_id FROM tinybase_tables ORDER BY rowid',
          )
          .toArray(),
      );
    const before = await stored();
    expect(before.length).toBeGreaterThan(entries.length);

    await evictAllDurableObjects({ webSockets: 'close' });
    await Promise.all([pa.online(), pb.online()]);
    await converged(pa, pb);
    expect(await stored()).toEqual(before);

    const changed = entries[1];
    pa.save({ ...changed, note: 'after the wake' });
    await until(() => expect(pb.row(changed.id).note).toBe('after the wake'));
    await settle();
    const after = await stored();
    const moved = after.filter((row) => !before.some((old) => old.rowid === row.rowid)).map((row) => row.row_id);
    // Only the changed entry's row, its table's stamp and the root stamp are written again.
    expect(new Set(moved)).toEqual(new Set([changed.id, null]));
  });

  it('is gone when the household is deleted, and no phone can bring it back', async () => {
    const { a, b, id, pa, pb } = await onlinePair();
    const entry = feed();
    pa.save(entry);
    pa.store.setValue('babyName', 'Wren');
    await converged(pa, pb);

    expect((await a.deleteHousehold()).status).toBe(204);
    expect(await pa.closed).toBe(CLOSE_NOT_A_MEMBER);
    expect(await pb.closed).toBe(CLOSE_NOT_A_MEMBER);
    expectError(await toReply(await openSyncSocket(b.session, id)), 'no_household', 404);

    // Even a socket that raced the delete past the Worker is refused, before and after an eviction.
    const household = exports.Household.getByName(id);
    const reconnect = async () => {
      const response = await household.fetch(
        new Request(`https://household/${id}`, {
          headers: {
            Upgrade: 'websocket',
            'Sec-WebSocket-Key': btoa(crypto.randomUUID()),
            [USER_HEADER]: b.user,
          },
        }),
      );
      await response.text();
      return response.status;
    };
    expect(await reconnect()).toBe(403);
    await evictAllDurableObjects({ webSockets: 'close' });
    expect(await reconnect()).toBe(403);

    // What the household would load from its storage is empty.
    const stored = await runInDurableObject(household, async (_instance, state) => {
      const store = createMergeableStore();
      await createDurableObjectSqlStoragePersister(store, state.storage.sql, {
        mode: 'fragmented',
      }).load();
      return store.getContent();
    });
    expect(stored).toEqual([{}, {}]);
  });
});

describe("a phone's log", () => {
  it("can't carry a deleted household's log into the user's next household", async () => {
    const { a, pa } = await onlinePair();
    const secondPhone = a.phone();
    await secondPhone.online();
    pa.save(feed());
    await converged(pa, secondPhone);
    await secondPhone.offline();

    await a.deleteHousehold();
    const next = (await a.create()).body.household;
    // The second phone missed all of that and still holds the old log.
    expectError(await toReply(await openSyncSocket(a.session, secondPhone.household!)), 'household_changed', 409);

    const freshPhone = a.phone();
    await freshPhone.online();
    expect(freshPhone.household).toBe(next);
    await settle();
    expect(freshPhone.store.getTables()).toEqual({});
  });
});

async function toReply(response: Response) {
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : undefined };
}
