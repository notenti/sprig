import type { Glyph } from '../../ui/theme';
import type { Appearance, AskDetails, Feeding, TemperatureUnit, TimeFormat, UnitSystem } from '../../data/settings';

/** What Settings › Display shows for each choice, on its row and on its page. */
export const APPEARANCE_TITLES: Record<Appearance, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
  midnight: 'Midnight',
};
/** Display's Appearance control shows these instead of the titles; the row names the one chosen. */
export const APPEARANCE_GLYPHS: Record<Appearance, Glyph> = {
  system: 'appearanceSystem',
  light: 'appearanceLight',
  dark: 'appearanceDark',
  midnight: 'appearanceMidnight',
};
/** What the chosen look does, under the control. */
export const APPEARANCE_NOTES: Record<Appearance, string> = {
  system: "Follows the phone's light or dark mode.",
  light: 'Always light.',
  dark: 'Always dark.',
  midnight: 'Dimmer and warmer, for a dark room. The widgets switch with it.',
};
/** Short, for the compact controls at the end of each Units row. */
export const UNIT_TITLES: Record<UnitSystem, string> = {
  automatic: 'Auto',
  metric: 'Metric',
  us: 'US',
};
export const TEMPERATURE_TITLES: Record<TemperatureUnit, string> = {
  automatic: 'Auto',
  c: '°C',
  f: '°F',
};
export const TIME_TITLES: Record<TimeFormat, string> = {
  automatic: 'Auto',
  '12h': '12h',
  '24h': '24h',
};
/** The units on the Settings row, where "Automatic" alone wouldn't say what it's about. */
export const UNIT_SUMMARY: Record<UnitSystem, string> = {
  automatic: 'Auto units',
  metric: 'Metric',
  us: 'US units',
};

/** What the Settings row says: "Off", or what's asked ("Poop color", "Pee and poop amounts, color"). */
const FEEDING_TITLES: Record<Feeding, string> = { nursing: 'Nursing', bottles: 'Bottles', both: 'Nursing and bottles' };

/** Settings' Details when logging row: how the baby is fed, then the diaper details asked for, if any. */
export function detailsSummary(a: AskDetails, feeding: Feeding = 'both') {
  const diaper = diaperSummary(a);
  return diaper === 'Off' ? FEEDING_TITLES[feeding] : `${FEEDING_TITLES[feeding]} · ${diaper}`;
}

function diaperSummary(a: AskDetails) {
  const amounts =
    a.peeAmount && a.poopAmount
      ? 'Pee and poop amounts'
      : a.peeAmount
        ? 'Pee amount'
        : a.poopAmount
          ? 'Poop amount'
          : null;
  if (amounts && a.poopColor) return `${amounts}, color`;
  return amounts ?? (a.poopColor ? 'Poop color' : 'Off');
}
