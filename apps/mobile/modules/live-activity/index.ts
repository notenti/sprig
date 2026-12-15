// The nursing Live Activity on iPhone (ios/LiveActivities.swift). src/widgets/ios.ts syncs it to
// the log; its buttons queue taps that src/widgets/pending.ts writes when `onPending` fires.
import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import { Platform } from 'react-native';

type Native = {
  sync(stateJSON: string | null, startedAt: number | null): Promise<void>;
  addListener(event: 'onPending', listener: () => void): EventSubscription;
  /** Missing from builds before it was added: their intents don't wait for it. */
  written?(ids: string[]): void;
};

const native = Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('SprigLiveActivity') : null;

/** `state` is the ContentState JSON, `startedAt` Swift seconds since 2001; null ends the activity. */
export function syncLiveActivity(state: string | null, startedAt: number | null) {
  native?.sync(state, startedAt).catch(() => undefined);
}

export function onLiveActivityTap(listener: () => void) {
  return native?.addListener('onPending', listener);
}

/** The queued taps `ids` are in the log, saved and drawn: the intents waiting on them can return. */
export function liveActivityTapsWritten(ids: string[]) {
  if (ids.length) native?.written?.(ids);
}
