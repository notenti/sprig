// Taps on the iPhone's widget and Control Center buttons. The widget extension can't write the
// log, so it queues each tap in the App Group (targets/widget/PendingActions.swift); this writes
// them through the Tracker when the app starts and whenever it comes to the front. A tap carries
// the id its entry gets, so one written twice is still one entry.
import { AppState, Platform } from 'react-native';
import { DIAPER_KINDS, type DiaperKind } from '../data/model';
import { logDiaper } from '../data/tracker';
import { storage } from './ios';

const KEY = 'pendingActions';

type Action = { id: string; type: 'diaper'; kind: DiaperKind; at: number };

function read(): Action[] {
  try {
    const list: unknown = JSON.parse(storage?.get(KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

const isDiaper = (a: Partial<Action>): a is Action =>
  a.type === 'diaper' && typeof a.id === 'string' && typeof a.at === 'number' && DIAPER_KINDS.includes(a.kind as DiaperKind);

export function drainPending() {
  if (!storage) return;
  const actions = read();
  if (actions.length === 0) return;
  const done = new Set<string>();
  for (const a of actions) {
    if (isDiaper(a)) {
      logDiaper(a.kind, a.at, a.id);
      done.add(a.id);
    } else if (__DEV__) console.warn('Unknown widget action', a);
  }
  // Read again just before writing, so a tap queued meanwhile isn't lost.
  const left = read().filter((a) => !done.has(a.id));
  if (left.length) storage.set(KEY, JSON.stringify(left));
  else storage.remove(KEY);
}

let started = false;
export function startDrainingPending() {
  if (started || Platform.OS !== 'ios') return;
  started = true;
  drainPending();
  AppState.addEventListener('change', (s) => {
    if (s === 'active') drainPending();
  });
}
