// "Ask the doctor": things to ask at the next visit, noted any time from the + sheet. Each is a `question` entry
// (its text, and `askedAt` once it's asked), so it syncs, backs up and exports like the rest of the baby's log.
import type { Entry, EventEntry } from './schema';

export const isQuestion = (e: Entry): e is EventEntry & { kind: 'question' } => e.kind === 'question';

/** Still to ask, in the order they were noted. */
export const toAsk = (log: readonly Entry[]) =>
  log.filter((e) => isQuestion(e) && e.askedAt === null).sort((a, b) => a.at - b.at) as EventEntry[];

/** Asked, the latest first. */
export const asked = (log: readonly Entry[]) =>
  (log.filter((e) => isQuestion(e) && e.askedAt !== null) as EventEntry[]).sort((a, b) => b.askedAt! - a.askedAt!);

/** "2 to ask", or "Nothing to ask yet". */
export function questionsCaption(log: readonly Entry[]) {
  const n = toAsk(log).length;
  return n ? `${n} to ask` : 'Nothing to ask yet';
}
