import { readFileSync } from 'node:fs';
import { createMergeableStore } from 'tinybase';
import { describe, expect, it } from 'vite-plus/test';
import {
  isEntryId,
  parseCSV,
  parseEntry,
  readHuckleberry,
  readWeight,
  skippedSummary,
  stableId,
  entryToRow,
  type Entry,
} from '../src/index.ts';

// Anonymized rows in the layout of a real Huckleberry export. Times are read as UTC here so the test runs anywhere.
const text = readFileSync(new URL('./fixtures/huckleberry.csv', import.meta.url), 'utf8');
const utc = (y: number, mo: number, d: number, h: number, mi: number) => Date.UTC(y, mo - 1, d, h, mi);
const read = readHuckleberry(text, utc);
if (!read.ok) throw new Error('fixture not read');
const at = (line: number): Entry => {
  const row = read.rows.find((r) => r.line === line);
  if (!row) throw new Error(`no entry from line ${line}`);
  return row.entry;
};
const MIN = 60_000;

describe('Huckleberry import', () => {
  it("refuses a file without Huckleberry's columns", () => {
    expect(readHuckleberry('Date,Kind\n2026-01-01,feed\n').ok).toBe(false);
    expect(readHuckleberry('').ok).toBe(false);
  });

  it('makes every entry a whole, valid row with a stable UUID', () => {
    for (const { entry } of read.rows) {
      expect(isEntryId(entry.id)).toBe(true);
      expect(parseEntry(entry.id, entryToRow(entry)).ok).toBe(true);
    }
    const again = readHuckleberry(text, utc);
    expect(again.ok && again.rows.map((r) => r.entry.id)).toEqual(read.rows.map((r) => r.entry.id));
    expect(new Set(read.rows.map((r) => r.entry.id)).size).toBe(read.rows.length);
  });

  it('adds nothing the second time: every row is found by its id', () => {
    const store = createMergeableStore();
    const add = () => {
      const again = readHuckleberry(text, utc);
      let added = 0;
      for (const { entry } of again.ok ? again.rows : []) {
        if (store.hasRow('entries', entry.id)) continue;
        store.setPartialRow('entries', entry.id, entryToRow(entry));
        added++;
      }
      return added;
    };
    expect(add()).toBe(read.rows.length);
    expect(add()).toBe(0);
  });

  it("lays a breast feed's sides end to end, in the order the export lists them", () => {
    const f = at(2);
    const start = utc(2026, 3, 2, 19, 5);
    expect(f).toMatchObject({ kind: 'feed', at: start, endAt: utc(2026, 3, 2, 19, 30) });
    expect(f.kind === 'feed' && f.segments).toEqual([
      { side: 'right', start, end: start + 15 * MIN },
      { side: 'left', start: start + 15 * MIN, end: start + 24 * MIN },
    ]);
    expect(at(3).kind === 'feed' && at(3)).toMatchObject({ segments: [{ side: 'right' }] });
    expect(at(4)).toMatchObject({
      kind: 'feed',
      note: 'Fussy\nthen settled',
      loggedByName: 'Sam',
      segments: [{ side: 'left' }],
    });
    expect(at(2)).not.toHaveProperty('loggedByName');
  });

  it('reads bottles as bottles, in mL', () => {
    expect(at(5)).toMatchObject({ kind: 'bottle', contents: 'breastMilk', amountML: 59.1 });
    expect(at(6)).toMatchObject({ kind: 'bottle', contents: 'formula', amountML: 60 });
  });

  it("reads a diaper's kind, sizes, color and consistency, and keeps what Sprig can't hold in the note", () => {
    expect(at(9)).toMatchObject({
      kind: 'diaper',
      pee: true,
      poop: true,
      peeAmount: 1,
      poopAmount: 2,
      poopColor: 'yellow',
      poopConsistency: 'loose',
    });
    expect(at(10)).toMatchObject({ kind: 'diaper', pee: true, poop: false, peeAmount: 0 });
    expect(at(11)).toMatchObject({
      kind: 'diaper',
      pee: false,
      poop: true,
      note: '+blowout\nColor: orange\nConsistency: Pasty',
    });
    expect(at(13)).toMatchObject({ kind: 'diaper', pee: false, poop: false });
  });

  it("reads pumping per side in mL, and timed things' lengths", () => {
    expect(at(14)).toMatchObject({
      kind: 'pump',
      leftML: 29.6,
      rightML: 44.4,
      durationSeconds: 1200,
    });
    expect(at(15)).toMatchObject({ kind: 'pump', leftML: 5 });
    expect(at(15)).not.toHaveProperty('rightML', expect.anything());
    expect(at(16)).toMatchObject({ kind: 'bath' });
    expect(at(17)).toMatchObject({ kind: 'tummyTime', durationSeconds: 120 });
    expect(at(20)).toMatchObject({ kind: 'sleep', durationSeconds: 70 * 60 });
  });

  it('reads 7.44lbs.oz as 7 lb 4.4 oz', () => {
    expect(readWeight('7.44lbs.oz')).toEqual({
      kg: expect.closeTo(3.3, 2),
      reading: '7 lb 4.4 oz',
    });
    expect(readWeight('7.125lbs.oz')?.reading).toBe('7 lb 12.5 oz');
    expect(readWeight('7.5lbs')?.reading).toBe('7.5 lb');
    expect(readWeight('3.3kg')?.kg).toBe(3.3);
    expect(readWeight('7.170lbs.oz')).toBeNull();
    expect(at(19)).toMatchObject({ kind: 'growth', weightKG: 3.3 });
    expect(read.rows.find((r) => r.line === 19)?.readAs).toEqual({
      text: '7.44lbs.oz',
      reading: '7 lb 4.4 oz',
    });
  });

  it('says what it left out and why, never starting a timer', () => {
    const reasons = Object.fromEntries(read.skipped.map((s) => [s.line, s.reason]));
    expect(reasons).toEqual({
      7: 'A breast feed with no time on either side',
      8: 'A bottle with no amount',
      12: 'A copy of line 11',
      18: 'Tummy time with no end or length',
      21: 'Huckleberry’s Solids entries aren’t read yet',
      22: 'Its time couldn’t be read',
    });
    expect(read.rows.length + read.skipped.length).toBe(21);
    expect(skippedSummary(read.skipped)[0]).toEqual({ reason: expect.any(String), count: 1 });
  });

  it('parses quoted CSV fields with commas, quotes and line breaks', () => {
    expect(parseCSV('a,"b, c","say ""hi""","x\ny"\r\n1,2,3,4')).toEqual([
      ['a', 'b, c', 'say "hi"', 'x\ny'],
      ['1', '2', '3', '4'],
    ]);
    expect(stableId('x')).toBe(stableId('x'));
    expect(stableId('x')).not.toBe(stableId('y'));
  });
});
