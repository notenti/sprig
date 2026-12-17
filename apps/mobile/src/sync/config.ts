// The household server and the Google client it trusts. Set in app.json (`expo.extra`); debug
// builds can type another server in Settings › Sharing, such as a local Worker.
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  serverUrl?: string;
  googleServerClientId?: string;
};

export const SERVER_URL: string = extra.serverUrl ?? 'https://api.sprigbaby.app';

/** Where phones signed in before 2.16.0; a saved session there moves to SERVER_URL. */
export const OLD_SERVER = 'https://sprig-sync.otenti-nate.workers.dev';

/** The web client id: Google puts it in the ID token's audience, which the Worker checks. */
export const GOOGLE_SERVER_CLIENT_ID: string = extra.googleServerClientId ?? '';
