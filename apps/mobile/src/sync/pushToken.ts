// This phone's push token, for the silent pushes that wake it when the other parent logs something
// (src/sync/wake.ts). iPhone gives an APNs token without asking the user, since the pushes are
// silent. Android needs Firebase (google-services.json); without it there is no token and the
// widgets update when the app next syncs.
import type { Platform as PushPlatform } from '@sprig/shared';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export type PushToken = { platform: PushPlatform; token: string; sandbox: boolean };

function wrap(data: unknown): PushToken | null {
  if (typeof data !== 'string' || !data || (Platform.OS !== 'ios' && Platform.OS !== 'android')) return null;
  // A debug build's APNs token only works with APNs's development server.
  return { platform: Platform.OS, token: data, sandbox: Platform.OS === 'ios' && __DEV__ };
}

export async function pushToken(): Promise<PushToken | null> {
  try {
    return wrap((await Notifications.getDevicePushTokenAsync()).data);
  } catch {
    return null;
  }
}

/** The token changed (APNs and FCM rotate them now and then). */
export function onPushToken(listener: (token: PushToken) => void) {
  return Notifications.addPushTokenListener((t) => {
    const token = wrap(t.data);
    if (token) listener(token);
  });
}
