import type { Appearance, AskDetails, UnitSystem, VolumeUnit } from '../../data/settings';

/** What Settings › Appearance shows for each choice, on its row and under its pictures. */
export const APPEARANCE_TITLES: Record<Appearance, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
  midnight: 'Midnight',
};
/** What the chosen look does, under the pictures. */
export const APPEARANCE_NOTES: Record<Appearance, string> = {
  system: 'Follows the phone’s light or dark mode.',
  light: 'Always light.',
  dark: 'Always dark.',
  midnight: 'Dimmer and warmer, for a dark room. The widgets switch with it.',
};

/** Settings › Units and time's choices, in its menus. Automatic says what it comes to on this phone. */
export const unitTitles = (metric: boolean): Record<UnitSystem, string> => ({
  automatic: `Automatic (${metric ? 'metric' : 'US'})`,
  metric: 'Metric',
  us: 'US',
});
export const volumeTitles = (ml: boolean): Record<VolumeUnit, string> => ({
  automatic: `Same as measurements (${ml ? 'mL' : 'oz'})`,
  ml: 'mL',
  oz: 'oz',
});

/** Settings' Diaper details row: "Off", or what's asked ("Poop color", "Pee and poop amounts, color"). */
export function detailsSummary(a: AskDetails) {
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
