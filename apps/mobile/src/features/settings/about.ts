// The app's version and its website, for Settings › About. The site's address is `expo.extra.siteUrl` in app.json;
// until it's set, About leaves out the links to its pages.
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as { siteUrl?: string };

export const SITE_URL: string | undefined = extra.siteUrl?.replace(/\/$/, '') || undefined;
export const VERSION: string = Constants.expoConfig?.version ?? '';
