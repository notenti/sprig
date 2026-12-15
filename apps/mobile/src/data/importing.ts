// Importing another app's export (@sprig/shared huckleberry.ts reads the file). Nothing is written until the parent
// has seen the preview and tapped Import. Like restoring a Sprig file, an import only adds: an entry already here
// (the same row from an earlier import, or one of the same kind logged in Sprig in the same minute) is left alone,
// so importing the same file twice adds nothing the second time.
import * as Shared from '@sprig/shared';
import { entries, entriesTable } from './log';
import { parseEntry, type Entry, type EntryKind, type Row } from './schema';
import { store } from './store';
import { importEntries } from './tracker';

export type ImportPreview = {
  /** What would be added, newest first, with the rows to write. */
  add: { entry: Entry; row: Row }[];
  /** Entries in the file that are already here. */
  alreadyHere: number;
  skipped: { reason: string; count: number }[];
  skippedRows: number;
  /** How the file's weights were read, once per distinct text: "7.44lbs.oz" as "7 lb 4.4 oz". */
  readings: { text: string; reading: string }[];
  /** The first and last time in the file, of the entries read. */
  from: number | null;
  to: number | null;
  /** The table the preview was made against: the baby shown when the file was picked. */
  table: string;
};

const minute = (at: number) => Math.floor(at / 60_000);

/** What importing a Huckleberry export would do, or null when the file isn't one. Writes nothing. */
export function previewHuckleberry(text: string): ImportPreview | null {
  const read = Shared.readHuckleberry(text);
  if (!read.ok) return null;
  const table = entriesTable();
  const here = new Set(entries().map((e) => `${e.kind} ${minute(e.at)}`));
  const add: ImportPreview['add'] = [];
  const readings = new Map<string, string>();
  let alreadyHere = 0;
  let from: number | null = null;
  let to: number | null = null;
  for (const { entry, readAs } of read.rows) {
    from = Math.min(from ?? entry.at, entry.at);
    to = Math.max(to ?? entry.at, entry.at);
    if (readAs) readings.set(readAs.text, readAs.reading);
    if (store.hasRow(table, entry.id) || here.has(`${entry.kind} ${minute(entry.at)}`)) {
      alreadyHere++;
      continue;
    }
    // Who logged it in Huckleberry, as a name: entryToRow leaves who logged an entry out.
    const row = {
      ...Shared.entryToRow(entry),
      ...(entry.loggedByName ? { loggedByName: entry.loggedByName } : {}),
    } as Row;
    const shown = parseEntry(entry.id, row);
    if (shown) add.push({ entry: shown, row });
  }
  add.sort((a, b) => b.entry.at - a.entry.at);
  return {
    add,
    alreadyHere,
    skipped: Shared.skippedSummary(read.skipped),
    skippedRows: read.skipped.length,
    readings: [...readings].map(([t, reading]) => ({ text: t, reading })),
    from,
    to,
    table,
  };
}

/** Writes a preview's entries to the baby it was made for. Returns how many were added. */
export function runImport(preview: ImportPreview): number {
  return importEntries(
    preview.table,
    preview.add.map((a) => ({ id: a.entry.id, row: a.row })),
  );
}

/** Counts of what would be added, by kind, in History's order. */
export function countsByKind(
  add: ImportPreview['add'],
  order: readonly EntryKind[],
): { kind: EntryKind; count: number; sample: Entry }[] {
  const by = new Map<EntryKind, { count: number; sample: Entry }>();
  for (const { entry } of add) {
    const seen = by.get(entry.kind);
    if (seen) seen.count++;
    else by.set(entry.kind, { count: 1, sample: entry });
  }
  return order.filter((k) => by.has(k)).map((kind) => ({ kind, ...by.get(kind)! }));
}

// The file picked, held while its preview is open (a file of thousands of rows is too big for a route param).
let pending: { source: 'huckleberry'; text: string } | null = null;
export const holdImport = (text: string) => (pending = { source: 'huckleberry', text });
export const heldImport = () => pending;
export const dropImport = () => (pending = null);
