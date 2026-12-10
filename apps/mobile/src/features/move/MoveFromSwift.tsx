// Settings › Move from the old app: imports the Swift app's full export (History › More › Export
// for the new app) into this log, and into the household if this phone shares one.
//
// It reads the whole file first and refuses it whole if anything doesn't fit (@sprig/shared's
// readSwiftExport), asks with the counts, adds only entries this log doesn't have, then reads every
// added row back and checks it against the file before saying it's done.
import { entryToRow, readSwiftExport, type Entry, type Kind, type SwiftExport } from '@sprig/shared';
import { File } from 'expo-file-system';
import { Alert } from 'react-native';
import { KIND_TITLES } from '../../data/describe';
import { TABLE } from '../../data/schema';
import { store } from '../../data/store';
import * as Tracker from '../../data/tracker';
import { ButtonLabel, LineButton } from '../../ui/components';

const TITLES: Record<Kind, string> = { feed: 'Nursing', diaper: 'Diaper', ...KIND_TITLES };

/** "Nursing: 373" and so on, a line per kind, most first. */
function countsOf(list: readonly Entry[]) {
  const counts = new Map<Kind, number>();
  for (const e of list) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([kind, n]) => `${TITLES[kind]}: ${n}`)
    .join('\n');
}

export function MoveFromSwift() {
  return (
    <LineButton onPress={() => pick().catch((e) => Alert.alert('Couldn’t import', String(e)))}>
      <ButtonLabel title="Import from the old app" glyph="import" center />
    </LineButton>
  );
}

async function pick() {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain', '*/*'] });
  if (picked.canceled) return;
  const read = readSwiftExport(await picked.result.text());
  if (!read.ok) {
    Alert.alert('This file can’t be imported', `Nothing was changed.\n\n${read.problems.slice(0, 6).join('\n')}`);
    return;
  }
  const { file } = read;
  const fresh = file.entries.filter((e) => !store.hasRow(TABLE, e.id));
  const already = file.entries.length - fresh.length;
  if (fresh.length === 0) {
    Alert.alert('Nothing to import', `All ${already} entries in this file are already in this log.`);
    return;
  }
  Alert.alert(
    `Import ${fresh.length} entries?`,
    [countsOf(fresh), already > 0 ? `${already} already in this log are skipped.` : ''].filter(Boolean).join('\n\n'),
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Import', onPress: () => run(file) },
    ],
  );
}

function run(file: SwiftExport) {
  const added = new Set(Tracker.importEntries(file.entries, file.baby));
  const wrong = file.entries.filter((e) => added.has(e.id) && !storedAsIs(e));
  if (wrong.length > 0) {
    Alert.alert('The import didn’t check out', `${wrong.length} imported entries don’t match the file. Keep the file and the old app as they are, and don’t delete either.`);
    return;
  }
  const skipped = file.entries.length - added.size;
  Alert.alert(
    `Imported ${added.size} entries`,
    [countsOf(file.entries.filter((e) => added.has(e.id))), skipped > 0 ? `${skipped} were already here and were left as they are.` : '']
      .filter(Boolean)
      .join('\n\n'),
  );
}

/** Whether the row now in the store holds exactly what the file said. */
function storedAsIs(e: Entry): boolean {
  const row = store.getRow(TABLE, e.id);
  return Object.entries(entryToRow(e)).every(([cell, value]) => (row[cell] ?? null) === value);
}
