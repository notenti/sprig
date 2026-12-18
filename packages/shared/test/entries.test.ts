import { createMergeableStore } from 'tinybase';
import { describe, expect, it } from 'vite-plus/test';
import {
  BABIES,
  babyOfTable,
  DAY_NOTES,
  dayNoteId,
  dayNoteToRow,
  parseDayNote,
  babyToRow,
  ENTRIES,
  entriesTableOf,
  parseBaby,
  entryToRow,
  isValidCell,
  isValidValue,
  KINDS,
  MEDICINES,
  medicineToRow,
  MILESTONES,
  milestoneTickToRow,
  MILK_BAGS,
  milkBagToRow,
  parseMilkBag,
  parseEntry,
  parseMilestoneTick,
  parseMedicine,
  parseReminder,
  reminderToRow,
  REMINDERS,
  tablesSchema,
  valuesSchema,
  type Entry,
  type EntryId,
} from '../src/index.ts';

const id = () => crypto.randomUUID() as EntryId;
const at = Date.UTC(2026, 11, 10, 3, 0);
const min = 60_000;

/** One entry of every kind with every field recorded, and one with only what's required. */
const FULL: Entry[] = [
  {
    id: id(),
    kind: 'feed',
    at,
    deleted: false,
    note: 'sleepy',
    endAt: at + 25 * min,
    segments: [
      { side: 'left', start: at, end: at + 15 * min },
      { side: 'right', start: at + 16 * min, end: at + 25 * min },
    ],
    nextSide: 'left',
    amountML: 70,
  },
  {
    id: id(),
    kind: 'diaper',
    at,
    deleted: false,
    note: '',
    pee: true,
    poop: true,
    peeAmount: 1,
    poopAmount: 2,
    poopColor: 'yellow',
    poopConsistency: 'seedy',
    leak: true,
  },
  {
    id: id(),
    kind: 'bottle',
    at,
    deleted: false,
    note: '',
    amountML: 90,
    contents: 'mixed',
    durationSeconds: 600,
  },
  {
    id: id(),
    kind: 'pump',
    at,
    deleted: false,
    note: '',
    leftML: 60,
    rightML: 45.5,
    durationSeconds: 900,
  },
  { id: id(), kind: 'medicine', at, deleted: false, note: '', name: 'Tylenol', dose: '1.25 mL' },
  {
    id: id(),
    kind: 'temperature',
    at,
    deleted: false,
    note: '',
    temperatureC: 38.1,
    method: 'rectal',
  },
  {
    id: id(),
    kind: 'growth',
    at,
    deleted: false,
    note: '',
    weightKG: 5.2,
    lengthCM: 58,
    headCM: 39.5,
    wellVisit: true,
  },
  { id: id(), kind: 'tummyTime', at, deleted: false, note: '', durationSeconds: 300 },
  { id: id(), kind: 'bath', at, deleted: true, note: 'first bath' },
  {
    id: id(),
    kind: 'sleep',
    at,
    deleted: false,
    note: '',
    durationSeconds: 5400,
    place: 'crib',
    sleepQuality: 'wokeOften',
    resettles: [
      { start: at + 600_000, end: at + 1_200_000, helped: ['held', 'patted'] },
      { start: at + 3_000_000, helped: [] },
    ],
    sleepType: 'night',
  },
  {
    id: id(),
    kind: 'solids',
    at,
    deleted: false,
    note: '',
    foods: 'Avocado, banana',
    solidsAmount: 'some',
    reaction: 'liked',
    possibleAllergy: false,
  },
  {
    id: id(),
    kind: 'potty',
    at,
    deleted: false,
    note: '',
    pee: true,
    poop: false,
    outcome: 'potty',
    prompted: true,
  },
  {
    id: id(),
    kind: 'question',
    at,
    deleted: false,
    note: '',
    text: 'Is this rash normal?',
    askedAt: at + 60 * min,
  },
  {
    id: id(),
    kind: 'vaccine',
    at,
    deleted: false,
    note: 'Left thigh',
    name: 'DTaP',
    lot: 'AB123C',
  },
  { id: id(), kind: 'other', at, deleted: false, note: 'While asleep', name: 'Nails' },
  { id: id(), kind: 'symptom', at, deleted: false, note: 'After the bottle', symptom: 'spitUp' },
];
const MINIMAL: Entry[] = [
  {
    id: id(),
    kind: 'feed',
    at,
    deleted: false,
    note: '',
    segments: [{ side: 'right', start: at }],
  },
  { id: id(), kind: 'diaper', at, deleted: false, note: '', pee: true, poop: false },
  { id: id(), kind: 'bottle', at, deleted: false, note: '' },
  { id: id(), kind: 'medicine', at, deleted: false, note: '', name: '', dose: '' },
  { id: id(), kind: 'tummyTime', at, deleted: false, note: '' },
  { id: id(), kind: 'sleep', at, deleted: false, note: '' },
  { id: id(), kind: 'solids', at, deleted: false, note: '', foods: 'Peas' },
  {
    id: id(),
    kind: 'potty',
    at,
    deleted: false,
    note: '',
    pee: false,
    poop: true,
    outcome: 'accident',
  },
  { id: id(), kind: 'question', at, deleted: false, note: '', text: 'When can she have water?' },
  { id: id(), kind: 'vaccine', at, deleted: false, note: '', name: 'Hepatitis B' },
];

