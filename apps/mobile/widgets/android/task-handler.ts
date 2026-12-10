import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { LOG_DIAPER, renderSinceLastFeed } from './SinceLastFeedWidget';
import { logDiaper, readState } from './state';

// Runs as a headless JS task: on add, on the 30-minute update, on resize and on taps.
export async function widgetTaskHandler({ widgetAction, clickAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  const state =
    widgetAction === 'WIDGET_CLICK' && clickAction === LOG_DIAPER ? await logDiaper() : await readState();
  renderWidget(renderSinceLastFeed(state));
}
