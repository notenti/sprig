// The whole log as a Sprig file, through the share sheet: Settings › Your data, and the crash screen's way to keep a copy.
import { File, Paths } from 'expo-file-system';
import * as Share from 'expo-sharing';
import { Alert } from 'react-native';
import { makeBackup } from '../../data/backup';

export async function shareBackup() {
  try {
    const file = new File(Paths.cache, `sprig-backup-${new Date().toISOString().slice(0, 10)}.jsonl`);
    if (file.exists) file.delete();
    file.create();
    await file.write(makeBackup());
    await Share.shareAsync(file.uri, {
      mimeType: 'application/x-ndjson',
      dialogTitle: 'Sprig backup',
      UTI: 'public.json',
    });
  } catch (error) {
    Alert.alert('Couldn’t back up', String(error));
  }
}