const phoneStore = () => createMergeableStore().setTablesSchema(tablesSchema).setValuesSchema(valuesSchema);

describe('an entry and its row', () => {
  it('covers every kind', () => {
    expect(new Set(FULL.map((entry) => entry.kind))).toEqual(new Set(KINDS));
  });

  it.each([...FULL, ...MINIMAL])('round-trips a $kind entry through its row', (entry) => {
    expect(parseEntry(entry.id, entryToRow(entry))).toEqual({ ok: true, entry });
  });

  it.each([...FULL, ...MINIMAL])("round-trips a $kind entry through a phone's TinyBase store", (entry) => {
    const store = phoneStore();
    store.setPartialRow(ENTRIES, entry.id, entryToRow(entry));
    expect(parseEntry(entry.id, store.getRow(ENTRIES, entry.id))).toEqual({
      ok: true,
      entry,
    });
  });

  it('writes every cell of the kind, so the server accepts each one', () => {
    for (const entry of [...FULL, ...MINIMAL]) {
      for (const [cellId, cell] of Object.entries(entryToRow(entry))) {
        expect(isValidCell(ENTRIES, entry.id, cellId, cell), `${entry.kind}.${cellId}`).toBe(true);
      }
    }
  });

  it('clears a field on every phone by writing null', () => {
    const diaper = FULL[1] as Extract<Entry, { kind: 'diaper' }>;
    const store = phoneStore();
    store.setPartialRow(ENTRIES, diaper.id, entryToRow(diaper));
    const { poopColor: _cleared, ...edited } = diaper;
    store.setPartialRow(ENTRIES, diaper.id, entryToRow(edited));
    expect(store.getCell(ENTRIES, diaper.id, 'poopColor')).toBeNull();
    expect(parseEntry(diaper.id, store.getRow(ENTRIES, diaper.id))).toEqual({
      ok: true,
      entry: edited,
    });
  });

  it('reads who logged an entry, and an edit never rewrites it', () => {
    const diaper = FULL[1] as Extract<Entry, { kind: 'diaper' }>;
    const store = phoneStore();
    store.setPartialRow(ENTRIES, diaper.id, { ...entryToRow(diaper), loggedBy: 'google:123' });
    expect(isValidCell(ENTRIES, diaper.id, 'loggedBy', 'google:123')).toBe(true);
    expect(isValidCell(ENTRIES, diaper.id, 'loggedByName', 'Grandma')).toBe(true);
    expect(isValidCell(ENTRIES, diaper.id, 'loggedByName', 3)).toBe(false);
    expect(entryToRow({ ...diaper, loggedByName: 'Grandma' })).not.toHaveProperty('loggedByName');
    store.setPartialRow(ENTRIES, diaper.id, entryToRow({ ...diaper, note: 'edited' }));
    expect(parseEntry(diaper.id, store.getRow(ENTRIES, diaper.id))).toEqual({
      ok: true,
      entry: { ...diaper, note: 'edited', loggedBy: 'google:123' },
    });
  });

  it('reads the zone an entry was logged in, which an edit never rewrites', () => {
    const diaper = FULL[1] as Extract<Entry, { kind: 'diaper' }>;
    const store = phoneStore();
    store.setPartialRow(ENTRIES, diaper.id, { ...entryToRow(diaper), zone: 'America/New_York' });
    expect(isValidCell(ENTRIES, diaper.id, 'zone', 'America/New_York')).toBe(true);
    expect(isValidCell(ENTRIES, diaper.id, 'zone', null)).toBe(true);
    expect(isValidCell(ENTRIES, diaper.id, 'zone', 5)).toBe(false);
    expect(entryToRow({ ...diaper, zone: 'Europe/London' })).not.toHaveProperty('zone');
    store.setPartialRow(ENTRIES, diaper.id, entryToRow({ ...diaper, at: diaper.at + 60_000 }));
    expect(parseEntry(diaper.id, store.getRow(ENTRIES, diaper.id))).toEqual({
      ok: true,
      entry: { ...diaper, at: diaper.at + 60_000, zone: 'America/New_York' },
    });
  });

  it('ignores cells of other kinds when reading', () => {
    const bath = FULL[8];
    expect(parseEntry(bath.id, { ...entryToRow(bath), pee: true })).toEqual({
      ok: true,
      entry: bath,
    });
  });

  it("reports a row it can't read instead of patching it", () => {
    const feed = FULL[0];
    const row = entryToRow(feed);
    const { at: _missing, ...noTime } = row;
    const cases: [string, Record<string, unknown>][] = [
      [feed.id.toUpperCase(), row],
      [feed.id, { ...row, kind: 'nap' }],
      [feed.id, noTime],
      [feed.id, { ...row, segments: '[{"side":"up","start":1}]' }],
      [feed.id, { ...row, deleted: null }],
    ];
    for (const [rowId, cells] of cases) expect(parseEntry(rowId, cells)).toMatchObject({ ok: false });
  });
});

