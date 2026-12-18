// Metric or US for display and entry. Stored values are always metric.
import { getLocales } from 'expo-localization';
import { getSettings } from './settings';

export function usesMetric(): boolean {
  const system = getSettings().unitSystem;
  if (system !== 'automatic') return system === 'metric';
  return getLocales()[0]?.measurementSystem !== 'us';
}

/** Volume (bottles, pumping) has its own choice too, for a hospital's mL beside a home scale's pounds. */
export function usesMillilitres(): boolean {
  const unit = getSettings().volumeUnit;
  if (unit === 'ml' || unit === 'oz') return unit === 'ml';
  return usesMetric();
}

/** Temperature has its own choice; Automatic goes with the units above. */
export function usesCelsius(): boolean {
  const unit = getSettings().temperatureUnit;
  if (unit !== 'automatic') return unit === 'c';
  return usesMetric();
}

export const ML_PER_OUNCE = 29.5735;
export const ml = (oz: number) => oz * ML_PER_OUNCE;
export const ounces = (mL: number) => mL / ML_PER_OUNCE;
export const pounds = (kg: number) => kg * 2.20462;
export const kgFromPounds = (lb: number) => lb / 2.20462;
export const inches = (cm: number) => cm / 2.54;
export const cmFromInches = (inch: number) => inch * 2.54;
export const fahrenheit = (c: number) => (c * 9) / 5 + 32;
export const celsius = (f: number) => ((f - 32) * 5) / 9;
/** A reading in the unit shown, and back to °C for storing. */
export const shownTemperature = (c: number) => (usesCelsius() ? c : fahrenheit(c));
export const storedTemperature = (shown: number) => (usesCelsius() ? shown : celsius(shown));

/** Up to `digits` decimals, no trailing zeros. */
export const num = (value: number, digits: number) =>
  value.toLocaleString(undefined, { maximumFractionDigits: digits, useGrouping: false });

/** "90 mL" or "3 oz" */
export const volume = (mL: number) => (usesMillilitres() ? `${num(mL, 0)} mL` : `${num(ounces(mL), 1)} oz`);

/** "4.21 kg" or "9 lb 4 oz" */
export function weight(kg: number) {
  if (usesMetric()) return `${num(kg, 2)} kg`;
  const totalOz = Math.round(pounds(kg) * 16);
  const lb = Math.floor(totalOz / 16);
  const oz = totalOz % 16;
  return oz === 0 ? `${lb} lb` : `${lb} lb ${oz} oz`;
}

/** "54.5 cm" or "21.5 in" (inches to the nearest 0.05) */
export const length = (cm: number) =>
  usesMetric() ? `${num(cm, 1)} cm` : `${num(Math.round(inches(cm) * 20) / 20, 2)} in`;

/** "37.8 °C" or "100.1 °F" */
export const temperature = (c: number) => (usesCelsius() ? `${num(c, 1)} °C` : `${num(fahrenheit(c), 1)} °F`);

export const volumeUnit = () => (usesMillilitres() ? 'mL' : 'oz');
export const lengthUnit = () => (usesMetric() ? 'cm' : 'in');
export const temperatureUnit = () => (usesCelsius() ? '°C' : '°F');

/** A signed change: "+250 g", "+1.25 kg" or "+8 oz", "+1 lb 2 oz". */
export function weightChange(kg: number) {
  const sign = kg < 0 ? '−' : '+';
  if (usesMetric()) {
    const g = Math.abs(kg) * 1000;
    return g < 1000 ? `${sign}${num(g, 0)} g` : `${sign}${num(g / 1000, 2)} kg`;
  }
  const totalOz = Math.round(Math.abs(pounds(kg)) * 16);
  const lb = Math.floor(totalOz / 16);
  const oz = totalOz % 16;
  if (lb === 0) return `${sign}${oz} oz`;
  return oz === 0 ? `${sign}${lb} lb` : `${sign}${lb} lb ${oz} oz`;
}

/** A signed change: "+1.5 cm" or "+0.5 in". */
export const lengthChange = (cm: number) => (cm < 0 ? '−' : '+') + length(Math.abs(cm));
