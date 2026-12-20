// Taps on the iPhone's widget and Control Center buttons, Siri's sleep shortcuts, and the Apple Watch app. The widget extension can't write the
// log, so it queues each tap in the App Group (targets/widget/PendingActions.swift); this writes
// them through the Tracker, in order and at the time they were tapped: when the app starts, when
// it comes to the front, when a LiveActivityIntent runs in the app (modules/live-activity), and before a
// partner's push redraws the widgets (src/sync/wake.ts).
//
// Taps are taken off the queue before they're written, so a replay never toggles a side twice.
// A diaper or potty trip also carries the id its entry gets, so one written twice is still one entry.
//
// A LiveActivityIntent keeps the app awake until this says the taps are written, saved and drawn
// (`liveActivityTapsWritten`): iOS suspends a backgrounded app as soon as the intent returns, and a tap
// left in the queue would wait for the app to be opened. Then it sends them to the household
// (`sendChanges`), holding the app awake for that, so the other phone gets them too.
import { AppState, Platform } from 'react-native';
import { entries } from '../data/log';
import { DIAPER_KINDS, other, sideName, type DiaperKind } from '../data/model';
import { activeFeed, lastFinishedFeed, suggestedSide } from '../data/queries';
import type { BottleContents, Side } from '../data/schema';
import { flush } from '../data/store';
import * as Tracker from '../data/tracker';
import { liveActivityTapsWritten, onLiveActivityTap, stayAwake } from '../../modules/live-activity';
import { sendChanges } from '../sync/session';
import { storage } from './ios';
import { publishNow } from './publish';
import { confirm } from '../ui/confirm';

const KEY = 'pendingActions';

type Action =
  | { id: string; type: 'diaper' | 'potty'; kind: DiaperKind; at: number }
  | { id: string; type: 'tap' | 'start' | 'otherSide'; side: Side; at: number }
  | { id: string; type: 'finish' | 'sleepStart' | 'sleepStop' | 'tummyStop'; at: number }
  | { id: string; type: 'bottle'; amountML: number; contents: BottleContents | null; at: number };

function read(): unknown[] {
  try {
    const list: unknown = JSON.parse(storage?.get(KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

const isSide = (s: unknown): s is Side => s === 'left' || s === 'right';

function valid(a: unknown): a is Action {
  if (typeof a !== 'object' || a === null) return false;
  const { id, type, at, kind, side, amountML, contents } = a as Record<string, unknown>;
  if (typeof id !== 'string' || typeof at !== 'number') return false;
  switch (type) {
    case 'diaper':
    case 'potty':
      return DIAPER_KINDS.includes(kind as DiaperKind);
    case 'tap':
    case 'start':
    case 'otherSide':
      return isSide(side);
    case 'finish':
    case 'sleepStart':
    case 'sleepStop':
    case 'tummyStop':
      return true;
    case 'bottle':
      return (
        typeof amountML === 'number' &&
        amountML > 0 &&
        (contents == null || contents === 'breastMilk' || contents === 'formula' || contents === 'mixed')
      );
    default:
      return false;
  }
}

/** The widget's button for the side that isn't up next: asked about, as on Today's button. */
function askOtherSide(side: Side) {
  const log = entries();
  if (activeFeed(log) || !lastFinishedFeed(log)) return Tracker.start(side);
  const next = suggestedSide(log);
  if (side === next) return Tracker.start(side);
  confirm({
    title: `Start on ${sideName(side)}?`,
    message: `The last feed finished on ${sideName(next)}, so ${sideName(next)} is up next.`,
    other: { text: `Start ${sideName(other(side))}`, onPress: () => Tracker.start(other(side)) },
    action: `Start ${sideName(side)}`,
    destructive: false,
    onConfirm: () => Tracker.start(side),
  });
}

function apply(a: Action) {
  switch (a.type) {
    case 'diaper':
      return Tracker.logDiaper(a.kind, a.at, a.id);
    case 'potty':
      return Tracker.logPotty(a.kind, 'potty', a.at, a.id);
    case 'tap':
      return Tracker.tap(a.side, a.at);
    case 'start':
      return Tracker.start(a.side, a.at);
    case 'finish':
      return Tracker.finish(a.at);
    case 'otherSide':
      return askOtherSide(a.side);
    case 'sleepStart':
      return Tracker.startSleep(a.at);
    case 'sleepStop':
      return Tracker.stopSleep(a.at);
    case 'tummyStop':
      return Tracker.stopTummyTime(a.at);
    case 'bottle':
      return Tracker.logBottle(a.amountML, a.contents ?? null, a.at, a.id);
  }
}

/**
 * Writes the queued taps. Resolves once they're saved and the widgets and Live Activity show them, and (unless `send` is
 * false: a partner's push syncs next anyway) sent to the household.
 */
export async function drainPending({ send = true } = {}) {
  if (!storage) return;
  const taken = read();
  if (taken.length === 0) return;
  // Take these off first. Read again just before writing, so a tap queued meanwhile stays.
  const ids = new Set(taken.map((a) => (a as { id?: unknown }).id));
  const left = read().filter((a) => !ids.has((a as { id?: unknown }).id));
  if (left.length) storage.set(KEY, JSON.stringify(left));
  else storage.remove(KEY);

  const actions = taken.filter(valid).sort((a, b) => a.at - b.at);
  if (__DEV__ && actions.length < taken.length) console.warn('Skipped unknown widget actions', taken);
  // Asked for before the intents return below, or iOS suspends the app before the taps are sent.
  const release = send && actions.length > 0 ? stayAwake() : undefined;
  try {
    for (const a of actions) apply(a);
  } finally {
    // Drawn now, not after publish's usual pause: iOS may suspend the app as soon as the intent returns.
    await publishNow().catch(() => undefined);
    await flush().catch(() => undefined);
    liveActivityTapsWritten(
      taken.flatMap((a) => (typeof (a as { id?: unknown }).id === 'string' ? [(a as { id: string }).id] : [])),
    );
  }
  if (!release) return;
  try {
    await sendChanges();
  } finally {
    release();
  }
}

let started = false;
export function startDrainingPending() {
  if (started || Platform.OS !== 'ios') return;
  started = true;
  void drainPending();
  // A Live Activity or widget button ran in the app's process (it may have been woken for it).
  onLiveActivityTap(() => void drainPending());
  AppState.addEventListener('change', (s) => {
    if (s === 'active') void drainPending();
  });
}
