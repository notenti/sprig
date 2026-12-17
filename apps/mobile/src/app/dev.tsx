// Debug builds: sprig://dev is how an agent (or `npm run verify --`, apps/mobile/scripts/verify.mts) reaches into
// the app to set it up and check what it holds, without tapping through screens. Does nothing in a release build.
//
//   sprig://dev?do=state                         write what the app holds to Documents/verify-state.json
//   sprig://dev?do=reset                         sign out, empty the log, settings back to a fresh install's, and
//                                                show the Welcome again
//   sprig://dev?do=signin&server=…&token=…       sign in with a session from a local Worker (past the Welcome)
//   sprig://dev?do=share                         start a household (signed in, not in one yet)
//   sprig://dev?do=signout
//   sprig://dev?do=crash                         throw while drawing, to show the crash screen
//   sprig://dev?do=zone&seen=Europe/London[&home=…]  as if the phone last saw that zone: Today's new-zone note shows
//   sprig://dev?do=greet[&part=evening]          play Today's greeting again (as morning, afternoon, evening or night)
//   sprig://dev?do=whatsnew                      as a phone from before the last What's new: Today opens it
//
// Every action ends by writing the state file, with `nonce` echoed and `error` set if it failed, then goes to `to`
// (a route such as /log; Today when absent).
import { File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { greetAgain, type DayPart } from '../data/greeting';
import { getSettings, resetSettings, updateSettings, WHATS_NEW } from '../data/settings';
import { resetLog, store } from '../data/store';
import { createHousehold, sharingState, signInWithSession, signOut } from '../sync/session';

type Params = {
  do?: string;
  server?: string;
  token?: string;
  nonce?: string;
  to?: string;
  part?: string;
  seen?: string;
  home?: string;
};

async function act(p: Params) {
  switch (p.do) {
    case 'state':
    case undefined:
      return;
    case 'reset':
      if (sharingState().user) await signOut();
      await resetLog();
      resetSettings();
      return;
    case 'signin':
      if (!p.server || !p.token) throw new Error('signin needs server and token');
      // Past the Welcome, as a parent who signed in would be.
      updateSettings({ whatsNew: WHATS_NEW, welcomed: true });
      return signInWithSession(p.server, p.token);
    case 'share':
      return createHousehold();
    case 'signout':
      return signOut();
    case 'crash':
      return;
    case 'zone':
      updateSettings({ zoneSeen: p.seen ?? 'Europe/London', ...(p.home ? { homeZone: p.home } : null) });
      return;
    case 'whatsnew':
      updateSettings({ whatsNew: 0 });
      return;
    case 'greet':
      return greetAgain((p.part as DayPart | undefined) ?? null);
    default:
      throw new Error(`unknown action ${p.do}`);
  }
}

async function writeState(p: Params, error: string | null) {
  const state = {
    nonce: p.nonce ?? null,
    action: p.do ?? 'state',
    error,
    writtenAt: new Date().toISOString(),
    sharing: sharingState(),
    settings: getSettings(),
    values: store.getValues(),
    tables: store.getTables(),
  };
  await new File(Paths.document, 'verify-state.json').write(JSON.stringify(state, null, 2));
}

export default function Dev() {
  const params = useLocalSearchParams<Params>();
  if (__DEV__ && params.do === 'crash') throw new Error('A test crash from sprig://dev');
  useEffect(() => {
    if (!__DEV__) {
      router.replace('/');
      return;
    }
    void act(params)
      .then(
        () => null,
        (e: unknown) => (e instanceof Error ? e.message : String(e)),
      )
      .then(async (error) => {
        try {
          await writeState(params, error);
        } catch (e) {
          console.warn('sprig://dev could not write its state file', e);
        }
        router.replace((params.to as never) ?? '/');
      });
    // Runs once per link: a new link with new params mounts a new screen.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [params.nonce, params.do]);
  return null;
}
