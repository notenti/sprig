// The household server and the Google client it trusts. Set in app.json (`expo.extra`); debug
// builds can type another server in Settings › Sharing, such as a local Worker.
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  serverUrl?: string;
  googleServerClientId?: string;
};

export const SERVER_URL: string = extra.serverUrl ?? 'https://sprig-sync.otenti-nate.workers.dev';

/** The web client id: Google puts it in the ID token's audience, which the Worker checks. */
export const GOOGLE_SERVER_CLIENT_ID: string = extra.googleServerClientId ?? '';
