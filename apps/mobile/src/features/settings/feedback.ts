// Send feedback (Settings) and the crash screen's "Email us what happened": an email to support, with what we need to
// look into it already filled in under the parent's own words. They see all of it before it's sent, and can delete
// any of it; nothing is sent without them.
import Constants from 'expo-constants';
import { Alert, Linking, Platform } from 'react-native';
import { sharingState } from '../../sync/session';
import { VERSION } from './about';

export const SUPPORT_EMAIL = 'support@sprigbaby.app';

/** The build number the stores show: iPhone's YYYYMMDD.HHMM, Android's version code. */
function build(): string | undefined {
  const config = Constants.expoConfig;
  const n = Platform.OS === 'ios' ? config?.ios?.buildNumber : config?.android?.versionCode;
  return n == null ? undefined : String(n);
}

/** The phone and its system, as far as the app can tell without asking for anything. */
function phone(): string {
  if (Platform.OS === 'android') {
    const k = Platform.constants as { Manufacturer?: string; Model?: string; Release?: string };
    return [k.Manufacturer, k.Model].filter(Boolean).join(' ') + `, Android ${k.Release ?? Platform.Version}`;
  }
  const k = Platform.constants as { interfaceIdiom?: string; osVersion?: string };
  return `${k.interfaceIdiom === 'pad' ? 'iPad' : 'iPhone'}, iOS ${k.osVersion ?? Platform.Version}`;
}

function sharing(): string {
  try {
    const s = sharingState();
    return !s.user ? 'off' : !s.household ? 'signed in, not sharing' : s.status;
  } catch {
    return 'unknown';
  }
}

/** The lines under the parent's words: Sprig's version and build, the phone, and whether it shares. */
export function aboutThisPhone(): string {
  const b = build();
  return [`Sprig ${VERSION}${b ? ` (${b})` : ''}`, phone(), `Sharing: ${sharing()}`].join('\n');
}

/** Opens the phone's mail app with an email to support. Without one, says where to write instead. */
export async function emailSupport({ subject, prompt, extra }: { subject: string; prompt: string; extra?: string }) {
  const body = [prompt, '', '', '', '—', aboutThisPhone(), extra].filter((line) => line != null).join('\n');
  const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('No mail app', `Write to ${SUPPORT_EMAIL} and include this:\n\n${aboutThisPhone()}`);
  }
}

/** Settings › Send feedback. */
export const sendFeedback = () =>
  emailSupport({
    subject: 'Sprig feedback',
    prompt: 'What happened, or what would make Sprig better?',
  });
