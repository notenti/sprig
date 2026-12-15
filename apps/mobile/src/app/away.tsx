// Debug builds: sprig://away checks Today's "While you were away". It logs a few made-up entries in the last four
// hours (two feeds, two diapers, a nap), opens an away window over them and goes to Today. sprig://away?clear=1
// deletes those entries again (softly, as every delete) and closes the window. Does nothing in a release build.
import { randomUUID } from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { dismissAway, showAway } from '../data/away';
import * as Tracker from '../data/tracker';

const KEY = 'sprig.awaySeed';
const MIN = 60_000;

export default function Away() {
  const { clear } = useLocalSearchParams<{ clear?: string }>();
  useEffect(() => {
    if (__DEV__) {
      for (const id of JSON.parse(Storage.getItemSync(KEY) ?? '[]') as string[]) Tracker.remove(id);
      Storage.removeItemSync(KEY);
      if (clear) dismissAway();
      else {
        const now = Date.now();
        const id = () => randomUUID().toLowerCase();
        const ids = [id(), id(), id(), id(), id()];
        Tracker.saveFeed(ids[0], now - 220 * MIN, 'left', 9 * 60, 7 * 60, '');
        Tracker.logDiaper('pee', now - 200 * MIN, ids[1]);
        Tracker.saveEvent({
          ...Tracker.blankEvent('sleep', now - 170 * MIN),
          id: ids[2],
          durationSeconds: 85 * 60,
        });
        Tracker.saveFeed(ids[3], now - 70 * MIN, 'right', 11 * 60, 6 * 60, '');
        Tracker.logDiaper('both', now - 55 * MIN, ids[4]);
        Storage.setItemSync(KEY, JSON.stringify(ids));
        showAway({ from: now - 4 * 60 * MIN, to: now });
      }
    }
    router.replace('/');
  }, [clear]);
  return null;
}
