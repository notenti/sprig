import type { Appearance, AskDetails, TemperatureUnit, TimeFormat, UnitSystem } from '../../data/settings';

/** What Settings › Display shows for each choice, on its row and on its page. */
export const APPEARANCE_TITLES: Record<Appearance, string> = { system: 'System', light: 'Light', dark: 'Dark', midnight: 'Midnight' };
/** Short, for the compact controls at the end of each Units row. */
export const UNIT_TITLES: Record<UnitSystem, string> = { automatic: 'Auto', metric: 'Metric', us: 'US' };
export const TEMPERATURE_TITLES: Record<TemperatureUnit, string> = { automatic: 'Auto', c: '°C', f: '°F' };
export const TIME_TITLES: Record<TimeFormat, string> = { automatic: 'Auto', '12h': '12h', '24h': '24h' };
/** The units on the Settings row, where "Automatic" alone wouldn't say what it's about. */
export const UNIT_SUMMARY: Record<UnitSystem, string> = { automatic: 'Auto units', metric: 'Metric', us: 'US units' };

/** What the Settings row says: "Off", or what's asked ("Poop color", "Pee and poop amounts, color"). */
export function detailsSummary(a: AskDetails) {
  const amounts = a.peeAmount && a.poopAmount ? 'Pee and poop amounts' : a.peeAmount ? 'Pee amount' : a.poopAmount ? 'Poop amount' : null;
  if (amounts && a.poopColor) return `${amounts}, color`;
  return amounts ?? (a.poopColor ? 'Poop color' : 'Off');
}
