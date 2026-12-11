import { getSettings } from '../../data/settings';
import { isMidnight } from '../../ui/midnight';
import { dark, light, midnight, type Palette } from '../../ui/palette';

/** The palettes a widget draws in for the phone's light and dark mode: Midnight for both while the
 * app is in Midnight, so the home screen matches the app at night. Redrawn on every change and every
 * 30 minutes, so a widget follows Midnight's hours within half an hour even with the app closed. */
export function widgetPalettes(now = new Date()): { light: Palette; dark: Palette } {
  return isMidnight(getSettings(), now) ? { light: midnight, dark: midnight } : { light, dark };
}
