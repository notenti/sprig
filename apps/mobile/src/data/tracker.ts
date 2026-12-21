// The only writer. Every change to the log goes through here, as
// one TinyBase transaction. Widgets are refreshed by `widgets/publish.ts`, which listens to every
// finished transaction, so changes that arrive by sync refresh them too.
//
// Writes use setPartialRow and never remove a row or cell: deletes are soft, "not set" is null.
import { randomUUID as uuid } from 'expo-crypto';
import { entries, entriesTable, entry } from './log';
import { other, nextStartSide, runningSegment, totalSeconds, type DiaperKind, hasPee, hasPoop } from './model';
import {
  activeFeed,
  canResumeFeed,
  canResumeSleep,
  lastEvent,
  lastFinishedFeed,
  runningEvent,
  suggestedSide,
} from './queries';
import {
  DAY_NOTES,
  dayNoteId,
  MAX_TEXT,
  MEDICINES,
  medicineToRow,
  MILESTONES,
  milestoneTickToRow,
  MILK_BAGS,
  milkBagToRow,
  REMINDERS,
  reminderToRow,
  timesCell,
  type EntryId,
  type Medicine,
} from '@sprig/shared';
import { authorCells } from './author';
import { zoneCells } from './zone';
import { currentBaby } from './babies';
import { DOCTOR_FIELDS, DOCTOR_VALUES, type DoctorDetails } from './doctor';
import { DEFAULT_NIGHT, nightHours, type NightHours } from './night';
import { faceToCell, type Face } from './face';
import {
  dateKey,
  entryToRow,
  isEntryId,
  BABIES,
  VALUES,
  type BabyColor,
  type BabySex,
  type BottleContents,
  type DiaperEntry,
  type Entry,
  type EventEntry,
  type EventKind,
  type FeedEntry,
  type PottyOutcome,
  resettlesCell,
  type Segment,
  type Side,
  type SleepResettle,
} from './schema';
import { store } from './store';

/** A new row id: a lowercase UUID, which the server requires. */
const newId = () => uuid().toLowerCase();

/** Writes to the shown baby's log. A new entry also says who logged it and in what zone; an edit never changes those. */
function write(e: Entry) {
  const table = entriesTable();
  const by = store.hasRow(table, e.id) ? {} : { ...authorCells(), ...zoneCells() };
  store.setPartialRow(table, e.id, { ...entryToRow(e), ...by });
}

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
    place: null,
    sleepQuality: null,
    sleepType: null,
    resettles: [],
    foods: '',
    solidsAmount: null,
    reaction: null,
    possibleAllergy: null,
    pee: false,
    poop: false,
    outcome: null,
    prompted: null,
    text: '',
    askedAt: null,
    lot: null,
    wellVisit: null,
    symptom: null,
  };
}

export type DiaperFields = Omit<DiaperEntry, 'id' | 'kind' | 'pee' | 'poop'> & {
  type: DiaperKind;
};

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
    leak: f.leak,
  });
}

/** One tap from a widget: a diaper now, nothing else set. With an `id` (a queued iPhone widget
 *  tap) it is written once: a row with that id already there, even deleted, is left alone. A running sleep ends
 *  then: the baby is awake. */
export function logDiaper(type: DiaperKind, at = Date.now(), id?: string) {
  if (id && (!isEntryId(id) || store.hasRow(entriesTable(), id))) return;
  store.transaction(() => {
    saveDiaper(id ?? null, {
      type,
      at,
      note: '',
      peeAmount: null,
      poopAmount: null,
      poopColor: null,
      poopConsistency: null,
      leak: null,
    });
    wake(at);
  });
}

/** A detail picked on Today's Diaper row, after the diaper was logged. */
export type DiaperDetail = Partial<Pick<DiaperEntry, 'peeAmount' | 'poopAmount' | 'poopColor'>>;

/**
 * Fills in details of a diaper already logged (Today's Diaper row asks for them after Pee or Poop). Only the cells
 * given are written, and only those that belong to it: a pee amount on a pee diaper, a poop's on a poop. A diaper
 * deleted meanwhile (Undo, or a partner) is left alone.
 */
