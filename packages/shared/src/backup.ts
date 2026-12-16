// The backup file: the whole log as JSON Lines, one JSON object per line, so a damaged line costs one row and
// not the file, and a log of tens of thousands of entries streams instead of loading as one value.
//
//   {"format":"sprig-log","version":1,"exportedAt":"2026-12-11T09:00:00.000Z"}      <- line 1, the header
//   {"table":"entries","id":"<uuid>","cells":{"kind":"feed","at":1765…,"segments":"[…]",…}}
//   {"table":"entries:<baby uuid>","id":"<uuid>","cells":{…}}                        <- a further baby's entry
//   {"table":"babies","id":"<baby uuid>","cells":{"name":"…","createdAt":…,…}}
//   {"table":"milestones","id":"<uuid>","cells":{"milestone":"6m-laughs","at":1765…,…}}   <- a milestone ticked off
//   {"value":"babyName","v":"…"}                                                      <- the first baby's profile
//
// The lines are the store's own rows, cell for cell, exactly as they sync (including soft-deleted entries), so a
// backup loses nothing and restoring one is the same as a partner's phone sending those rows. Nothing here is a
// migration: a new cell is just another key, and an old reader skips the cells it doesn't know.
import {
  babyOfTable,
  BABIES,
  isEntryId,
  isValidCell,
  isValidValue,
  MILESTONES,
  MILK_BAGS,
  DAY_NOTES,
  parseDayNote,
  parseEntry,
  parseMilestoneTick,
  parseMilkBag,
} from './entries.ts';

export const BACKUP_FORMAT = 'sprig-log';
/** Raise it only for a change an older reader can't skip over. Adding a cell or a kind isn't one. */
export const BACKUP_VERSION = 1;

export type Cells = Record<string, string | number | boolean | null>;
export type BackupTables = Record<string, Record<string, Cells>>;
export type BackupValues = Record<string, string | number | boolean | null>;

/**
 * Whether a table is one the log keeps: `entries`, `entries:<baby>`, `babies`, `milestones` or the freezer stash
 * (`milkBags`) and the day notes (`dayNotes`). An older reader skips `milestones`, `milkBags` and `dayNotes`.
 */
const isLogTable = (tableId: string) =>
  tableId === BABIES ||
  tableId === MILESTONES ||
  tableId === MILK_BAGS ||
  tableId === DAY_NOTES ||
  babyOfTable(tableId) !== undefined;

/** The file's text for a store's tables and values. Only the log's own tables and valid cells are written. */
export function encodeBackup(tables: BackupTables, values: BackupValues, exportedAt: Date): string {
  const lines = [
    JSON.stringify({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: exportedAt.toISOString(),
    }),
  ];
  for (const [table, rows] of Object.entries(tables)) {
    if (!isLogTable(table)) continue;
    for (const [id, row] of Object.entries(rows)) {
      if (!isEntryId(id)) continue;
      const cells: Cells = {};
      for (const [cell, value] of Object.entries(row)) if (isValidCell(table, id, cell, value)) cells[cell] = value;
      if (Object.keys(cells).length > 0) lines.push(JSON.stringify({ table, id, cells }));
    }
  }
  for (const [value, v] of Object.entries(values)) if (isValidValue(value, v)) lines.push(JSON.stringify({ value, v }));
  return lines.join('\n') + '\n';
}

export type DecodedBackup =
  | {
      ok: true;
      tables: BackupTables;
      values: BackupValues;
      rows: number;
      skipped: number;
      exportedAt: string | null;
    }
  | { ok: false; problem: 'not_a_backup' | 'newer_version' };

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * Reads a backup's text. A line that can't be read, or a row that wouldn't be a whole valid entry, is skipped and
 * counted, never patched up; cells this build doesn't know are dropped from their row. Whether anything is written
 * is the caller's business: this only says what the file holds.
 */
export function decodeBackup(text: string): DecodedBackup {
  const lines = text.split(/\r?\n/);
  let first = 0;
  while (first < lines.length && lines[first].trim() === '') first++;
  let header: unknown;
  try {
    header = JSON.parse(lines[first] ?? '');
  } catch {
    return { ok: false, problem: 'not_a_backup' };
  }
  if (!isObject(header) || header.format !== BACKUP_FORMAT || typeof header.version !== 'number')
    return { ok: false, problem: 'not_a_backup' };
  if (header.version > BACKUP_VERSION) return { ok: false, problem: 'newer_version' };

  const tables: BackupTables = {};
  const values: BackupValues = {};
  let rows = 0;
  let skipped = 0;
  for (const line of lines.slice(first + 1)) {
    if (line.trim() === '') continue;
    let item: unknown;
    try {
      item = JSON.parse(line);
    } catch {
      skipped++;
      continue;
    }
    if (!isObject(item)) {
      skipped++;
    } else if (typeof item.value === 'string') {
      if (isValidValue(item.value, item.v)) values[item.value] = item.v as BackupValues[string];
      else skipped++;
    } else if (
      typeof item.table === 'string' &&
      typeof item.id === 'string' &&
      isObject(item.cells) &&
      isLogTable(item.table)
    ) {
      const cells: Cells = {};
      for (const [cell, value] of Object.entries(item.cells))
        if (isValidCell(item.table, item.id, cell, value)) cells[cell] = value as Cells[string];
      // A row is written whole or not at all: an entry that doesn't parse, or a baby missing what it needs, is left out.
      const whole =
        item.table === BABIES
          ? ['name', 'createdAt', 'deleted'].every((c) => cells[c] !== undefined && cells[c] !== null)
          : item.table === MILESTONES
            ? parseMilestoneTick(item.id, { ...cells, deleted: false }) !== null
            : item.table === MILK_BAGS
              ? parseMilkBag(item.id, { ...cells, deleted: false }) !== null
              : item.table === DAY_NOTES
                ? parseDayNote(item.id, { ...cells, deleted: false }) !== null
                : parseEntry(item.id, cells).ok;
      if (!whole) {
        skipped++;
        continue;
      }
      (tables[item.table] ??= {})[item.id] = cells;
      rows++;
    } else {
      skipped++;
    }
  }
  return {
    ok: true,
    tables,
    values,
    rows,
    skipped,
    exportedAt: typeof header.exportedAt === 'string' ? header.exportedAt : null,
  };
}
