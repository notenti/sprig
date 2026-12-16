// "While you were away": when this phone opens the app after three hours or more out of the foreground, Today
// sums up the feeds, diapers and sleep logged meanwhile (typically by the partner, through sync).
//
// When the app was last in the foreground is this phone's own, kept in the key-value store, never in the synced
// log. It's written when the app leaves the foreground and once a minute while it's in it, so a crash or a kill
// doesn't lose it. The away window lasts until the person puts its sheet away or leaves the app.
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { isDiaper, isFeed, isFinishedBottle, lastSide } from './model';
import type { Entry, Side } from './schema';
import { isSleep } from './sleep';

const KEY = 'sprig.lastSeen';
/** How long out of the foreground before Today sums up what happened. */
export const AWAY_MS = 3 * 60 * 60_000;

export type AwayWindow = { from: number; to: number };

let away: AwayWindow | null = null;
const listeners = new Set<() => void>();
function set(next: AwayWindow | null) {
  if (next === away) return;
  away = next;
  for (const l of listeners) l();
}

const stamp = (now = Date.now()) => Storage.setItemSync(KEY, String(now));

/** The app came to the foreground: open an away window if it was out of it long enough, then mark it seen. */
function arrive(now = Date.now()) {
  const prev = Number(Storage.getItemSync(KEY));
  if (Number.isFinite(prev) && prev > 0 && now - prev >= AWAY_MS) set({ from: prev, to: now });
  stamp(now);
}

let watching = false;
/** Starts following the app's foreground (once, from the root layout). */
export function watchForeground() {
  if (watching) return;
  watching = true;
  // A partner's change can wake the app in the background (sync/wake.ts): that isn't the person looking at it.
  const foreground = AppState.currentState !== 'background';
  if (foreground) arrive();
  let tick: ReturnType<typeof setInterval> | null = foreground ? setInterval(() => stamp(), 60_000) : null;
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      arrive();
      tick ??= setInterval(() => stamp(), 60_000);
    } else {
      stamp();
      if (tick) clearInterval(tick);
      tick = null;
      // Gone for real (not a glance at Control Center): what was missed is old news next time.
      if (state === 'background') set(null);
    }
  });
}

/** Putting the sheet away (app/while-away.tsx) ends the window. */
export const dismissAway = () => set(null);

/** Debug builds (sprig://away): open an away window by hand. */
export const showAway = (w: AwayWindow) => set(w);

export function useAway(): AwayWindow | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => away,
  );
}

export type AwaySummary = {
  /** Finished feeds and fed bottles, and the latest of them. */
  feeds: number;
  lastFeed: { at: number; side: Side | null; bottle: boolean } | null;
  diapers: number;
  /** Trips to the potty, accidents included. */
  potty: number;
  pee: number;
  poop: number;
  sleeps: number;
  /** Seconds of the finished sleeps. */
  sleptSec: number;
  /** When the sleep still going started. */
  asleepSince: number | null;
  /** When the latest finished sleep ended. */
  wokeAt: number | null;
};

/** What was logged with a time in the window, or null if no feed, diaper or sleep was. The log is newest first. */
export function awaySummary(log: readonly Entry[], w: AwayWindow): AwaySummary | null {
  const s: AwaySummary = {
    feeds: 0,
    lastFeed: null,
    diapers: 0,
    potty: 0,
    pee: 0,
    poop: 0,
    sleeps: 0,
    sleptSec: 0,
    asleepSince: null,
    wokeAt: null,
  };
  for (const e of log) {
    if (e.at >= w.to) continue;
    if (e.at < w.from) break;
    if ((isFeed(e) && e.endAt !== null) || isFinishedBottle(e)) {
      s.feeds++;
      s.lastFeed ??= {
        at: e.at,
        side: isFeed(e) ? lastSide(e) : null,
        bottle: !isFeed(e),
      };
    } else if (isDiaper(e) || e.kind === 'potty') {
      if (isDiaper(e)) s.diapers++;
      else s.potty++;
      if (e.pee) s.pee++;
      if (e.poop) s.poop++;
    } else if (isSleep(e)) {
      s.sleeps++;
      if (e.durationSeconds === null) s.asleepSince ??= e.at;
      else {
        s.sleptSec += e.durationSeconds;
        s.wokeAt ??= e.at + e.durationSeconds * 1000;
      }
    }
  }
  return s.feeds + s.diapers + s.potty + s.sleeps > 0 ? s : null;
}
