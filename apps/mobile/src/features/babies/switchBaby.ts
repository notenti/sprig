// Switching the baby shown, but not away from a running feed or timer: the Live Activity, the feed notification,
// widgets and Siri all follow the baby shown, so a feed left running on another baby would go on out of sight.
import { Alert } from 'react-native';
import { chooseBaby, currentBaby } from '../../data/babies';
import { KIND_TITLES } from '../../data/describe';
import { entries } from '../../data/log';
import { eventIsRunning, isEvent } from '../../data/model';
import { activeFeed } from '../../data/queries';

/** What is running for the baby shown ("a feed", "sleep"), or null. */
function running(): string | null {
  const log = entries();
  if (activeFeed(log)) return 'a feed';
  for (const e of log) if (isEvent(e) && eventIsRunning(e)) return KIND_TITLES[e.kind].toLowerCase();
  return null;
}

/** Shows another baby, unless something is running for this one. True if it switched. */
export function switchBaby(id: string | null): boolean {
  if (id === currentBaby().id) return true;
  const what = running();
  if (what) {
    const who = currentBaby().name || 'this baby';
    Alert.alert(
      `Stop ${what} first`,
      `${who} has ${what} running. Stop it before switching babies, so it isn't left running out of sight.`,
    );
    return false;
  }
  chooseBaby(id);
  return true;
}
