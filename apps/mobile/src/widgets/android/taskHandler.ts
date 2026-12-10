import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { entries } from '../../data/log';
import { activeFeed } from '../../data/queries';
import { flush, whenReady } from '../../data/store';
import * as Tracker from '../../data/tracker';
import { makeWidgetState } from '../snapshot';
import { FINISH, LOG_BOTH, PAUSE, QUICK_LOG_NAME, renderQuickLog, START_LEFT, START_RIGHT } from './QuickLogWidget';
import { LOG_PEE, LOG_POOP, renderSinceLastFeed } from './SinceLastFeedWidget';

/** What each button does, through the Tracker like the app's own buttons. */
const ACTIONS: Record<string, () => void> = {
  [LOG_PEE]: () => Tracker.logDiaper('pee'),
  [LOG_POOP]: () => Tracker.logDiaper('poop'),
  [LOG_BOTH]: () => Tracker.logDiaper('both'),
  [START_LEFT]: () => Tracker.start('left'),
  [START_RIGHT]: () => Tracker.start('right'),
  // Pauses the running side (the same tap as on Today).
  [PAUSE]: () => {
    const side = activeFeed(entries())?.segments.find((s) => s.end === null)?.side;
    if (side) Tracker.tap(side);
  },
  [FINISH]: () => Tracker.finish(),
};

// A headless JS task: on add, on the 30-minute update, on resize and on taps. It may run with the
// app closed, so it loads the store itself and writes through the Tracker like the app does.
export async function widgetTaskHandler({ widgetInfo, widgetAction, clickAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  await whenReady();
  const act = widgetAction === 'WIDGET_CLICK' && clickAction ? ACTIONS[clickAction] : undefined;
  if (act) {
    act();
    // Saved before the task ends, since Android may stop the process right after.
    await flush();
  }
  const state = makeWidgetState(entries());
  renderWidget(widgetInfo.widgetName === QUICK_LOG_NAME ? renderQuickLog(state) : renderSinceLastFeed(state));
}
