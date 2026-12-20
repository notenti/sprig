// Settings › Your data: taking it out (the shown baby's entries as a CSV file, or the whole log as a Sprig file) and
// bringing it back in (a Sprig file, or another baby tracker's export: bring.tsx). Bringing in only adds what this phone
// is missing. The doctor report is on the Doctor page.
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Share from 'expo-sharing';
import { Alert } from 'react-native';
import { currentBaby } from '../../data/babies';
import { restoreBackup } from '../../data/backup';
import { toCSV } from '../../data/csv';
import { dayNotes } from '../../data/dayNotes';
import { tickedList, tickedMilestones } from '../../data/milestones';
import { milkBags } from '../../data/milkBags';
import { entries } from '../../data/log';
import { SettingsGroup, SettingsPage, SettingsRow } from '../../features/settings/Page';
import { shareBackup } from '../../features/settings/shareBackup';

export default function DataSettings() {
  return (
    <SettingsPage title="Your data" grouped>
      <SettingsGroup
        first
        label="Export"
        footer="The spreadsheet is for you and can’t be imported. The Sprig file holds every entry of every baby, so a lost or replaced phone isn’t a lost log: keep it in iCloud Drive, Google Drive or your email. The report for your pediatrician is on Doctor, in the menu."
      >
        <SettingsRow glyph="share" title="Spreadsheet (CSV)" action onPress={exportCSV} />
        <SettingsRow glyph="share" title="Everything (Sprig file)" action onPress={shareBackup} />
      </SettingsGroup>
      <SettingsGroup
        label="Import"
        footer="Adds what this phone is missing. Nothing already here is changed or removed."
      >
        <SettingsRow glyph="import" title="From a Sprig file" action onPress={restore} />
        <SettingsRow
          glyph="import"
          title="From another app"
          value="Huckleberry"
          onPress={() => router.push('/settings/bring')}
        />
      </SettingsGroup>
    </SettingsPage>
  );
}

/** Every entry of the shown baby as a CSV file, through the share sheet. */
async function exportCSV() {
  try {
    const name = currentBaby()
      .name.replace(/[^\p{L}\p{N}]+/gu, '-')
      .toLowerCase();
    const file = new File(Paths.cache, name ? `sprig-${name}.csv` : 'sprig-export.csv');
    if (file.exists) file.delete();
    file.create();
    await file.write(toCSV(entries(), tickedList(tickedMilestones()), milkBags(), shownDayNotes()));
    await Share.shareAsync(file.uri, {
      mimeType: 'text/csv',
      dialogTitle: 'Sprig export',
      UTI: 'public.comma-separated-values-text',
    });
  } catch (error) {
    Alert.alert('Couldn’t export', String(error));
  }
}

/** The shown baby's day notes, oldest first: the CSV holds that baby's log. */
const shownDayNotes = () => [...dayNotes().values()];

/** Picks a backup file and, after asking, adds what this phone is missing. */
async function restore() {
  try {
    const picked = await File.pickFileAsync({ mimeTypes: '*/*' });
    if (picked.canceled) return;
    const text = await picked.result.text();
    Alert.alert(
      'Import this Sprig file?',
      'Adds the entries this phone doesn’t have. Nothing already here is changed or deleted. If you share with a partner, they get them too.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Import', onPress: () => finish(restoreBackup(text)) },
      ],
    );
  } catch (error) {
    Alert.alert('Couldn’t open the file', String(error));
  }
}

function finish(r: ReturnType<typeof restoreBackup>) {
  if (!r.ok) {
    return Alert.alert(
      r.problem === 'newer_version' ? 'Made by a newer Sprig' : 'That isn’t a Sprig backup',
      r.problem === 'newer_version'
        ? 'Update Sprig, then try again.'
        : 'Pick a file made by Settings › Your data › Everything.',
    );
  }
  const parts = [
    r.added === 1 ? 'Added 1 entry.' : `Added ${r.added} entries.`,
    r.alreadyHere > 0 && `${r.alreadyHere} ${r.alreadyHere === 1 ? 'was' : 'were'} already here.`,
    r.skipped > 0 &&
      `${r.skipped} ${r.skipped === 1 ? 'line' : 'lines'} couldn’t be read and ${r.skipped === 1 ? 'was' : 'were'} left out.`,
  ].filter(Boolean);
  Alert.alert('Imported', parts.join(' '));
}
