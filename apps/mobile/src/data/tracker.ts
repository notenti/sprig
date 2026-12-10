// The only writer. Every change to the log goes through here (the Swift app's Tracker rule), as
// one TinyBase transaction. Widgets are refreshed by `widgets/publish.ts`, which listens to every
// finished transaction, so changes that arrive by sync refresh them too.
//
// Writes use setPartialRow and never remove a row or cell: deletes are soft, "not set" is null.
import * as Shared from '@sprig/shared';
import { randomUUID as uuid } from 'expo-crypto';
import { entries, entry } from './log';
import { other, runningSegment, totalSeconds, type DiaperKind, hasPee, hasPoop } from './model';
import { activeFeed, runningEvent, suggestedSide } from './queries';
import {
  dateKey,
  entryToRow,
  isEntryId,
  TABLE,
  VALUES,
  type BabySex,
  type BottleContents,
  type DiaperEntry,
  type Entry,
  type EventEntry,
  type EventKind,
  type FeedEntry,
  type Segment,
  type Side,
} from './schema';
import { store } from './store';

/** A new row id: a lowercase UUID, which the server requires. */
const newId = () => uuid().toLowerCase();

const write = (e: Entry) => store.setPartialRow(TABLE, e.id, entryToRow(e) as Record<string, never>);

/** A blank event of a kind: every field present, nothing set. */
export function blankEvent(kind: EventKind, at = Date.now()): EventEntry {
  return {
    id: newId(),
    kind,
    at,
    note: '',
    amountML: null,
    contents: null,
    leftML: null,
    rightML: null,
    durationSeconds: null,
    name: '',
    dose: '',
    temperatureC: null,
    method: null,
    weightKG: null,
    lengthCM: null,
    headCM: null,
  };
}

export type DiaperFields = Omit<DiaperEntry, 'id' | 'kind' | 'pee' | 'poop'> & { type: DiaperKind };

// MARK: Diapers

export function saveDiaper(id: string | null, f: DiaperFields) {
  const pee = hasPee(f.type);
  const poop = hasPoop(f.type);
  write({
    id: id ?? newId(),
    kind: 'diaper',
    at: f.at,
    note: f.note,
    pee,
    poop,
    // Clear what doesn't belong to the type, so an edit never leaves stray values.
    peeAmount: pee ? f.peeAmount : null,
    poopAmount: poop ? f.poopAmount : null,
    poopColor: poop ? f.poopColor : null,
    poopConsistency: poop ? f.poopConsistency : null,
  });
}

/** One tap from a widget: a diaper now, nothing else set. With an `id` (a queued iPhone widget
 *  tap) it is written once: a row with that id already there, even deleted, is left alone. */
export function logDiaper(type: DiaperKind, at = Date.now(), id?: string) {
  if (id && (!isEntryId(id) || store.hasRow(TABLE, id))) return;
  saveDiaper(id ?? null, { type, at, note: '', peeAmount: null, poopAmount: null, poopColor: null, poopConsistency: null });
}

// MARK: Bottle, pumping, medicine, temperature, growth, tummy time, bath

/** Saves an event as given. The editor clears fields that belong to other kinds. */
export function saveEvent(e: EventEntry) {
  write(e);
}

export function startTummyTime(now = Date.now()) {
  if (runningEvent(entries(), 'tummyTime')) return;
  write(blankEvent('tummyTime', now));
}

export function stopTummyTime(now = Date.now()) {
  const running = runningEvent(entries(), 'tummyTime');
  if (!running) return;
  write({ ...running, durationSeconds: Math.max(1, (now - running.at) / 1000) });
}

/** Time a bottle as it happens: it has no amount until it's finished in the bottle sheet. */
export function startBottle(contents: BottleContents, now = Date.now()) {
  if (runningEvent(entries(), 'bottle')) return;
  write({ ...blankEvent('bottle', now), contents });
}

export function discardBottle() {
  const running = runningEvent(entries(), 'bottle');
  if (running) remove(running.id);
}

// MARK: Nursing

const setSegments = (feed: FeedEntry, segments: Segment[], endAt: number | null = feed.endAt) =>
  write({ ...feed, segments, endAt });