describe('what a phone may write', () => {
  const rowId = id();

  it('accepts each kind of cell holding its type, and null for an optional one', () => {
    for (const [cellId, cell] of [
      ['kind', 'feed'],
      ['at', at],
      ['deleted', true],
      ['note', ''],
      ['endAt', null],
      ['poopColor', 'red'],
      ['peeAmount', 0],
      ['sleepQuality', 'fussy'],
      ['nextSide', 'right'],
      ['nextSide', null],
      ['segments', JSON.stringify([{ side: 'left', start: at }])],
      [
        'resettles',
        JSON.stringify([
          { start: at, end: at + 600_000, helped: ['held', 'onOwn'] },
          { start: at, helped: [] },
        ]),
      ],
      ['resettles', null],
    ] as const) {
      expect(isValidCell(ENTRIES, rowId, cellId, cell), cellId).toBe(true);
    }
  });

  it('refuses other tables, uppercase ids, unknown cells, wrong types, nulls for required cells and removals', () => {
    const refused: [string, string, string, unknown][] = [
      ['settings', rowId, 'note', ''],
      [ENTRIES, rowId.toUpperCase(), 'note', ''],
      [ENTRIES, 'not-a-uuid', 'note', ''],
      [ENTRIES, rowId, 'mood', 'happy'],
      [ENTRIES, rowId, 'kind', 'nap'],
      [ENTRIES, rowId, 'at', 'yesterday'],
      [ENTRIES, rowId, 'at', -1],
      [ENTRIES, rowId, 'at', Number.NaN],
      [ENTRIES, rowId, 'deleted', 1],
      [ENTRIES, rowId, 'deleted', null],
      [ENTRIES, rowId, 'note', undefined],
      [ENTRIES, rowId, 'peeAmount', 3],
      [ENTRIES, rowId, 'poopColor', 'blue'],
      [ENTRIES, rowId, 'sleepQuality', 'great'],
      [ENTRIES, rowId, 'nextSide', 'up'],
      [ENTRIES, rowId, 'segments', 'not json'],
      [ENTRIES, rowId, 'segments', JSON.stringify([{ side: 'left', start: at, extra: 1 }])],
      [ENTRIES, rowId, 'segments', JSON.stringify({ side: 'left', start: at })],
      [ENTRIES, rowId, 'resettles', JSON.stringify([{ start: at, helped: ['sang'] }])],
      [ENTRIES, rowId, 'resettles', JSON.stringify([{ start: at }])],
      [ENTRIES, rowId, 'resettles', JSON.stringify([{ start: at, end: at - 1, helped: [] }])],
      [ENTRIES, rowId, 'resettles', JSON.stringify([{ start: at, helped: [], note: 'x' }])],
      ['entries:not-a-uuid', rowId, 'note', ''],
      [`entries:${rowId.toUpperCase()}`, rowId, 'note', ''],
      ['entriesx', rowId, 'note', ''],
      [BABIES, rowId, 'note', ''],
      [BABIES, rowId, 'sex', 'other'],
      [BABIES, rowId, 'name', undefined],
    ];
    for (const [tableId, row, cellId, cell] of refused) {
      expect(isValidCell(tableId, row, cellId, cell), `${tableId} ${row} ${cellId} ${String(cell)}`).toBe(false);
    }
  });

  it("accepts the baby's profile values and the pediatrician, and refuses anything else", () => {
    for (const [valueId, value] of [
      ['babyName', 'Wren'],
      ['babySex', 'girl'],
      ['babySex', 'boy'],
      ['babyBirthDate', '2026-10-31'],
      ['babySex', null],
      ['doctorName', 'Dr. Lee'],
      ['doctorPhone', '(555) 123-4567'],
      ['doctorPhone', null],
      ['doctorAddress', '12 Elm St\nSpringfield'],
      ['doctorAfterHours', '555-0100'],
      ['nightFrom', 20 * 60],
      ['nightUntil', null],
    ] as const) {
      expect(isValidValue(valueId, value), `${valueId} ${value}`).toBe(true);
    }
    for (const [valueId, value] of [
      ['babySex', 'other'],
      ['babyBirthDate', '2026-02-30'],
      ['babyBirthDate', '10/31/2026'],
      ['babyName', undefined],
      ['theme', 'dark'],
      ['doctorPhone', 5551234567],
    ] as const) {
      expect(isValidValue(valueId, value), `${valueId} ${value}`).toBe(false);
    }
  });

  it("accepts the same cells in a further baby's table", () => {
    const table = entriesTableOf(id());
    for (const entry of FULL) {
      for (const [cellId, cell] of Object.entries(entryToRow(entry)))
        expect(isValidCell(table, entry.id, cellId, cell)).toBe(true);
    }
  });
});

