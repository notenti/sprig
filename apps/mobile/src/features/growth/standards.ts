// WHO Child Growth Standards, birth to 24 months, by the LMS method:
// z = ((x / M)^L − 1) / (L·S), and back again x = M·(1 + L·S·z)^(1/L).
import type { BabySex } from '../../data/schema';
import { TABLE, type GrowthMetric } from './standardsData';

export type { GrowthMetric } from './standardsData';
export type LMS = { l: number; m: number; s: number };

/** The charts cover birth to 24 months. */
export const MAX_MONTHS = 24;
const MONTH_MS = 30.4375 * 86_400_000;

/** Age in months the way the WHO tables count them (average month length). */
export const months = (birth: number, at: number) => (at - birth) / MONTH_MS;
export const dateAtMonths = (birth: number, m: number) => birth + m * MONTH_MS;

/** LMS at a fractional age, interpolated between the monthly rows. Null outside 0–24 months. */
export function lms(metric: GrowthMetric, sex: BabySex, m: number): LMS | null {
  if (!(m >= 0 && m <= MAX_MONTHS)) return null;
  const rows = TABLE[sex][metric];
  const i = Math.min(Math.floor(m), rows.length - 2);
  const t = m - i;
  const [a, b] = [rows[i], rows[i + 1]];
  return {
    l: a[0] + (b[0] - a[0]) * t,
    m: a[1] + (b[1] - a[1]) * t,
    s: a[2] + (b[2] - a[2]) * t,
  };
}

export const zScore = (p: LMS, x: number) =>
  Math.abs(p.l) < 1e-9 ? Math.log(x / p.m) / p.s : ((x / p.m) ** p.l - 1) / (p.l * p.s);
export const valueAt = (p: LMS, z: number) =>
  Math.abs(p.l) < 1e-9 ? p.m * Math.exp(p.s * z) : p.m * (1 + p.l * p.s * z) ** (1 / p.l);

/** Abramowitz and Stegun 7.1.26, good to 1.5e-7: plenty for a whole percentile. */
function erf(x: number) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

/** 0–100. */
export const percentile = (z: number) => 50 * (1 + erf(z / Math.SQRT2));

/** z-scores for the curves drawn behind a chart: 3rd, 15th, 85th and 97th percentiles. */
export const Z = { p3: -1.8808, p15: -1.0364, p85: 1.0364, p97: 1.8808 };

/** "62nd percentile", "Below the 1st percentile". */
export function describePercentile(p: number) {
  if (p < 1) return 'Below the 1st percentile';
  if (p > 99) return 'Above the 99th percentile';
  const n = Math.round(p);
  const suffix =
    n % 100 >= 11 && n % 100 <= 13 ? 'th' : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th');
  return `${n}${suffix} percentile`;
}