/** Ends the running turn, if any. */
const closed = (feed: FeedEntry, now: number): Segment[] =>
  feed.segments.map((s) => (s.end === null ? { ...s, end: now } : s));

function begin(side: Side, now: number) {
  write({ id: newId(), kind: 'feed', at: now, note: '', endAt: null, segments: [{ side, start: now, end: null }] });
}

/** The main side button: start, switch to the other side, or pause the running side. */
export function tap(side: Side, now = Date.now()) {
  const feed = activeFeed(entries());
  if (!feed) return begin(side, now);
  const running = runningSegment(feed);
  const segments = closed(feed, now);
  if (!running || running.side !== side) segments.push({ side, start: now, end: null });
  setSegments(feed, segments);
}

/** Start or switch to a side, never pausing. */
export function start(side: Side, now = Date.now()) {
  const feed = activeFeed(entries());
  if (!feed) return begin(side, now);
  if (runningSegment(feed)?.side === side) return;
  setSegments(feed, [...closed(feed, now), { side, start: now, end: null }]);
}

export function finish(now = Date.now()) {
  const feed = activeFeed(entries());
  if (!feed) return;
  const segments = closed(feed, now);
  const done = { ...feed, segments };
  if (totalSeconds(done, now) < 1) return remove(feed.id);
  setSegments(feed, segments, segments.at(-1)?.end ?? now);
}

export function discardActiveFeed() {
  const feed = activeFeed(entries());
  if (feed) remove(feed.id);
}

/** Create or rewrite a finished feed from per-side lengths in seconds (manual entry and edits). */
export function saveFeed(id: string | null, at: number, firstSide: Side, left: number, right: number, note: string) {
  const segments: Segment[] = [];
  let t = at;
  for (const side of [firstSide, other(firstSide)]) {
    const secs = side === 'left' ? left : right;
    if (secs <= 0) continue;
    segments.push({ side, start: t, end: t + secs * 1000 });
    t += secs * 1000;
  }
  write({ id: id ?? newId(), kind: 'feed', at, note, endAt: t, segments });
}

// MARK: Any entry

/** Replaces an entry's note and leaves everything else as it was. */
export function setNote(id: string, note: string) {
  if (entry(id)) store.setCell(TABLE, id, 'note', note);
}

/** Soft delete: the row stays, marked deleted, so the delete syncs and nothing vanishes by accident. */
export function remove(id: string) {
  store.setCell(TABLE, id, 'deleted', true);
}

export const suggested = () => suggestedSide(entries());

// MARK: Baby

export function setBaby(values: { name?: string; birthDate?: number | null; sex?: BabySex | null }) {
  store.transaction(() => {
    if (values.name !== undefined) store.setValue(VALUES.babyName, values.name);
    if (values.birthDate !== undefined) store.setValue(VALUES.babyBirthDate, (values.birthDate == null ? null : dateKey(values.birthDate)) as never);
    if (values.sex !== undefined) store.setValue(VALUES.babySex, values.sex as never);
  });
}

// MARK: Moving over from the Swift app

/**
 * Adds the Swift app's entries (read by @sprig/shared's readSwiftExport) in one transaction. An id
 * this log already has, even a deleted one, is left as it is, so importing the same file twice
 * changes nothing and an edit made here since is kept. The birth date and sex fill only what is
 * empty here. Returns the ids it added.
 */
export function importEntries(list: readonly Shared.Entry[], baby: { birthDate: string | null; sex: BabySex | null }): string[] {
  const added: string[] = [];
  store.transaction(() => {
    for (const e of list) {
      if (store.hasRow(TABLE, e.id)) continue;
      store.setPartialRow(TABLE, e.id, Shared.entryToRow(e) as Record<string, never>);
      added.push(e.id);
    }
    if (baby.birthDate != null && store.getValue(VALUES.babyBirthDate) == null) store.setValue(VALUES.babyBirthDate, baby.birthDate as never);
    if (baby.sex != null && store.getValue(VALUES.babySex) == null) store.setValue(VALUES.babySex, baby.sex as never);
  });
  return added;
}
