// Settings › Export: a PDF report for the pediatrician, a backup of the whole log (and restoring one), or the
// shown baby's entries as a CSV file for a spreadsheet.
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Share from 'expo-sharing';
import { Alert } from 'react-native';
import { currentBaby } from '../../data/babies';
import { makeBackup, restoreBackup } from '../../data/backup';
import { toCSV } from '../../data/csv';
import { entries } from '../../data/log';
import { Section, SettingsPage, SettingsRow } from '../../features/settings/Page';

export default function ExportSettings() {
  return (
    <SettingsPage title="Export">
      <Section footer="A PDF report for your pediatrician.">
        <SettingsRow glyph="report" title="Doctor report (PDF)" value="7 to 90 days" onPress={() => router.push('/report')} last />
      </Section>
      <Section
        title="Backup"
        footer="A backup file holds every entry of every baby, so a lost or replaced phone isn’t a lost log. Keep it in iCloud Drive, Google Drive or your email. Restoring adds what’s missing and never changes what’s already here."
      >
        <SettingsRow glyph="share" title="Back up the log" action onPress={backUp} />
        <SettingsRow glyph="import" title="Restore from a backup" action onPress={restore} last />
      </Section>
      <Section footer="The shown baby’s entries as a spreadsheet file. It can’t be restored; use a backup for that.">
        <SettingsRow glyph="share" title="Export CSV" action onPress={exportCSV} last />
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
    Alert.alert('Restore this backup?', "Adds the entries this phone doesn’t have. Nothing already here is changed or deleted. If you share your log, your partner gets them too.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Restore', onPress: () => finish(restoreBackup(text)) },
    ]);
  } catch (error) {
    Alert.alert("Couldn't open the file", String(error));
  }
}

function finish(r: ReturnType<typeof restoreBackup>) {
  if (!r.ok) {
    return Alert.alert(
      r.problem === 'newer_version' ? 'Made by a newer Sprig' : 'That isn’t a Sprig backup',
      r.problem === 'newer_version' ? 'Update Sprig, then try again.' : 'Pick a file made by Back up the log.',
    );
  }
  const parts = [
    r.added === 1 ? 'Added 1 entry.' : `Added ${r.added} entries.`,
    r.alreadyHere > 0 && `${r.alreadyHere} ${r.alreadyHere === 1 ? 'was' : 'were'} already here.`,
    r.skipped > 0 && `${r.skipped} ${r.skipped === 1 ? 'line' : 'lines'} couldn't be read and ${r.skipped === 1 ? 'was' : 'were'} left out.`,
  ].filter(Boolean);
  Alert.alert('Restored', parts.join(' '));
}

/** Every entry of the shown baby as a CSV file, through the share sheet. */
async function exportCSV() {
  try {
    const name = currentBaby().name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase();
    const file = new File(Paths.cache, name ? `sprig-${name}.csv` : 'sprig-export.csv');
    if (file.exists) file.delete();
    file.create();
    file.write(toCSV(entries()));
    await Share.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Sprig export', UTI: 'public.comma-separated-values-text' });
  } catch (error) {
    Alert.alert("Couldn't export", String(error));
  }
}
