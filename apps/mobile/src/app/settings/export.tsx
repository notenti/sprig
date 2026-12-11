// Settings › Export: a PDF report for the pediatrician, or every entry as a CSV file.
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Share from 'expo-sharing';
import { Alert } from 'react-native';
import { currentBaby } from '../../data/babies';
import { toCSV } from '../../data/csv';
import { entries } from '../../data/log';
import { Section, SettingsPage, SettingsRow } from '../../features/settings/Page';

export default function ExportSettings() {
  return (
    <SettingsPage title="Export">
      <Section footer="A PDF report for your pediatrician, or every entry as a spreadsheet file for a backup.">
        <SettingsRow glyph="report" title="Doctor report (PDF)" value="7 to 90 days" onPress={() => router.push('/report')} />
        <SettingsRow glyph="share" title="Export CSV" action onPress={exportCSV} last />
      </Section>
    </SettingsPage>
  );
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