describe('more than one baby', () => {
  it('keeps the first baby in `entries` and each further baby in a table of its own', () => {
    const baby = id();
    expect(entriesTableOf(null)).toBe(ENTRIES);
    expect(babyOfTable(entriesTableOf(baby))).toBe(baby);
    expect(babyOfTable(ENTRIES)).toBeNull();
    expect(babyOfTable('settings')).toBeUndefined();
  });

  it('round-trips a baby through its row, and every cell is one a phone may write', () => {
    const baby = {
      id: id(),
      name: 'Fern',
      birthDate: '2026-10-31',
      sex: 'girl',
      createdAt: at,
      deleted: false,
    } as const;
    const row = babyToRow(baby);
    expect(parseBaby(baby.id, row)).toEqual(baby);
    for (const [cellId, cell] of Object.entries(row))
      expect(isValidCell(BABIES, baby.id, cellId, cell), cellId).toBe(true);
    expect(parseBaby(baby.id, { ...row, deleted: true })).toBeNull();
    const minimal = { id: id(), name: '', createdAt: at, deleted: false } as const;
    expect(parseBaby(minimal.id, babyToRow(minimal))).toEqual(minimal);
  });
});

describe("the household's reminders", () => {
  it('round-trips a reminder through its row, and every cell is one a phone may write', () => {
    const reminder = {
      id: id(),
      at: at + 60 * min,
      title: 'Vitamin D',
      createdAt: at,
      deleted: false,
    } as const;
    const row = reminderToRow(reminder);
    expect(parseReminder(reminder.id, row)).toEqual(reminder);
    for (const [cellId, cell] of Object.entries(row))
      expect(isValidCell(REMINDERS, reminder.id, cellId, cell), cellId).toBe(true);
    expect(parseReminder(reminder.id, { ...row, deleted: true })).toBeNull();
    expect(parseReminder(reminder.id, { ...row, title: null })).toBeNull();
  });

  it("refuses cells that aren't a reminder's", () => {
    const rowId = id();
    for (const [cellId, cell] of [
      ['note', ''],
      ['at', -1],
      ['title', null],
      ['deleted', undefined],
      ['kind', 'feed'],
    ] as const) {
      expect(isValidCell(REMINDERS, rowId, cellId, cell), `${cellId} ${String(cell)}`).toBe(false);
    }
    expect(isValidCell(REMINDERS, 'not-a-uuid', 'title', '')).toBe(false);
  });

  it("keeps a reminder in a phone's store", () => {
    const reminder = { id: id(), at, title: '', createdAt: at, deleted: false } as const;
    const store = phoneStore().setRow(REMINDERS, reminder.id, reminderToRow(reminder));
    expect(parseReminder(reminder.id, store.getRow(REMINDERS, reminder.id))).toEqual(reminder);
  });
});

