// The household server and the Google client it trusts. Set in app.json (`expo.extra`); debug
// builds can type another server in Settings › Sharing, such as a local Worker.
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  serverUrl?: string;
  googleServerClientId?: string;
};

export const SERVER_URL: string = extra.serverUrl ?? 'https://api.sprigbaby.app';

/** The same Worker's workers.dev address, which phones signed in to before it had its own name. */
export const OLD_SERVER_URL = 'https://sprig-sync.otenti-nate.workers.dev';

/** The web client id: Google puts it in the ID token's audience, which the Worker checks. */
export const GOOGLE_SERVER_CLIENT_ID: string = extra.googleServerClientId ?? '';