export function setDiaperDetail(id: string, detail: DiaperDetail) {
  const e = entry(id);
  if (!e || e.kind !== 'diaper') return;
  const cells: DiaperDetail = {};
  if (detail.peeAmount !== undefined && e.pee) cells.peeAmount = detail.peeAmount;
  if (detail.poopAmount !== undefined && e.poop) cells.poopAmount = detail.poopAmount;
  if (detail.poopColor !== undefined && e.poop) cells.poopColor = detail.poopColor;
  if (Object.keys(cells).length) store.setPartialRow(entriesTable(), id, cells);
}

// MARK: Bottle, pumping, medicine, temperature, growth, tummy time, bath

/** Saves an event as given. The editor clears fields that belong to other kinds. */
export function saveEvent(e: EventEntry) {
  write(e);
}

/** Starts a timer (tummy time, sleep or pumping); one of each kind runs at a time. Tummy time ends a running sleep.
 *  Pumping ends in its sheet, where what was pumped goes in. */
export function startTimer(kind: 'tummyTime' | 'sleep' | 'pump', now = Date.now()) {
  if (runningEvent(entries(), kind)) return;
  store.transaction(() => {
    write(blankEvent(kind, now));
    if (kind === 'tummyTime') wake(now);
  });
}

// MARK: Waking

/** A sleep ended because something the baby is awake for started (a feed, a bottle, a diaper, the potty, tummy time):
 *  its id and when it ended, for Today's Undo. */
export type Woke = { id: string; at: number };
const wokeListeners = new Set<(w: Woke) => void>();

/** Hears each sleep ended by `wake`. Returns the unsubscribe. */
export function onWoke(listener: (w: Woke) => void) {
  wokeListeners.add(listener);
  return () => void wokeListeners.delete(listener);
}

/**
 * Something the baby is awake for started at `at`, live (a tap now, or a widget tap queued then): a sleep running since
 * before then ends there. Entries saved from an editor never call this: one put in from earlier says nothing about now.
 */
function wake(at: number) {
  const sleep = runningEvent(entries(), 'sleep');
  if (!sleep || at <= sleep.at) return;
  write({ ...sleep, durationSeconds: Math.max(1, (at - sleep.at) / 1000) });
  for (const l of wokeListeners) l({ id: sleep.id, at });
}

/** Under this long between Woke up and Keep sleeping, the tap was a mistake; from here on the baby was up a while. */
const KEPT_AWAKE_MS = 30_000;

/** Keep sleeping, up to a few minutes after `wake`: the sleep runs again, as long as it still ended where `wake` put it
 *  and no other sleep has started since. A tap by mistake leaves no trace; after half a minute or more the time up is
 *  kept as a resettle ("Resettled 4m"), so the record shows the baby stirred and went back down. */
export function keepSleeping(w: Woke, now = Date.now()) {
  const e = entry(w.id);
  if (!e || e.kind !== 'sleep' || runningEvent(entries(), 'sleep')) return;
  if (e.durationSeconds === null || Math.abs(e.at + e.durationSeconds * 1000 - w.at) > 1000) return;
  const up = now - w.at >= KEPT_AWAKE_MS;
  store.setPartialRow(entriesTable(), w.id, {
    durationSeconds: null,
    ...(up && { resettles: resettlesCell([...e.resettles, { start: w.at, end: now, helped: [] }]) }),
  });
}

/** A sleep set going again from Today so far (`resumeSleep`): its id and how long it was, for Undo. */
export type Resumed = { id: string; durationSeconds: number };
const resumedListeners = new Set<(r: Resumed) => void>();

/** Hears each sleep set going again by `resumeSleep`. Returns the unsubscribe. */
export function onResumed(listener: (r: Resumed) => void) {
  resumedListeners.add(listener);
  return () => void resumedListeners.delete(listener);
}

