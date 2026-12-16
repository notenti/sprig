// Settings › Export: the shown baby's entries as a CSV file, or the whole log as a Sprig file. Bringing one back is
// Settings › Import (restore.tsx); the doctor report is on the Doctor page.
import { Section } from '../../ui/components';
import { File, Paths } from 'expo-file-system';
import * as Share from 'expo-sharing';
import { Alert } from 'react-native';
import { currentBaby } from '../../data/babies';
import { toCSV } from '../../data/csv';
import { tickedList, tickedMilestones } from '../../data/milestones';
import { dayNotes } from '../../data/dayNotes';
import { milkBags } from '../../data/milkBags';
import { entries } from '../../data/log';
import { SettingsPage, SettingsRow } from '../../features/settings/Page';
import { shareBackup } from '../../features/settings/shareBackup';

export default function ExportSettings() {
  return (
    <SettingsPage title="Export">
      <Section footer="The spreadsheet is for you and can’t be imported. The Sprig file holds every entry of every baby, so a lost or replaced phone isn’t a lost log: keep it in iCloud Drive, Google Drive or your email. The report for your pediatrician is on Doctor, in the menu.">
        <SettingsRow glyph="share" title="Spreadsheet (CSV)" action onPress={exportCSV} />
        <SettingsRow glyph="share" title="Everything (Sprig file)" action onPress={shareBackup} last />
      </Section>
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
    Alert.alert("Couldn't export", String(error));
  }
}

/** The shown baby's day notes, oldest first: the CSV holds that baby's log. */
const shownDayNotes = () => [...dayNotes().values()];
