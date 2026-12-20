// The nursing Live Activity on iPhone (ios/LiveActivities.swift). src/widgets/ios.ts syncs it to
// the log; its buttons queue taps that src/widgets/pending.ts writes when `onPending` fires.
import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import { Platform } from 'react-native';

type Native = {
  sync(stateJSON: string | null, startedAt: number | null): Promise<void>;
  addListener(event: 'onPending', listener: () => void): EventSubscription;
  /** Missing from builds before it was added: their intents don't wait for it. */
  written?(ids: string[]): void;
  /** Missing from builds before it was added. */
  beginBackgroundTask?(): number;
  endBackgroundTask?(id: number): void;
  /** Missing from builds before the pumping Live Activity. */
  syncPumping?(entryId: string | null, startedAt: number | null): Promise<void>;
  /** Missing from builds before the Lock Screen's other timers. */
  syncTimer?(json: string | null): Promise<void>;
  /** Missing from builds before the Apple Watch app. */
  sendToWatch?(): void;
};

const native = Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('SprigLiveActivity') : null;

/** `state` is the ContentState JSON, `startedAt` Swift seconds since 2001; null ends the activity. */
export function syncLiveActivity(state: string | null, startedAt: number | null) {
  native?.sync(state, startedAt).catch(() => undefined);
}

/** The running pumping session's entry id and start (Swift seconds since 2001); null ends its activity. */
export function syncPumpingActivity(entryId: string | null, startedAt: number | null) {
  native?.syncPumping?.(entryId, startedAt).catch(() => undefined);
}

/** The Lock Screen's other timer (a sleep, tummy time, timed bottle or the Next feed card); null ends it. */
export type TimerActivity = {
  kind: 'sleep' | 'tummyTime' | 'bottle' | 'nextFeed';
  /** Swift seconds since 2001, as are `until`'s. */
  startedAt: number;
  entryId: string | null;
  until: number | null;
  side: 'left' | 'right' | null;
};

export function syncTimerActivity(timer: TimerActivity | null) {
  native?.syncTimer?.(timer ? JSON.stringify(timer) : null).catch(() => undefined);
}

export function onLiveActivityTap(listener: () => void) {
  return native?.addListener('onPending', listener);
}

/** The queued taps `ids` are in the log, saved and drawn: the intents waiting on them can return. */
export function liveActivityTapsWritten(ids: string[]) {
  if (ids.length) native?.written?.(ids);
}

/**
 * Keeps the app running in the background until the returned function is called (iOS gives it about 30 s), for work
 * that must finish after an intent returns, such as sending a Lock Screen tap to the household.
 */
export function stayAwake(): () => void {
  const id = native?.beginBackgroundTask?.();
  return () => {
    if (id != null) native?.endBackgroundTask?.(id);
  };
}

/** Sends the widget snapshot the app just wrote to the Apple Watch app, if one is paired and installed. */
export function sendToWatch() {
  native?.sendToWatch?.();
}
