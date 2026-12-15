import { createMergeableStore } from 'tinybase';
import { describe, expect, it } from 'vite-plus/test';
import {
  BACKUP_VERSION,
  decodeBackup,
  encodeBackup,
  ENTRIES,
  BABIES,
  entriesTableOf,
  entryToRow,
  MILESTONES,
  MILK_BAGS,
  milkBagToRow,
  type Entry,
  type EntryId,
} from '../src/index.ts';

const id = () => crypto.randomUUID() as EntryId;
const at = Date.UTC(2026, 11, 10, 3, 0);
const at2 = new Date(Date.UTC(2026, 11, 11, 9, 0));

function feed(): Entry {
  return {
    id: id(),
    kind: 'feed',
    at,
    deleted: false,
    note: 'night',
    endAt: at + 600_000,
    segments: [
      { side: 'left', start: at, end: at + 300_000 },
      { side: 'right', start: at + 300_000, end: at + 600_000 },
    ],
  };
}
const diaper = (): Entry => ({
  id: id(),
  kind: 'diaper',
  at: at + 1000,
  deleted: false,
  note: '',
  pee: true,
  poop: false,
});

function sampleStore() {
  const store = createMergeableStore();
  const other = id();
  const f = feed();
  const d = diaper();
  const gone = { ...diaper(), deleted: true };
  const second = { ...diaper(), note: 'twin' };
  store.setPartialRow(ENTRIES, f.id, entryToRow(f));
  store.setPartialRow(ENTRIES, d.id, entryToRow(d));
  store.setPartialRow(ENTRIES, gone.id, entryToRow(gone));
  store.setPartialRow(BABIES, other, {
    name: 'Twin',
    createdAt: at,
    deleted: false,
    birthDate: null,
    sex: null,
  });
  store.setPartialRow(entriesTableOf(other), second.id, entryToRow(second));
  store.setValue('babyName', 'Ada');
  store.setValue('babySex', 'girl');
  return { store, f, d, gone, second, other };
}

describe('backup file', () => {
  it('keeps the freezer stash, and leaves out a bag missing what it needs', () => {
    const { store } = sampleStore();
    const bag = id();
    const broken = id();
    store.setPartialRow(
      MILK_BAGS,
      bag,
      milkBagToRow({ id: bag, amountML: 120, pumpedAt: at, createdAt: at, deleted: false }),
    );
    store.setPartialRow(MILK_BAGS, broken, { amountML: 60, createdAt: at, deleted: false });
    const back = decodeBackup(encodeBackup(store.getTables() as never, store.getValues() as never, at2));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.tables[MILK_BAGS][bag].amountML).toBe(120);
    expect(back.tables[MILK_BAGS][broken]).toBeUndefined();
    expect(back.skipped).toBe(1);
  });

  it('round-trips the whole log: feeds with their turns, soft deletes, a further baby, the profile', () => {
    const { store, f, gone, second, other } = sampleStore();
    const text = encodeBackup(store.getTables() as never, store.getValues() as never, at2);
    const back = decodeBackup(text);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.skipped).toBe(0);
    expect(back.rows).toBe(5);
    expect(back.tables[ENTRIES][f.id].segments).toBe(JSON.stringify(f.kind === 'feed' ? f.segments : []));
    expect(back.tables[ENTRIES][gone.id].deleted).toBe(true);
    expect(back.tables[entriesTableOf(other)][second.id].note).toBe('twin');
    expect(back.values).toEqual({ babyName: 'Ada', babySex: 'girl' });
    expect(back.exportedAt).toBe(at2.toISOString());
  });

  it('is one JSON object per line, with a header first', () => {
    const { store } = sampleStore();
    const lines = encodeBackup(store.getTables() as never, store.getValues() as never, at2)
      .trimEnd()
      .split('\n');
    expect(JSON.parse(lines[0])).toEqual({
      format: 'sprig-log',
      version: BACKUP_VERSION,
      exportedAt: at2.toISOString(),
    });
    for (const line of lines) expect(() => JSON.parse(line)).not.toThrow();
  });

  it('skips a damaged line and keeps the rest', () => {
    const { store } = sampleStore();
    const lines = encodeBackup(store.getTables() as never, store.getValues() as never, at2)
      .trimEnd()
      .split('\n');
    lines.splice(2, 1, '{"table":"entries","id":"x"');
    const back = decodeBackup(lines.join('\r\n'));
    expect(back.ok && back.skipped).toBe(1);
    expect(back.ok && back.rows).toBe(4);
  });

  it("leaves out a row that wouldn't be a whole valid entry, and cells it doesn't know", () => {
    const d = diaper();
    const header = JSON.stringify({ format: 'sprig-log', version: 1 });
    const noKind = JSON.stringify({
      table: 'entries',
      id: id(),
      cells: { at, deleted: false, note: '' },
    });
    const withNewCell = JSON.stringify({
      table: 'entries',
      id: d.id,
      cells: { ...entryToRow(d), mood: 'happy' },
    });
    const wrongTable = JSON.stringify({ table: 'secrets', id: id(), cells: { a: 1 } });
    const back = decodeBackup([header, noKind, withNewCell, wrongTable].join('\n'));
    expect(back.ok && back.rows).toBe(1);
    expect(back.ok && back.skipped).toBe(2);
    expect(back.ok && back.tables[ENTRIES][d.id].mood).toBeUndefined();
  });

  it("refuses what isn't a backup, and a file from a newer format", () => {
    expect(decodeBackup('type,start\nfeed,2026')).toEqual({
      ok: false,
      problem: 'not_a_backup',
    });
    expect(decodeBackup('')).toEqual({ ok: false, problem: 'not_a_backup' });
    expect(decodeBackup(JSON.stringify({ format: 'sprig-log', version: BACKUP_VERSION + 1 }))).toEqual({
      ok: false,
      problem: 'newer_version',
    });
  });

  it('restores into an empty store as the same log', () => {
    const { store } = sampleStore();
    const back = decodeBackup(encodeBackup(store.getTables() as never, store.getValues() as never, at2));
    if (!back.ok) throw new Error('unreadable');
    const fresh = createMergeableStore();
    for (const [t, rows] of Object.entries(back.tables))
      for (const [r, cells] of Object.entries(rows)) fresh.setPartialRow(t, r, cells);
    for (const [v, x] of Object.entries(back.values)) fresh.setValue(v, x);
    expect(fresh.getTables()).toEqual(store.getTables());
    expect(fresh.getValues()).toEqual(store.getValues());
  });

  it('keeps milestone ticks, unticked ones too, and leaves out one without its milestone', () => {
    const store = createMergeableStore();
    const ticked = id();
    const unticked = id();
    const broken = id();
    store.setPartialRow(MILESTONES, ticked, {
      milestone: '6m-laughs',
      at,
      babyId: null,
      createdAt: at,
      deleted: false,
    });
    store.setPartialRow(MILESTONES, unticked, {
      milestone: '6m-laughs',
      at,
      babyId: null,
      createdAt: at,
      deleted: true,
    });
    store.setPartialRow(MILESTONES, broken, { at, createdAt: at, deleted: false });
    const back = decodeBackup(encodeBackup(store.getTables() as never, {}, at2));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(Object.keys(back.tables[MILESTONES]).sort()).toEqual([ticked, unticked].sort());
    expect(back.tables[MILESTONES][unticked].deleted).toBe(true);
    expect(back.skipped).toBe(1);
  });
});
