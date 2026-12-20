// What the buttons outside the app do (Android's widgets and feed notification), by id. They write
// through the Tracker like the app's own buttons.
import { entries } from '../data/log';
import { runningSegment } from '../data/model';
import { activeFeed } from '../data/queries';
import * as Tracker from '../data/tracker';

export const LOG_PEE = 'LOG_PEE';
export const LOG_POOP = 'LOG_POOP';
export const LOG_BOTH = 'LOG_BOTH';
/** While potty training: in the potty. Their own ids, so a tap on a widget drawn before a switch does what it said. */
export const POTTY_PEE = 'POTTY_PEE';
export const POTTY_POOP = 'POTTY_POOP';
export const POTTY_BOTH = 'POTTY_BOTH';
export const START_LEFT = 'START_LEFT';
export const START_RIGHT = 'START_RIGHT';
export const PAUSE = 'PAUSE';
export const FINISH = 'FINISH';
/** The Lock Screen's other timers (Android's ongoing notification): end the running sleep or tummy time. */
export const WOKE_UP = 'WOKE_UP';
export const STOP_TUMMY = 'STOP_TUMMY';

export const startAction = (side: 'left' | 'right') => (side === 'left' ? START_LEFT : START_RIGHT);

const ACTIONS: Record<string, () => void> = {
  [LOG_PEE]: () => Tracker.logDiaper('pee'),
  [LOG_POOP]: () => Tracker.logDiaper('poop'),
  [LOG_BOTH]: () => Tracker.logDiaper('both'),
  [POTTY_PEE]: () => Tracker.logPotty('pee'),
  [POTTY_POOP]: () => Tracker.logPotty('poop'),
  [POTTY_BOTH]: () => Tracker.logPotty('both'),
  [START_LEFT]: () => Tracker.start('left'),
  [START_RIGHT]: () => Tracker.start('right'),
  // Pauses the running side (the same tap as on Today).
  [PAUSE]: () => {
    const feed = activeFeed(entries());
    const running = feed && runningSegment(feed);
    if (running) Tracker.tap(running.side);
  },
  [FINISH]: () => Tracker.finish(),
  [WOKE_UP]: () => Tracker.stopSleep(),
  [STOP_TUMMY]: () => Tracker.stopTummyTime(),
};

/** Runs a button's action. False for an id it doesn't know. */
export function runAction(id: string | undefined) {
  const act = id ? ACTIONS[id] : undefined;
  act?.();
  return act !== undefined;
}
