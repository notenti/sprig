// The first weeks, day by day of life: feeds, wet diapers and weight against birth weight. Shown on Baby and in
// the doctor report while the baby is under three weeks old. Only numbers: no norms, no judgments.
// Day 1 is the day of birth (the birth date is a calendar day, so days of life are calendar days too).
import { isDiaper } from './model';
import { addDays, dayCounts, onDay, startOfDay } from './queries';
import type { Entry, EventEntry } from './schema';

/** Shown through day 21 of life: under about three weeks old. */
export const FIRST_WEEKS_DAYS = 21;

export type FirstDay = {
  /** 1 on the day of birth. */
  dayOfLife: number;
  /** Local midnight that day. */
  day: number;
  /** Still going: today. */
  today: boolean;
  /** Nursing feeds and finished bottles; null when none were logged that day (not tracked, not none). */
  feeds: number | null;
  /** Diapers with pee in them; null when no diaper was logged that day, so a day of only dry or poop diapers is 0. */
  wet: number | null;
  /** The day's last weight, and its change from birth weight in percent (null without a birth weight). */
  weight: { kg: number; change: number | null } | null;
};

export type FirstWeeks = {
  /** Day of life today. */
  dayOfLife: number;
  /** The first weight measured on the day of birth, or null. */
  birthWeightKG: number | null;
  /** Day 1 first. */
  days: FirstDay[];
};

/** Day of life (1 on the birth date) at `t`. */
export const dayOfLife = (birth: number, t: number) => Math.round((startOfDay(t) - startOfDay(birth)) / 86_400_000) + 1;

/** The first weeks for a baby born on `birth`, or null once past day 21 (or before birth). The log is newest first. */
export function firstWeeks(log: readonly Entry[], birth: number | null, now = Date.now()): FirstWeeks | null {
  if (birth === null) return null;
  const today = dayOfLife(birth, now);
  if (today < 1 || today > FIRST_WEEKS_DAYS) return null;
  const weights = log
    .filter((e): e is EventEntry => e.kind === 'growth' && e.weightKG != null)
    .sort((a, b) => a.at - b.at);
  const first = startOfDay(birth);
  const atBirth = weights.find((w) => w.at >= first && w.at < addDays(first, 1));
  const birthWeightKG = atBirth?.weightKG ?? null;
  const days: FirstDay[] = [];
  for (let n = 1; n <= today; n++) {
    const day = addDays(first, n - 1);
    const entries = onDay(log as Entry[], day);
    const counts = dayCounts(entries);
    const diapers = entries.filter(isDiaper);
    const last = weights.filter((w) => w.at >= day && w.at < addDays(day, 1)).at(-1);
    days.push({
      dayOfLife: n,
      day,
      today: n === today,
      feeds: counts.feeds > 0 ? counts.feeds : null,
      wet: diapers.length > 0 ? diapers.filter((d) => d.pee).length : null,
      weight: last
        ? {
            kg: last.weightKG!,
            change: birthWeightKG ? ((last.weightKG! - birthWeightKG) / birthWeightKG) * 100 : null,
          }
        : null,
    });
  }
  return { dayOfLife: today, birthWeightKG, days };
}

/** "−6.8%", "+1.2%", "0%": a change from birth weight, to a tenth of a percent. */
export function percentChange(change: number) {
  const rounded = Math.round(change * 10) / 10;
  if (rounded === 0) return '0%';
  return `${rounded < 0 ? '−' : '+'}${Math.abs(rounded).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}
