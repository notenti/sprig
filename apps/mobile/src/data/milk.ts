// How long milk keeps, from the CDC, and nothing else: these are the only limits Sprig shows, and it makes no other
// claim about milk. A bottle timer starts when the feed does, so a bottle's use-by is counted from its start.
//
// Breast milk: "Once breast milk is brought to room temperature or warmed, use it within 2 hours", and leftover
// milk within 2 hours after the feed. CDC, Breast Milk Storage and Preparation (reviewed March 25, 2026):
// https://www.cdc.gov/breastfeeding/breast-milk-preparation-and-storage/handling-breastmilk.html
//
// Freezer: "In the freezer for about 6 months is best; up to 12 months is acceptable", and use the oldest first.
// Same page as above. Sprig counts a bag's age from when it was pumped.
//
// Formula: "use prepared infant formula within 2 hours of preparation and within one hour from when feeding
// begins", and throw out what's left after the feed. CDC, Infant Formula Preparation and Storage (May 14, 2026):
// https://www.cdc.gov/infant-toddler-nutrition/formula-feeding/preparation-and-storage.html
import type { BottleContents, EventEntry } from './schema';

const HOUR = 3_600_000;

/** How long a bottle keeps from the start of the feed. */
export const BOTTLE_USE_WITHIN: Record<BottleContents, number> = {
  breastMilk: 2 * HOUR,
  formula: 1 * HOUR,
  // Once formula is in it, a bottle keeps as formula does.
  mixed: 1 * HOUR,
};

/** When a bottle being fed should be used by, or null when its contents aren't known. */
export function bottleUseBy(bottle: Pick<EventEntry, 'at' | 'contents'>): number | null {
  return bottle.contents ? bottle.at + BOTTLE_USE_WITHIN[bottle.contents] : null;
}

/** The CDC's rule for a bottle, in a few words, for the reminder. */
export function bottleRule(contents: BottleContents): string {
  return contents !== 'breastMilk'
    ? 'The CDC says to use formula within 1 hour of starting a feed and throw out what’s left.'
    : 'The CDC says to use warmed or room-temperature breast milk within 2 hours.';
}

const DAY = 24 * HOUR;
/** A frozen bag is best used within about 6 months of pumping, and within 12 at most (CDC, as above). */
export const FREEZER_BEST_MONTHS = 6;
export const FREEZER_LIMIT_MONTHS = 12;

/** The date `months` calendar months after `at`. */
export function monthsAfter(at: number, months: number): number {
  const d = new Date(at);
  d.setMonth(d.getMonth() + months);
  return d.getTime();
}

/** How a frozen bag stands by the CDC's freezer times: fine, past the best 6 months, or past the 12-month limit. */
export function freezerAge(pumpedAt: number, now: number): 'fine' | 'pastBest' | 'pastLimit' {
  if (now >= monthsAfter(pumpedAt, FREEZER_LIMIT_MONTHS)) return 'pastLimit';
  if (now >= monthsAfter(pumpedAt, FREEZER_BEST_MONTHS)) return 'pastBest';
  return 'fine';
}

/** Whole days since a bag was pumped. */
export const daysOld = (pumpedAt: number, now: number) => Math.max(0, Math.floor((now - pumpedAt) / DAY));
