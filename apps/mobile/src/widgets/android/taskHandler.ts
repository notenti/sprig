import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { entries } from '../../data/log';
import { flush, whenReady } from '../../data/store';
import { logDiaper } from '../../data/tracker';
import { makeWidgetState } from '../snapshot';
import { LOG_PEE, LOG_POOP, renderSinceLastFeed } from './SinceLastFeedWidget';

// A headless JS task: on add, on the 30-minute update, on resize and on taps. It may run with the
// app closed, so it loads the store itself and writes through the Tracker like the app does.
export async function widgetTaskHandler({ widgetAction, clickAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  await whenReady();
  if (widgetAction === 'WIDGET_CLICK' && (clickAction === LOG_PEE || clickAction === LOG_POOP)) {
    logDiaper(clickAction === LOG_PEE ? 'pee' : 'poop');
    // Saved before the task ends, since Android may stop the process right after.
    await flush();
  }
  renderWidget(renderSinceLastFeed(makeWidgetState(entries())));
}