describe("the household's medicines", () => {
  it('round-trips a medicine through its row, and every cell is one a phone may write', () => {
    const medicine = {
      id: id(),
      name: 'Infant Tylenol',
      dose: '2.5 mL',
      gapHours: 4,
      babyId: id(),
      finished: false,
      createdAt: at,
      deleted: false,
    } as const;
    const row = medicineToRow(medicine);
    expect(parseMedicine(medicine.id, row)).toEqual(medicine);
    for (const [cellId, cell] of Object.entries(row))
      expect(isValidCell(MEDICINES, medicine.id, cellId, cell), cellId).toBe(true);
    expect(parseMedicine(medicine.id, { ...row, deleted: true })).toBeNull();
    expect(parseMedicine(medicine.id, { ...row, name: null })).toBeNull();
    const minimal = {
      id: id(),
      name: 'Vitamin D',
      dose: '',
      createdAt: at,
      deleted: false,
    } as const;
    const minimalRow = medicineToRow(minimal);
    expect(minimalRow.gapHours).toBeNull();
    expect(parseMedicine(minimal.id, minimalRow)).toEqual(minimal);
  });

  it("refuses cells that aren't a medicine's", () => {
    const rowId = id();
    for (const [cellId, cell] of [
      ['note', ''],
      ['gapHours', -1],
      ['name', null],
      ['deleted', undefined],
      ['kind', 'medicine'],
      ['at', at],
    ] as const) {
      expect(isValidCell(MEDICINES, rowId, cellId, cell), `${cellId} ${String(cell)}`).toBe(false);
    }
    expect(isValidCell(MEDICINES, 'not-a-uuid', 'name', '')).toBe(false);
  });

  it("keeps a medicine in a phone's store", () => {
    const medicine = {
      id: id(),
      name: 'Amoxicillin',
      dose: '5 mL',
      gapHours: 12,
      createdAt: at,
      deleted: false,
    } as const;
    const store = phoneStore().setRow(MEDICINES, medicine.id, medicineToRow(medicine));
    expect(parseMedicine(medicine.id, store.getRow(MEDICINES, medicine.id))).toEqual(medicine);
  });
});

describe("the household's milestone ticks", () => {
  it('round-trips a tick through its row, and every cell is one a phone may write', () => {
    const tick = {
      id: id(),
      milestone: '6m-rolls-tummy-to-back',
      at,
      babyId: id(),
      createdAt: at,
      deleted: false,
    } as const;
    const row = milestoneTickToRow(tick);
    expect(parseMilestoneTick(tick.id, row)).toEqual(tick);
    for (const [cellId, cell] of Object.entries(row))
      expect(isValidCell(MILESTONES, tick.id, cellId, cell), cellId).toBe(true);
    expect(parseMilestoneTick(tick.id, { ...row, deleted: true })).toBeNull();
    expect(parseMilestoneTick(tick.id, { ...row, milestone: null })).toBeNull();
    expect(parseMilestoneTick(tick.id, { ...row, milestone: '' })).toBeNull();
    const first = {
      id: id(),
      milestone: '2m-smiles',
      at,
      createdAt: at,
      deleted: false,
    } as const;
    expect(milestoneTickToRow(first).babyId).toBeNull();
    expect(parseMilestoneTick(first.id, milestoneTickToRow(first))).toEqual(first);
  });

  it("refuses cells that aren't a tick's", () => {
    const rowId = id();
    for (const [cellId, cell] of [
      ['note', ''],
      ['at', -1],
      ['milestone', null],
      ['deleted', undefined],
      ['kind', 'growth'],
    ] as const) {
      expect(isValidCell(MILESTONES, rowId, cellId, cell), `${cellId} ${String(cell)}`).toBe(false);
    }
    expect(isValidCell(MILESTONES, 'not-a-uuid', 'milestone', '2m-smiles')).toBe(false);
  });

  it("keeps a tick in a phone's store", () => {
    const tick = {
      id: id(),
      milestone: '1y-pulls-up-to-stand',
      at,
      createdAt: at,
      deleted: false,
    } as const;
    const store = phoneStore().setRow(MILESTONES, tick.id, milestoneTickToRow(tick));
    expect(parseMilestoneTick(tick.id, store.getRow(MILESTONES, tick.id))).toEqual(tick);
  });
});