/**
 * A sleep stopped by mistake runs again, as if it was never stopped: the time since it ended counts as asleep. Only
 * when `canResumeSleep` says so (the latest sleep). Its start and details stay, and so does anything logged since.
 */
export function resumeSleep(id: string, now = Date.now()) {
  const e = entry(id);
  if (!e || !canResumeSleep(entries(), e, now) || e.durationSeconds === null) return;
  const r = { id, durationSeconds: e.durationSeconds };
  store.setPartialRow(entriesTable(), id, { durationSeconds: null });
  for (const l of resumedListeners) l(r);
}

/** Undo for `resumeSleep`: the sleep ends where it had, if it's still running. */
export function unresumeSleep(r: Resumed) {
  const e = entry(r.id);
  if (!e || e.kind !== 'sleep' || e.durationSeconds !== null) return;
  store.setPartialRow(entriesTable(), r.id, { durationSeconds: r.durationSeconds });
}

export function stopTimer(kind: 'tummyTime' | 'sleep', now = Date.now()) {
  const running = runningEvent(entries(), kind);
  if (!running) return;
  write({ ...running, durationSeconds: Math.max(1, (now - running.at) / 1000) });
}

/** A running timer (sleep, tummy time, a bottle) began earlier than it was started: moves its start to `at`. */
export function moveStart(id: string, at: number) {
  const e = entry(id);
  if (!e || e.kind === 'feed' || e.kind === 'diaper' || e.durationSeconds !== null || at > Date.now()) return;
  store.setPartialRow(entriesTable(), id, { at: Math.max(0, at) });
}

/** Where a sleep was and how it went, picked on Today. Only the cells given are written. */
export function setSleepDetail(id: string, detail: Partial<Pick<EventEntry, 'place' | 'sleepQuality'>>) {
  const e = entry(id);
  if (!e || e.kind !== 'sleep' || !Object.keys(detail).length) return;
  store.setPartialRow(entriesTable(), id, detail);
}

/** A sleep's resettles, all of them. The list is one cell, so the whole list is written. */
export function setResettles(id: string, resettles: readonly SleepResettle[]) {
  const e = entry(id);
  if (!e || e.kind !== 'sleep') return;
  store.setPartialRow(entriesTable(), id, { resettles: resettlesCell(resettles) });
}

/** One more time the baby was settled back down during a sleep. */
export function addResettle(id: string, resettle: SleepResettle) {
  const e = entry(id);
  if (!e || e.kind !== 'sleep') return;
  setResettles(id, [...e.resettles, resettle]);
}

export const startTummyTime = (now = Date.now()) => startTimer('tummyTime', now);
export const stopTummyTime = (now = Date.now()) => stopTimer('tummyTime', now);
/** A sleep that was missed, added afterwards from History: a start and an end, both past. Returns its id. */
export function logPastSleep(at: number, end: number): string {
  const e = { ...blankEvent('sleep', at), durationSeconds: Math.max(60, (end - at) / 1000) };
  write(e);
  return e.id;
}

export const startSleep = (now = Date.now()) => startTimer('sleep', now);
export const stopSleep = (now = Date.now()) => stopTimer('sleep', now);

/** Time a bottle as it happens: it has no amount until it's finished in the bottle sheet. */
export function startBottle(contents: BottleContents, now = Date.now()) {
  if (runningEvent(entries(), 'bottle')) return;
  store.transaction(() => {
    write({ ...blankEvent('bottle', now), contents });
    wake(now);
  });
}

/**
 * A finished bottle logged in one go, from the Apple Watch: its amount and what was in it, at `at`. Like `logDiaper`,
 * with the id the watch gave it, so a tap sent twice is written once. A running sleep ends then: the baby is awake.
 */
