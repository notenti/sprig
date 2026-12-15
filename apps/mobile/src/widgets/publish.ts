// Keeps both widgets, and this phone's reminders, in step with the log: after any change (a tap here, a widget
// button, or a partner's change arriving by sync) it recomputes the snapshot and hands it to the widgets.
import { AppState, Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { entries } from '../data/log';
import { getSettings, subscribeSettings } from '../data/settings';
import { store } from '../data/store';
import { QUICK_LOG_NAME, renderQuickLog } from './android/QuickLogWidget';
import { renderSinceLastFeed, WIDGET_NAME } from './android/SinceLastFeedWidget';
import { syncFeedNotification } from '../notifications/feed';
import { syncReminders } from '../reminders/schedule';
import { subscribeNight } from '../ui/theme';
import { writeIOSSnapshot } from './ios';
import { makeWidgetState } from './snapshot';

let timer: ReturnType<typeof setTimeout> | undefined;

export async function publishNow() {
  const log = entries();
  void syncReminders(log);
  const state = makeWidgetState(log);
  if (Platform.OS === 'ios') writeIOSSnapshot(state, getSettings());
  if (Platform.OS === 'android') {
    syncFeedNotification(state);
    await Promise.all([
      requestWidgetUpdate({
        widgetName: WIDGET_NAME,
        renderWidget: (info) => renderSinceLastFeed(state, info),
      }),
      requestWidgetUpdate({
        widgetName: QUICK_LOG_NAME,
        renderWidget: () => renderQuickLog(state),
      }),
    ]).catch(() => undefined);
  }
}

/** Coalesces a burst of changes (a sync, say) into one redraw. */
function publishSoon() {
  clearTimeout(timer);
  timer = setTimeout(publishNow, 150);
}

let started = false;
export function startPublishing() {
  if (started) return;
  started = true;
  // Any finished transaction: ours, a widget's, the first load, or one that arrived by sync.
  store.addDidFinishTransactionListener(publishSoon);
  // And when this phone's settings change: a reminder turned on, or another baby shown.
  subscribeSettings(publishSoon);
  // And when Midnight starts or ends: Android's widgets are pictures, so they
  // need redrawing (the iPhone widget switches by itself, on its own timeline).
  subscribeNight(publishSoon);
  // And once now: the log loaded before this listened, and the notification may be gone (a
  // force stop clears it) or the day may have turned.
  publishSoon();
  // And on coming back to the front: iOS only lets the app start a Live Activity while it's in
  // front, so a feed started just before the phone locked gets its activity here.
  AppState.addEventListener('change', (s) => {
    if (s === 'active') publishSoon();
  });
}
