// Asking for notifications the first time one is turned on (Settings › Notifications). A no says where to change it.
import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { Alert, AppState, Linking } from 'react-native';
import { askForReminders } from './schedule';

/** Whether the phone has notifications for Sprig turned off, checked again each time the app comes back. */
export function useNotificationsDenied(): boolean {
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    const check = () =>
      Notifications.getPermissionsAsync()
        .then((p) => setDenied(!p.granted && !p.canAskAgain))
        .catch(() => undefined);
    void check();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => sub.remove();
  }, []);
  return denied;
}

export async function allowReminders(): Promise<boolean> {
  if (await askForReminders()) return true;
  Alert.alert('Notifications are off', 'Allow notifications for Sprig in the phone’s settings to get them.', [
    { text: 'Not now', style: 'cancel' },
    { text: 'Open Settings', onPress: () => Linking.openSettings() },
  ]);
  return false;
}
