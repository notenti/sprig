import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { entries } from '../../data/log';
import { flush, whenReady } from '../../data/store';
import { syncFeedNotification } from '../../notifications/feed';
import { runAction } from '../actions';
import { makeWidgetState } from '../snapshot';
import { QUICK_LOG_NAME, renderQuickLog } from './QuickLogWidget';
import { renderSinceLastFeed } from './SinceLastFeedWidget';

// A headless JS task: on add, on the 30-minute update, on resize and on taps. It may run with the
// app closed, so it loads the store itself and writes through the Tracker like the app does.
export async function widgetTaskHandler({ widgetInfo, widgetAction, clickAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  await whenReady();
  const acted = widgetAction === 'WIDGET_CLICK' && runAction(clickAction);
  if (acted) {
    // Saved before the task ends, since Android may stop the process right after.
    await flush();
  }
  const state = makeWidgetState(entries());
  renderWidget(widgetInfo.widgetName === QUICK_LOG_NAME ? renderQuickLog(state) : renderSinceLastFeed(state));
  // A feed started, paused or finished here shows in the notification too.
  if (acted) syncFeedNotification(state);
}
