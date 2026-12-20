// Picking another app's export: read it, and if it's one Sprig can read, open its preview (Settings › Your data ›
// From another app). Nothing is written until Import there.
import { File } from 'expo-file-system';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { holdImport, previewHuckleberry } from '../../data/importing';

/** Picks a Huckleberry export and opens its preview; nothing is written until Import there. */
export async function importHuckleberry() {
  try {
    const picked = await File.pickFileAsync({ mimeTypes: '*/*' });
    if (picked.canceled) return;
    const text = await picked.result.text();
    if (!previewHuckleberry(text)) {
      return Alert.alert(
        'That isn’t a Huckleberry export',
        'In Huckleberry, export your data as a CSV file, then pick that file here.',
      );
    }
    holdImport(text);
    router.push('/settings/import');
  } catch (error) {
    Alert.alert('Couldn’t open the file', String(error));
  }
}
