// The household server. Set in app.json (`expo.extra.serverUrl`); debug builds can type another one
// in Settings › Sharing, such as a local Worker.
import Constants from 'expo-constants';

export const SERVER_URL: string =
  (Constants.expoConfig?.extra?.serverUrl as string | undefined) ?? 'https://sprig-sync.otenti-nate.workers.dev';
