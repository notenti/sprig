import Storage from 'expo-sqlite/kv-store';

export type Side = 'left' | 'right';

// Spike-only stand-in for the real store. Times are epoch milliseconds.
export type FeedState = {
  lastFeedAt: number | null;
  lastSide: Side | null;
  lastDiaperAt: number | null;
};

const KEY = 'spike.feedState';
const EMPTY: FeedState = { lastFeedAt: null, lastSide: null, lastDiaperAt: null };

export async function readState(): Promise<FeedState> {
  const raw = await Storage.getItem(KEY);
  return raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
}

async function update(change: (state: FeedState) => Partial<FeedState>): Promise<FeedState> {
  const state = await readState();
  const next = { ...state, ...change(state) };
  await Storage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function nextSide(state: FeedState): Side {
  return state.lastSide === 'left' ? 'right' : 'left';
}

export function logFeed(now = Date.now()): Promise<FeedState> {
  return update((state) => ({ lastFeedAt: now, lastSide: nextSide(state) }));
}

export function logDiaper(now = Date.now()): Promise<FeedState> {
  return update(() => ({ lastDiaperAt: now }));
}
