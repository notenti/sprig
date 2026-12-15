// Android's ongoing notification while a feed runs: the iPhone Live Activity's job. The words and
// buttons are decided here from the widget snapshot; modules/feed-notification draws them, counts
// the time up on its own, and runs a button tap as the "SprigFeedAction" task (task.ts).
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import {
  canPostNotifications,
  hideFeedNotification,
  showFeedNotification,
  type FeedNotificationState,
} from '../../modules/feed-notification';
import { duration, time } from '../data/format';
import { FEEDING_PAUSED, feedingTitle, other, sideName } from '../data/model';
import { light } from '../ui/palette';
import { FINISH, PAUSE, startAction } from '../widgets/actions';
import type { WidgetState } from '../widgets/snapshot';

const sideColor = (side: 'left' | 'right') => (side === 'left' ? light.pine : light.amber);

export function feedNotification(s: WidgetState, now = Date.now()): FeedNotificationState | null {
  const n = s.nursing;
  if (!n) return null;
  const left = n.leftBefore + (n.runningSide === 'left' && n.runningSince ? (now - n.runningSince) / 1000 : 0);
  const right = n.rightBefore + (n.runningSide === 'right' && n.runningSince ? (now - n.runningSince) / 1000 : 0);
  const sides = [left >= 1 && `Left ${duration(left)}`, right >= 1 && `Right ${duration(right)}`]
    .filter(Boolean)
    .join(' · ');
  const started = s.nursingStart !== null ? `Started ${time(s.nursingStart)}` : '';

  if (n.runningSide && n.runningSince) {
    const side = n.runningSide;
    // The other side's time doesn't change while this one runs, so it can be written down.
    const otherTime = side === 'left' ? right : left;
    return {
      title: feedingTitle(side),
      text: [started, otherTime >= 1 && `${sideName(other(side))} ${duration(otherTime)}`].filter(Boolean).join(' · '),
      // Counts the whole feed, not just this turn.
      timerBase: n.runningSince - (n.leftBefore + n.rightBefore) * 1000,
      color: sideColor(side),
      buttons: [
        { id: PAUSE, label: 'Pause' },
        { id: startAction(other(side)), label: `Switch to ${sideName(other(side))}` },
        { id: FINISH, label: 'Done' },
      ],
    };
  }
  const side = n.lastSide ?? s.nextSide;
  return {
    title: FEEDING_PAUSED,
    text: sides || started,
    timerBase: null,
    color: sideColor(side),
    buttons: [
      { id: startAction(side), label: `Resume ${sideName(side)}` },
      { id: startAction(other(side)), label: sideName(other(side)) },
      { id: FINISH, label: 'Done' },
    ],
  };
}

let asked = false;

/** Shows, updates or removes the notification to match the log. */
export function syncFeedNotification(s: WidgetState) {
  if (Platform.OS !== 'android') return;
  const state = feedNotification(s);
  if (!state) return hideFeedNotification();
  if (!canPostNotifications()) {
    // Asked once a launch, when a feed starts with the app on screen; Android stops asking after two no's.
    if (!asked && AppState.currentState === 'active' && Platform.Version >= 33) {
      asked = true;
      PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
        .then((r) => r === 'granted' && showFeedNotification(state))
        .catch(() => undefined);
    }
    return;
  }
  showFeedNotification(state);
}
