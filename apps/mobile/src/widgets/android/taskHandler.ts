import { requestWidgetUpdate, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { entries } from '../../data/log';
import { flush, whenReady } from '../../data/store';
import { syncFeedNotification } from '../../notifications/feed';
import { sendChanges } from '../../sync/session';
import { runAction } from '../actions';
import { makeWidgetState } from '../snapshot';
import { QUICK_LOG_NAME, renderQuickLog } from './QuickLogWidget';
import { renderSinceLastFeed, WIDGET_NAME } from './SinceLastFeedWidget';

// A headless JS task: on add, on the 30-minute update, on resize and on taps. It may run with the
// app closed, so it loads the store itself and writes through the Tracker like the app does.
export async function widgetTaskHandler({
  widgetInfo,
  widgetAction,
  clickAction,
  renderWidget,
}: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  await whenReady();
  const acted = widgetAction === 'WIDGET_CLICK' && runAction(clickAction);
  if (acted) {
    // Saved before the task ends, since Android may stop the process right after.
    await flush();
  }
  const state = makeWidgetState(entries());
  const quick = widgetInfo.widgetName === QUICK_LOG_NAME;
  renderWidget(quick ? renderQuickLog(state) : renderSinceLastFeed(state, widgetInfo));
  if (acted) {
    // A feed started, paused or finished here shows in the other widget and the notification too:
    // the task may run with the app closed, when nothing else would redraw them.
    await requestWidgetUpdate(
      quick
        ? {
            widgetName: WIDGET_NAME,
            renderWidget: (info) => renderSinceLastFeed(state, info),
          }
        : { widgetName: QUICK_LOG_NAME, renderWidget: () => renderQuickLog(state) },
    ).catch(() => undefined);
    syncFeedNotification(state);
    // Sent to the household now, so the other phone gets it without this one opening Sprig.
    await sendChanges(20_000);
  }
}