export function logBottle(amountML: number, contents: BottleContents | null, at = Date.now(), id?: string) {
  if (id && (!isEntryId(id) || store.hasRow(entriesTable(), id))) return;
  if (!(amountML > 0)) return;
  store.transaction(() => {
    write({ ...blankEvent('bottle', at), ...(id ? { id } : {}), amountML, contents });
    wake(at);
  });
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

/** A new feed: the baby is awake, so a running sleep ends. */
function begin(side: Side, now: number) {
  store.transaction(() => {
    write({
      id: newId(),
      kind: 'feed',
      at: now,
      note: '',
      endAt: null,
      segments: [{ side, start: now, end: null }],
      nextSide: null,
      amountML: null,
    });
    wake(now);
  });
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

/**
 * A feed finished by mistake keeps going, as if Done was never tapped: a side that was running at Done runs on from
 * where it was (the time since counts as fed), and a feed that was paused comes back paused. Only when
 * `canResumeFeed` says so. A side picked for the next feed goes with it: this feed isn't over.
 */
export function keepFeeding(id: string, now = Date.now()) {
  const e = entry(id);
  if (!e || !canResumeFeed(entries(), e, now)) return;
  const last = e.segments.length - 1;
  const running = e.segments[last].end === e.endAt;
  const segments = e.segments.map((s, k) => (k === last && running ? { ...s, end: null } : s));
  write({ ...e, segments, endAt: null, nextSide: null });
}

/** What a weighed feed took (mL), or null to clear it. Leaves its sides as they were. */
export function setFeedAmount(id: string, amountML: number | null) {
  const e = entry(id);
  if (e?.kind !== 'feed' || e.amountML === amountML) return;
  store.setPartialRow(entriesTable(), id, { amountML });
}

/** After Done: the side the next feed starts on, picked by the parent. Kept on the last finished feed, so it syncs and
 * the widgets, Bedside and the other phone follow it until the next feed ends. */
export function pickNextSide(side: Side) {
  const feed = lastFinishedFeed(entries());
  if (!feed || feed.nextSide === side || (!feed.nextSide && nextStartSide(feed) === side)) return;
  write({ ...feed, nextSide: side });
}

/** The running feed's start set to `at` (earlier, or back again): its first turn starts then. Never after that turn
 * ended or after now. */
export function moveFeedStart(at: number) {
  const feed = activeFeed(entries());
  if (!feed || !feed.segments.length) return;
  const [first, ...rest] = feed.segments;
  const start = Math.max(0, Math.min(at, (first.end ?? Date.now()) - 1000, Date.now()));
  write({ ...feed, at: start, segments: [{ ...first, start }, ...rest] });
}

/** The latest turn on `side` in the running feed, and the turn before it, if any. */
export function turnOf(feed: FeedEntry, side: Side) {
  const i = feed.segments.map((s) => s.side).lastIndexOf(side);
  return i < 0 ? null : { i, turn: feed.segments[i], before: i > 0 ? feed.segments[i - 1] : null };
}

/** How far back `side`'s latest turn can start (or a switch to it can be put), in ms: never before the turn ahead of it
 * has run a minute. Null for no limit (the feed's first turn). */
export function earliestFor(feed: FeedEntry, side: Side): number | null {
  const t = turnOf(feed, side);
  const ahead = t ? t.before : (feed.segments.at(-1) ?? null);
  return ahead ? ahead.start + 60_000 : null;
}

/**
 * When `side` started, set to `at`, in the running feed. Its first turn is the feed's start. A later turn starts then,
 * and the turn before it ends then: they meet, so the time comes from (or goes back to) the side before.
 */
export function moveSideStart(side: Side, at: number) {
  const feed = activeFeed(entries());
  const t = feed && turnOf(feed, side);
  if (!feed || !t) return;
  if (t.i === 0) return moveFeedStart(at);
  const before = t.before!;
  // Between a minute into the turn before (or as far as it has gone) and a second before this turn ends (or now).
  const latest = Math.min(t.turn.end ?? Date.now(), Date.now()) - 1000;
  const start = Math.min(latest, Math.max(Math.min(earliestFor(feed, side) ?? 0, latest), at));
  // Turns that met still meet; a pause between them is only eaten into, never made.
  const meets = before.end !== null && before.end >= t.turn.start;
  const segments = feed.segments.map((s, k) =>
    k === t.i ? { ...s, start } : k === t.i - 1 && (meets || (s.end ?? Infinity) > start) ? { ...s, end: start } : s,
  );
  setSegments(feed, segments);
}

/** A switch to `side` that happened at `at`: the turn running then ends there, and `side` has been going since. */
export function switchAt(side: Side, at: number) {
  const feed = activeFeed(entries());
  const last = feed?.segments.at(-1);
  if (!feed || !last || last.side === side) return;
  // Never before the turn running then had a minute, and never later than now.
  const now = Date.now();
  const when = Math.min(now, Math.max(last.start + 60_000, at));
  const segments = feed.segments.map((s, k) =>
    k === feed.segments.length - 1 && (s.end === null || s.end > when) ? { ...s, end: when } : s,
  );
  setSegments(feed, [...segments, { side, start: when, end: null }]);
}

export function discardActiveFeed() {
  const feed = activeFeed(entries());
  if (feed) remove(feed.id);
}

/** Create or rewrite a finished feed from per-side lengths in seconds (manual entry and edits). */
export function saveFeed(
  id: string | null,
  at: number,
  firstSide: Side,
  left: number,
  right: number,
  note: string,
  amountML: number | null = null,
) {
  const segments: Segment[] = [];
  let t = at;
  for (const side of [firstSide, other(firstSide)]) {
    const secs = side === 'left' ? left : right;
    if (secs <= 0) continue;
    segments.push({ side, start: t, end: t + secs * 1000 });
    t += secs * 1000;
  }
  write({ id: id ?? newId(), kind: 'feed', at, note, endAt: t, segments, nextSide: null, amountML });
}

// MARK: Ask the doctor

/** Notes something to ask the doctor at the next visit. Returns its id, or null for empty text. */
export function addQuestion(text: string, at = Date.now()): string | null {
  const t = text.trim();
  if (!t) return null;
  const e = { ...blankEvent('question', at), text: t };
  write(e);
  return e.id;
}

/** Changes a question's wording, leaving when it was noted and whether it was asked. */
export function setQuestionText(id: string, text: string) {
  const e = entry(id);
  if (e?.kind === 'question' && text.trim()) store.setCell(entriesTable(), id, 'text', text.trim());
}

/** Marks a question asked (now, or `at`), or back to still to ask. */
export function markAsked(id: string, asked: boolean, at = Date.now()) {
  const e = entry(id);
  if (e?.kind !== 'question') return;
  store.setPartialRow(entriesTable(), id, { askedAt: asked ? at : null });
}

// MARK: Any entry

/** Replaces an entry's note and leaves everything else as it was. */
export function setNote(id: string, note: string) {
  if (entry(id)) store.setCell(entriesTable(), id, 'note', note);
}

/** Soft delete: the row stays, marked deleted, so the delete syncs and nothing vanishes by accident. */
export function remove(id: string) {
  // Only an entry of the baby shown: a stale id must not make a row without a kind.
  if (!store.hasRow(entriesTable(), id)) return;
  store.setCell(entriesTable(), id, 'deleted', true);
}

export const suggested = () => suggestedSide(entries());

/**
 * Adds imported entries to a baby's table in one transaction, each row written whole. A row that's already there
 * (imported before, or synced from a partner who imported the same file) is left exactly as it is.
 */
export function importEntries(
  table: string,
  rows: { id: string; row: Record<string, string | number | boolean | null> }[],
): number {
  let added = 0;
  store.transaction(() => {
    for (const { id, row } of rows) {
      if (!isEntryId(id) || store.hasRow(table, id)) continue;
      store.setPartialRow(table, id, row);
      added++;
    }
  });
  return added;
}

// MARK: Baby

/** Changes a baby's details: the first baby's are the store values, a further baby's its row of `babies`. */
export function setBaby(
  values: {
    name?: string;
    birthDate?: number | null;
    dueDate?: number | null;
    sex?: BabySex | null;
    color?: BabyColor;
    face?: Face;
  },
  babyId: string | null = null,
) {
  if (babyId !== null) {
    const row: Record<string, string | null> = {};
    // Like a color, a face is only ever set.
    if (values.face !== undefined) row.face = faceToCell(values.face);
    // A mark color is only ever set, never cleared: a Worker from before the cells refuses them, and null is never needed.
    if (values.color !== undefined) row.color = values.color;
    if (values.name !== undefined) row.name = values.name;
    if (values.birthDate !== undefined) row.birthDate = values.birthDate == null ? null : dateKey(values.birthDate);
    if (values.dueDate !== undefined) row.dueDate = values.dueDate == null ? null : dateKey(values.dueDate);
    if (values.sex !== undefined) row.sex = values.sex;
    if (store.hasRow(BABIES, babyId)) store.setPartialRow(BABIES, babyId, row);
    return;
  }
  store.transaction(() => {
    if (values.name !== undefined) store.setValue(VALUES.babyName, values.name);
    if (values.birthDate !== undefined)
      store.setValue(VALUES.babyBirthDate, values.birthDate == null ? null : dateKey(values.birthDate));
    if (values.dueDate !== undefined)
      store.setValue(VALUES.babyDueDate, values.dueDate == null ? null : dateKey(values.dueDate));
    if (values.sex !== undefined) store.setValue(VALUES.babySex, values.sex);
    if (values.color !== undefined) store.setValue(VALUES.babyColor, values.color);
    if (values.face !== undefined) store.setValue(VALUES.babyFace, faceToCell(values.face));
  });
}

/** Sets the household's pediatrician (Doctor's contact card). Empty text clears a detail. */
export function setDoctor(details: DoctorDetails) {
  store.transaction(() => {
    for (const key of DOCTOR_FIELDS) store.setValue(DOCTOR_VALUES[key], details[key].trim() || null);
  });
}

/** Adds a baby to the household, with its own empty log. Returns its id. */
export function addBaby(
  name: string,
  birthDate: number | null = null,
  more: {
    dueDate?: number | null;
    sex?: BabySex | null;
    createdAt?: number;
    face?: Face;
  } = {},
) {
  const id = newId();
  store.setPartialRow(BABIES, id, {
    name: name.trim(),
    birthDate: birthDate == null ? null : dateKey(birthDate),
    sex: more.sex ?? null,
    ...(more.dueDate != null ? { dueDate: dateKey(more.dueDate) } : null),
    ...(more.face ? { face: faceToCell(more.face) } : null),
    createdAt: more.createdAt ?? Date.now(),
    deleted: false,
  } as Record<string, unknown> as Record<string, never>);
  return id;
}

/** Soft delete, like entries: the baby's log stays in the store, out of sight. The first baby can't be removed. */
export function removeBaby(id: string) {
  if (store.hasRow(BABIES, id)) store.setCell(BABIES, id, 'deleted', true);
}

/** A pee, poop or both in the potty (or an accident), or a sit with nothing (`dry`), with one tap. Never twice for
 *  one id. `prompted` carries over from the last potty entry: whoever is training keeps their habit. */
export function logPotty(type: DiaperKind, outcome: PottyOutcome = 'potty', at = Date.now(), id?: string) {
  if (id && (!isEntryId(id) || store.hasRow(entriesTable(), id))) return;
  const e = blankEvent('potty', at);
  store.transaction(() => {
    write({
      ...e,
      id: id ?? e.id,
      pee: hasPee(type),
      poop: hasPoop(type),
      outcome,
      prompted: lastEvent(entries(), 'potty')?.prompted ?? null,
    });
    wake(at);
  });
}

/** What Today's toilet row logs: a diaper change, a sit on the potty or an accident. */
export type ToiletAct = 'diaper' | 'potty' | 'accident';

/** Today's toilet row: the act, then what happened, logged now. `dry` is a dry diaper, or a sit with nothing.
 *  Returns the new entry's id, for the row's Edit. */
export function logToilet(act: ToiletAct, result: DiaperKind, at = Date.now()): string {
  const id = newId();
  if (act === 'diaper') logDiaper(result, at, id);
  else logPotty(result, act === 'accident' ? 'accident' : 'potty', at, id);
  return id;
}

// MARK: Reminders

/** A one-off reminder for the household: what it's for and when. Returns its id. */
export function addReminder(at: number, title: string) {
  const id = newId();
  store.setPartialRow(
    REMINDERS,
    id,
    reminderToRow({
      id: id as EntryId,
      at,
      title: title.trim(),
      createdAt: Date.now(),
      deleted: false,
    }),
  );
  return id;
}

/** Soft delete, like entries: gone from every phone in the household. */
export function removeReminder(id: string) {
  if (store.hasRow(REMINDERS, id)) store.setCell(REMINDERS, id, 'deleted', true);
}

// MARK: Freezer stash

/** A bag into the freezer: how much (mL), when it was pumped, and the pump entry it came from, if any. Returns its id. */
export function addBag(amountML: number, pumpedAt: number, pumpId: string | null = null) {
  const id = newId() as EntryId;
  const row = milkBagToRow({
    id,
    amountML,
    pumpedAt,
    pumpId: pumpId ?? undefined,
    createdAt: Date.now(),
    deleted: false,
  });
  store.setPartialRow(MILK_BAGS, id, row);
  return id;
}

/** Changes a bag's amount or pumped date. Only the cells given are written. */
export function updateBag(id: string, f: { amountML?: number; pumpedAt?: number }) {
  if (!store.hasRow(MILK_BAGS, id)) return;
  const row: Record<string, number> = {};
  if (f.amountML !== undefined) row.amountML = f.amountML;
  if (f.pumpedAt !== undefined) row.pumpedAt = f.pumpedAt;
  store.setPartialRow(MILK_BAGS, id, row);
}

/** Takes a bag out of the freezer, used or thrown out; null puts it back in. */
export function takeOutBag(id: string, out: 'used' | 'thrownOut' | null, at = Date.now()) {
  if (!store.hasRow(MILK_BAGS, id)) return;
  store.setPartialRow(MILK_BAGS, id, { out, outAt: out ? at : null });
}

/** Soft delete, for a bag added by mistake: gone from every phone's stash. */
export function removeBag(id: string) {
  if (store.hasRow(MILK_BAGS, id)) store.setCell(MILK_BAGS, id, 'deleted', true);
}

// MARK: Medicines

/** On a schedule: its times of day (minutes after midnight), the course's first day (local midnight) and how many
 * days it lasts (null: ongoing). Null: as needed. */
export type MedicineSchedule = {
  times: number[];
  startDay: number;
  days: number | null;
};
type MedicineFields = {
  name: string;
  dose: string;
  gapHours: number | null;
  schedule?: MedicineSchedule | null;
};

/** The cells a schedule (or as needed, for null) is written as. */
const scheduleCells = (s: MedicineSchedule | null) => ({
  times: s ? timesCell(s.times) : null,
  startDay: s?.times.length ? s.startDay : null,
  days: s?.times.length && s.days !== null && s.days >= 1 ? Math.round(s.days) : null,
});

/** A medicine set up for the household, for the shown baby unless another is named. Returns its id. */
export function addMedicine(f: MedicineFields, babyId: string | null = currentBaby().id) {
  const id = newId() as EntryId;
  const gapHours = f.gapHours !== null && f.gapHours > 0 ? f.gapHours : undefined;
  const m: Medicine = {
    id,
    name: f.name.trim(),
    dose: f.dose.trim(),
    gapHours,
    babyId: babyId ?? undefined,
    createdAt: Date.now(),
    deleted: false,
  };
  const row: Record<string, string | number | boolean | null> = {
    ...medicineToRow(m),
    ...scheduleCells(f.schedule ?? null),
  };
  store.setPartialRow(MEDICINES, id, row);
  return id;
}

/** Changes what's set for a medicine. Only the cells given are written, so a partner's change to another survives. */
export function updateMedicine(id: string, f: Partial<MedicineFields> & { finished?: boolean }) {
  if (!store.hasRow(MEDICINES, id)) return;
  const row: Record<string, string | number | boolean | null> = {};
  if (f.name !== undefined) row.name = f.name.trim();
  if (f.dose !== undefined) row.dose = f.dose.trim();
  if (f.gapHours !== undefined) row.gapHours = f.gapHours !== null && f.gapHours > 0 ? f.gapHours : null;
  if (f.schedule !== undefined) Object.assign(row, scheduleCells(f.schedule));
  if (f.finished !== undefined) row.finished = f.finished;
  store.setPartialRow(MEDICINES, id, row);
}

/** Soft delete: gone from every phone's list. Its doses stay in History. */
export function removeMedicine(id: string) {
  if (store.hasRow(MEDICINES, id)) store.setCell(MEDICINES, id, 'deleted', true);
}

/** Logs a dose of a medicine now (or at `at`), with its name and dose. Returns the entry's id, for Undo. */
export function giveDose(m: { name: string; dose: string }, at = Date.now()) {
  const e = { ...blankEvent('medicine', at), name: m.name.trim(), dose: m.dose.trim() };
  write(e);
  return e.id;
}

// MARK: Milestones

/** Ticks a milestone off for the shown baby (or the one named), seen at `at`. Returns the tick's id. */
export function tickMilestone(milestone: string, at = Date.now(), babyId: string | null = currentBaby().id) {
  const id = newId() as EntryId;
  store.setPartialRow(
    MILESTONES,
    id,
    milestoneTickToRow({
      id,
      milestone,
      at,
      babyId: babyId ?? undefined,
      createdAt: Date.now(),
      deleted: false,
    }),
  );
  return id;
}

/** Changes when a ticked milestone was seen. */
export function dateMilestone(tickId: string, at: number) {
  if (store.hasRow(MILESTONES, tickId)) store.setCell(MILESTONES, tickId, 'at', at);
}

/** Unticks: a soft delete of each of these ticks (two phones ticking the same one offline make two). */
export function untickMilestone(tickIds: readonly string[]) {
  store.transaction(() => {
    for (const id of tickIds) if (store.hasRow(MILESTONES, id)) store.setCell(MILESTONES, id, 'deleted', true);
  });
}

// MARK: Day notes

/**
 * Sets the shown baby's note for the day holding `at` ("First laugh"). Every phone writes the same row for a day
 * (`dayNoteId`), so the note merges like any other cell. Empty text deletes it softly; writing again brings it back.
 */
export function setDayNote(at: number, text: string) {
  const baby = currentBaby().id;
  const day = dateKey(at);
  const id = dayNoteId(baby, day);
  const trimmed = text.slice(0, MAX_TEXT);
  if (store.hasRow(DAY_NOTES, id)) {
    store.setPartialRow(DAY_NOTES, id, { text: trimmed, deleted: trimmed.trim() === '' });
    return;
  }
  if (trimmed.trim() === '') return;
  store.setPartialRow(DAY_NOTES, id, {
    day,
    text: trimmed,
    babyId: baby,
    createdAt: Date.now(),
    deleted: false,
  });
}

/** The household's night (src/data/night.ts). Back at the default, the value is cleared (null), as if never set. */
/** What a household member goes by (data/members.ts), merged into the others' so a partner's name stays. */
export function setMemberName(user: string, name: string) {
  let names: Record<string, string> = {};
  try {
    const v = store.getValue(VALUES.memberNames);
    if (typeof v === 'string') names = JSON.parse(v) as Record<string, string>;
  } catch {
    names = {};
  }
  store.setValue(VALUES.memberNames, JSON.stringify({ ...names, [user]: name.trim() }));
}

export function setNightHours(change: Partial<NightHours>) {
  const next = { ...nightHours(), ...change };
  store.transaction(() => {
    store.setValue(VALUES.nightFrom, next.from === DEFAULT_NIGHT.from ? null : next.from);
    store.setValue(VALUES.nightUntil, next.until === DEFAULT_NIGHT.until ? null : next.until);
  });
}
