// Android's ongoing notification while something runs: the iPhone Live Activity's job. A feed, a timed bottle, a
// pumping session, a sleep or tummy time, one at a time in that order; between feeds, the opt-in Next feed card. The
// words and buttons are decided here from the widget snapshot; modules/feed-notification draws them, counts the time
// up on its own, and runs a button tap as the "SprigFeedAction" task (task.ts). Settings › Notifications › Running
// timers turns it all off.
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import {
  canPostNotifications,
  hideFeedNotification,
  showFeedNotification,
  type FeedNotificationState,
} from '../../modules/feed-notification';
import { duration, time } from '../data/format';
import { FEEDING_PAUSED, feedingTitle, other, sideName } from '../data/model';
import { getSettings } from '../data/settings';
import { light } from '../ui/palette';
import { FINISH, PAUSE, startAction, STOP_TUMMY, WOKE_UP } from '../widgets/actions';
import type { WidgetState } from '../widgets/snapshot';
import { lockTimer } from './timers';

const sideColor = (side: 'left' | 'right') => (side === 'left' ? light.pine : light.amber);

/** What the notification shows, or null for none: a feed, then pumping, then the other timers (timers.ts). */
export function timerNotification(
  s: WidgetState,
  now = Date.now(),
  r = getSettings().reminders,
): FeedNotificationState | null {
  if (!r.liveTimers.on) return null;
  if (s.nursing) return feedNotification(s, now);
  if (s.pumping) {
    // No Done here, nor on a bottle: they need an amount, so a tap opens the app.
    return {
      title: 'Pumping',
      text: `Started ${time(s.pumping.at)}`,
      timerBase: s.pumping.at,
      color: light.heather,
      icon: 'pump',
      buttons: [],
    };
  }
  const t = lockTimer(s, r);
  if (!t) return null;
  switch (t.kind) {
    case 'bottle':
      return {
        title: 'Bottle',
        text: [`Started ${time(t.at)}`, t.until !== null && `good until ${time(t.until)}`].filter(Boolean).join(', '),
        timerBase: t.at,
        color: light.heather,
        buttons: [],
        icon: 'bottle',
      };
    case 'sleep':
      return {
        title: 'Asleep',
        text: `Since ${time(t.at)}`,
        timerBase: t.at,
        color: light.dusk,
        icon: 'sleep',
        buttons: [{ id: WOKE_UP, label: 'Woke up' }],
      };
    case 'tummyTime':
      return {
        title: 'Tummy time',
        text: `Started ${time(t.at)}`,
        timerBase: t.at,
        color: light.tide,
        icon: 'tummyTime',
        buttons: [{ id: STOP_TUMMY, label: 'Stop' }],
      };
    case 'nextFeed':
      return {
        title: t.until !== null ? `Next feed around ${time(t.until)}` : 'Since the last feed',
        text: [`Last fed at ${time(t.at)}`, t.side && `${sideName(t.side)} next`].filter(Boolean).join(', '),
        timerBase: t.at,
        color: light.ink,
        icon: 'feed',
        buttons: t.side ? [{ id: startAction(t.side), label: `Start ${sideName(t.side)}` }] : [],
      };
  }
}

export function feedNotification(s: WidgetState, now = Date.now()): FeedNotificationState | null {
  const n = s.nursing;
  if (!n) return null;
  const left = n.leftBefore + (n.runningSide === 'left' && n.runningSince ? (now - n.runningSince) / 1000 : 0);
  const right = n.rightBefore + (n.runningSide === 'right' && n.runningSince ? (now - n.runningSince) / 1000 : 0);
  const sides = [left >= 1 && `Left ${duration(left)}`, right >= 1 && `Right ${duration(right)}`]
    .filter(Boolean)
    .join(', ');
  const started = s.nursingStart !== null ? `Started ${time(s.nursingStart)}` : '';

  if (n.runningSide && n.runningSince) {
    const side = n.runningSide;
    // The other side's time doesn't change while this one runs, so it can be written down.
    const otherTime = side === 'left' ? right : left;
    return {
      title: feedingTitle(side),
      text: [started, otherTime >= 1 && `${sideName(other(side))} ${duration(otherTime)}`].filter(Boolean).join(', '),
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
  const state = timerNotification(s);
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
