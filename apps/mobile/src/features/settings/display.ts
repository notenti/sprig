import type { Appearance, UnitSystem } from '../../data/settings';

/** What Settings › Display shows for each choice, on its row and on its page. */
export const APPEARANCE_TITLES: Record<Appearance, string> = { system: 'System', light: 'Light', dark: 'Dark', midnight: 'Midnight' };
export const UNIT_TITLES: Record<UnitSystem, string> = { automatic: 'Automatic', metric: 'Metric', us: 'US' };
/** The units on the Settings row, where "Automatic" alone wouldn't say what it's about. */
export const UNIT_SUMMARY: Record<UnitSystem, string> = { automatic: 'Auto units', metric: 'Metric', us: 'US units' };
