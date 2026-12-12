// Debug builds: sprig://demo fills an empty log with the made-up log in src/dev/demo.ts, for screenshots, then
// opens Today. It refuses a log that already has entries, and does nothing in a release build.
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { restoreBackup } from '../data/backup';
import { store } from '../data/store';
import { demoBackup } from '../dev/demo';

export default function Demo() {
  useState(() => {
    if (!__DEV__) return;
    if (store.getRowCount('entries') > 0) {
      Alert.alert('Not loaded', 'The demo log only goes into an empty log.');
      return;
    }
    restoreBackup(demoBackup());
  });
  return <Redirect href="/" />;
}
