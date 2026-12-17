// Debug builds: sprig://demo fills an empty log with the made-up log in src/dev/demo.ts, for screenshots, then
// opens Today. It refuses a log that already has entries, and does nothing in a release build.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Alert } from 'react-native';
import { restoreBackup } from '../data/backup';
import { updateSettings, WHATS_NEW } from '../data/settings';
import { store } from '../data/store';
import { demoBackup } from '../dev/demo';

export default function Demo() {
  useEffect(() => {
    if (__DEV__) {
      if (store.getRowCount('entries') > 0) Alert.alert('Not loaded', 'The demo log only goes into an empty log.');
      else restoreBackup(demoBackup());
    }
    updateSettings({ whatsNew: WHATS_NEW, welcomed: true });
    router.replace('/');
  }, []);
  return null;
}
