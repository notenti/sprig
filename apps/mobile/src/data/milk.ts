// How long milk keeps, from the CDC, and nothing else: these are the only limits Sprig shows, and it makes no other
// claim about milk. A bottle timer starts when the feed does, so a bottle's use-by is counted from its start.
//
// Breast milk: "Once breast milk is brought to room temperature or warmed, use it within 2 hours", and leftover
// milk within 2 hours after the feed. CDC, Breast Milk Storage and Preparation (reviewed March 25, 2026):
// https://www.cdc.gov/breastfeeding/breast-milk-preparation-and-storage/handling-breastmilk.html
//
// Formula: "use prepared infant formula within 2 hours of preparation and within one hour from when feeding
// begins", and throw out what's left after the feed. CDC, Infant Formula Preparation and Storage (May 14, 2026):
// https://www.cdc.gov/infant-toddler-nutrition/formula-feeding/preparation-and-storage.html
import type { BottleContents, EventEntry } from './schema';

const HOUR = 3_600_000;

/** How long a bottle keeps from the start of the feed. */
export const BOTTLE_USE_WITHIN: Record<BottleContents, number> = { breastMilk: 2 * HOUR, formula: 1 * HOUR };

/** When a bottle being fed should be used by, or null when its contents aren't known. */
export function bottleUseBy(bottle: Pick<EventEntry, 'at' | 'contents'>): number | null {
  return bottle.contents ? bottle.at + BOTTLE_USE_WITHIN[bottle.contents] : null;
}

/** The CDC's rule for a bottle, in a few words, for the reminder. */
export function bottleRule(contents: BottleContents): string {
  return contents === 'formula' ? 'The CDC says to use formula within 1 hour of starting a feed and throw out what’s left.' : 'The CDC says to use warmed or room-temperature breast milk within 2 hours.';
}
