// Settings › Import: restoring from a Sprig file (made by Settings › Export), or a file another baby tracker exported
// (bring.tsx). Either only adds what this phone is missing.
import { File } from 'expo-file-system';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { restoreBackup } from '../../data/backup';
import { SettingsPage, SettingsRow } from '../../features/settings/Page';
import { Section } from '../../ui/components';

export default function ImportSettings() {
  return (
    <SettingsPage title="Import">
      <Section footer="Adds what this phone is missing. Nothing already here is changed or removed.">
        <SettingsRow glyph="import" title="From a Sprig file" action onPress={restore} />
        <SettingsRow
          glyph="import"
          title="From another app"
          value="Huckleberry"
          onPress={() => router.push('/settings/bring')}
          last
        />
      </Section>
    </SettingsPage>
  );
}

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
    Alert.alert("Couldn't open the file", String(error));
  }
}

function finish(r: ReturnType<typeof restoreBackup>) {
  if (!r.ok) {
    return Alert.alert(
      r.problem === 'newer_version' ? 'Made by a newer Sprig' : 'That isn’t a Sprig backup',
      r.problem === 'newer_version'
        ? 'Update Sprig, then try again.'
        : 'Pick a file made by Settings › Export › Everything.',
    );
  }
  const parts = [
    r.added === 1 ? 'Added 1 entry.' : `Added ${r.added} entries.`,
    r.alreadyHere > 0 && `${r.alreadyHere} ${r.alreadyHere === 1 ? 'was' : 'were'} already here.`,
    r.skipped > 0 &&
      `${r.skipped} ${r.skipped === 1 ? 'line' : 'lines'} couldn't be read and ${r.skipped === 1 ? 'was' : 'were'} left out.`,
  ].filter(Boolean);
  Alert.alert('Imported', parts.join(' '));
}
