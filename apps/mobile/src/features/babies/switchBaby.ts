// Switching the baby shown, but not away from a running feed or timer: the Live Activity, the feed notification,
// widgets and Siri all follow the baby shown, so a feed left running on another baby would go on out of sight.
import { Alert } from 'react-native';
import { babies, chooseBaby, currentBaby, togetherBabies, type Baby } from '../../data/babies';
import { KIND_TITLES } from '../../data/describe';
import { babyEntries } from '../../data/log';
import { eventIsRunning, isEvent } from '../../data/model';
import { activeFeed } from '../../data/queries';

/** What is running for a baby ("a feed", "sleep"), or null. */
function running(b: Baby): string | null {
  const log = babyEntries(b.id);
  if (activeFeed(log)) return 'a feed';
  for (const e of log) if (isEvent(e) && eventIsRunning(e)) return KIND_TITLES[e.kind].toLowerCase();
  return null;
}

/** Shows only another baby, unless something is running for a baby who'd go out of sight. True if it switched. */
export function switchBaby(id: string | null): boolean {
  const together = togetherBabies();
  if (id === currentBaby().id && together.length < 2) return true;
  const shown = together.length > 1 ? together : [currentBaby()];
  const hidden = shown.filter((b) => b.id !== id);
  const busy = hidden.map((b) => ({ b, what: running(b) })).find((x) => x.what);
  if (busy) {
    const what = busy.what!;
    const i = babies().findIndex((b) => b.id === busy.b.id);
    const who = busy.b.name || (i === 0 ? 'The first baby' : `Baby ${i + 1}`);
    Alert.alert(
      `Stop ${what} first`,
      `${who} has ${what} running. Stop it before switching babies, so it isn’t left running out of sight.`,
    );
    return false;
  }
  chooseBaby(id);
  return true;
}