describe("the household's freezer stash", () => {
  it('round-trips a bag through its row, and every cell is one a phone may write', () => {
    const bag = {
      id: id(),
      amountML: 120,
      pumpedAt: at,
      pumpId: id(),
      out: 'used',
      outAt: at + 1000,
      createdAt: at,
      deleted: false,
    } as const;
    const row = milkBagToRow(bag);
    expect(parseMilkBag(bag.id, row)).toEqual(bag);
    for (const [cellId, cell] of Object.entries(row))
      expect(isValidCell(MILK_BAGS, bag.id, cellId, cell), cellId).toBe(true);
    expect(parseMilkBag(bag.id, { ...row, deleted: true })).toBeNull();
    expect(parseMilkBag(bag.id, { ...row, amountML: null })).toBeNull();
    const inFreezer = {
      id: id(),
      amountML: 90,
      pumpedAt: at,
      createdAt: at,
      deleted: false,
    } as const;
    const inRow = milkBagToRow(inFreezer);
    expect(inRow.out).toBeNull();
    expect(parseMilkBag(inFreezer.id, inRow)).toEqual(inFreezer);
  });

  it("refuses cells that aren't a bag's", () => {
    const rowId = id();
    for (const [cellId, cell] of [
      ['note', ''],
      ['amountML', -1],
      ['out', 'eaten'],
      ['pumpedAt', null],
      ['deleted', undefined],
      ['kind', 'pump'],
    ] as const) {
      expect(isValidCell(MILK_BAGS, rowId, cellId, cell), `${cellId} ${String(cell)}`).toBe(false);
    }
  });

  it("keeps a bag in a phone's store", () => {
    const bag = {
      id: id(),
      amountML: 150,
      pumpedAt: at,
      out: 'thrownOut',
      outAt: at,
      createdAt: at,
      deleted: false,
    } as const;
    const store = phoneStore().setRow(MILK_BAGS, bag.id, milkBagToRow(bag));
    expect(parseMilkBag(bag.id, store.getRow(MILK_BAGS, bag.id))).toEqual(bag);
  });
});

describe('notes for whole days', () => {
  it('gives a baby and day the same lowercase UUID on every phone, and another day another', () => {
    const first = dayNoteId(null, '2026-12-13');
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(dayNoteId(null, '2026-12-13')).toBe(first);
    expect(dayNoteId(null, '2026-12-14')).not.toBe(first);
    const baby = id();
    expect(dayNoteId(baby, '2026-12-13')).not.toBe(first);
    expect(dayNoteId(baby, '2026-12-13')).toBe(dayNoteId(baby, '2026-12-13'));
  });

  it('round-trips a note through its row, and every cell is one a phone may write', () => {
    const note = {
      id: dayNoteId(null, '2026-12-13'),
      day: '2026-12-13',
      text: 'First laugh',
      createdAt: at,
      deleted: false,
    };
    const row = dayNoteToRow(note);
    expect(row.babyId).toBeNull();
    expect(parseDayNote(note.id, row)).toEqual(note);
    for (const [cellId, cell] of Object.entries(row))
      expect(isValidCell(DAY_NOTES, note.id, cellId, cell), cellId).toBe(true);
    expect(parseDayNote(note.id, { ...row, deleted: true })).toBeNull();
    expect(parseDayNote(note.id, { ...row, text: '  ' })).toBeNull();
    const store = phoneStore().setRow(DAY_NOTES, note.id, row);
    expect(parseDayNote(note.id, store.getRow(DAY_NOTES, note.id))).toEqual(note);
  });

  it("refuses cells that aren't a day note's", () => {
    const rowId = dayNoteId(null, '2026-12-13');
    for (const [cellId, cell] of [
      ['day', '2026-12-32'],
      ['text', null],
      ['kind', 'other'],
      ['deleted', undefined],
    ] as const) {
      expect(isValidCell(DAY_NOTES, rowId, cellId, cell), `${cellId} ${String(cell)}`).toBe(false);
    }
  });
});
