// Settings › Export and import: a PDF report for the pediatrician, the shown baby's entries as a CSV file, or the
// whole log as a Sprig file; and restoring from a Sprig file.
import { Section } from '../../ui/components';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Share from 'expo-sharing';
import { Alert } from 'react-native';
import { currentBaby } from '../../data/babies';
import { makeBackup, restoreBackup } from '../../data/backup';
import { holdImport, previewHuckleberry } from '../../data/importing';
import { toCSV } from '../../data/csv';
import { tickedList, tickedMilestones } from '../../data/milestones';
import { milkBags } from '../../data/milkBags';
import { entries } from '../../data/log';
import { SettingsPage, SettingsRow } from '../../features/settings/Page';

export default function ExportSettings() {
  return (
    <SettingsPage title="Export and import">
      <Section
        title="Export"
        footer="The report is for your pediatrician and the spreadsheet is for you; neither can be imported. The Sprig file holds every entry of every baby, so a lost or replaced phone isn’t a lost log: keep it in iCloud Drive, Google Drive or your email."
      >
        <SettingsRow glyph="report" title="Doctor report (PDF)" value="7 to 90 days" onPress={() => router.push('/report')} />
        <SettingsRow glyph="share" title="Spreadsheet (CSV)" action onPress={exportCSV} />
        <SettingsRow glyph="share" title="Everything (Sprig file)" action onPress={backUp} last />
      </Section>
      <Section
        title="Import"
        footer="Adds what this phone is missing from a Sprig file, or a Huckleberry export (its CSV file) after showing what it would add. Nothing already here is changed or removed."
      >
        <SettingsRow glyph="import" title="From a Sprig file" action onPress={restore} />
        <SettingsRow glyph="import" title="From Huckleberry" action onPress={importHuckleberry} last />
      </Section>
    </SettingsPage>
  );
}

const stamp = () => new Date().toISOString().slice(0, 10);

/** The whole log as a backup file, through the share sheet. */
async function backUp() {
  try {
    const file = new File(Paths.cache, `sprig-backup-${stamp()}.jsonl`);
    if (file.exists) file.delete();
    file.create();
    file.write(makeBackup());
    await Share.shareAsync(file.uri, { mimeType: 'application/x-ndjson', dialogTitle: 'Sprig backup', UTI: 'public.json' });
  } catch (error) {
    Alert.alert("Couldn't back up", String(error));
  }
}

/** Picks a backup file and, after asking, adds what this phone is missing. */
async function restore() {
  try {
    const picked = await File.pickFileAsync({ mimeTypes: '*/*' });
    if (picked.canceled) return;
    const text = await picked.result.text();
    Alert.alert('Import this Sprig file?', "Adds the entries this phone doesn’t have. Nothing already here is changed or deleted. If you share with a partner, they get them too.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Import', onPress: () => finish(restoreBackup(text)) },
    ]);
  } catch (error) {
    Alert.alert("Couldn't open the file", String(error));
  }
}

/** Picks a Huckleberry export and opens its preview; nothing is written until Import there. */
export async function importHuckleberry() {
  try {
    const picked = await File.pickFileAsync({ mimeTypes: '*/*' });
    if (picked.canceled) return;
    const text = await picked.result.text();
    if (!previewHuckleberry(text)) {
      return Alert.alert('That isn’t a Huckleberry export', 'In Huckleberry, export your data as a CSV file, then pick that file here.');
    }
    holdImport(text);
    router.push('/settings/import');
  } catch (error) {
    Alert.alert("Couldn't open the file", String(error));
  }
}

function finish(r: ReturnType<typeof restoreBackup>) {
  if (!r.ok) {
    return Alert.alert(
      r.problem === 'newer_version' ? 'Made by a newer Sprig' : 'That isn’t a Sprig backup',
      r.problem === 'newer_version' ? 'Update Sprig, then try again.' : 'Pick a file made by Export › Everything.',
    );
  }
  const parts = [
    r.added === 1 ? 'Added 1 entry.' : `Added ${r.added} entries.`,
    r.alreadyHere > 0 && `${r.alreadyHere} ${r.alreadyHere === 1 ? 'was' : 'were'} already here.`,
    r.skipped > 0 && `${r.skipped} ${r.skipped === 1 ? 'line' : 'lines'} couldn't be read and ${r.skipped === 1 ? 'was' : 'were'} left out.`,
  ].filter(Boolean);
  Alert.alert('Imported', parts.join(' '));
}

/** Every entry of the shown baby as a CSV file, through the share sheet. */
async function exportCSV() {
  try {
    const name = currentBaby().name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase();
    const file = new File(Paths.cache, name ? `sprig-${name}.csv` : 'sprig-export.csv');
    if (file.exists) file.delete();
    file.create();
    file.write(toCSV(entries(), tickedList(tickedMilestones()), milkBags()));
    await Share.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Sprig export', UTI: 'public.comma-separated-values-text' });
  } catch (error) {
    Alert.alert("Couldn't export", String(error));
  }
}
