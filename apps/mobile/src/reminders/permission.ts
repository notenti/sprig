// Asking for notifications the first time a reminder is turned on. A no says where to change it.
import { Alert, Linking } from 'react-native';
import { askForReminders } from './schedule';

export async function allowReminders(): Promise<boolean> {
  if (await askForReminders()) return true;
  Alert.alert('Notifications are off', 'Allow notifications for Sprig in Settings to get reminders.', [
    { text: 'Not now', style: 'cancel' },
    { text: 'Open Settings', onPress: () => Linking.openSettings() },
  ]);
  return false;
}
