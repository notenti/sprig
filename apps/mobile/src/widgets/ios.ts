// Hands the Swift widget (targets/widget) its snapshot: the WidgetSnapshot JSON in the App Group's
// UserDefaults, where ExtensionStorage writes. On Android the module is missing and this no-ops.
import { ExtensionStorage } from '@bacons/apple-targets';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { sendToWatch, syncLiveActivity, syncPumpingActivity, syncTimerActivity } from '../../modules/live-activity';
import { lockTimer } from '../notifications/timers';
import { nightHours } from '../data/night';
import type { Settings } from '../data/settings';
import type { WidgetState } from './snapshot';

/** Always "group." + the bundle id (app.config.js). */
const APP_GROUP = `group.${Constants.expoConfig?.ios?.bundleIdentifier}`;
const SWIFT_EPOCH_MS = Date.UTC(2001, 0, 1);

/** Swift's default JSONDecoder date: seconds since 2001-01-01 00:00 UTC. */
const swift = (ms: number) => (ms - SWIFT_EPOCH_MS) / 1000;
const opt = (ms: number | null) => (ms === null ? undefined : swift(ms));

export const storage = Platform.OS === 'ios' ? new ExtensionStorage(APP_GROUP) : null;

/** The Codable WidgetSnapshot. `day`, `nextSide` and the three counts are required keys; a
 * missing one fails the decode and the widget silently shows nothing. */
export function writeIOSSnapshot(s: WidgetState, settings: Settings) {
  if (!storage) return;
  const n = s.nursing;
  const json = {
    day: swift(s.day),
    nextSide: s.nextSide,
    todayFeeds: s.todayFeeds,
    todayPee: s.todayPee,
    todayPoop: s.todayPoop,
    lastFeedStart: opt(s.lastFeedStart),
    nursingStart: opt(s.nursingStart),
    lastFeedSide: s.lastFeedSide ?? undefined,
    lastFeedRuns: s.lastFeedRuns ?? undefined,
    lastBottle: opt(s.lastBottle),
    lastBottleML: s.lastBottleML ?? undefined,
    lastBottleContents: s.lastBottleContents ?? undefined,
    lastPee: opt(s.lastPee),
    lastPoop: opt(s.lastPoop),
    lastPump: opt(s.lastPump),
    potty: s.potty,
    lastPeeWhere: s.lastPeeWhere ?? undefined,
    sleepStart: opt(s.sleepStart),
    sleepEnd: opt(s.sleepEnd),
    nursing: n
      ? {
          runningSide: n.runningSide ?? undefined,
          runningSince: opt(n.runningSince),
          leftBefore: n.leftBefore,
          rightBefore: n.rightBefore,
          lastSide: n.lastSide ?? undefined,
        }
      : undefined,
  };
  storage.set('widgetSnapshot', JSON.stringify(json));
  // The Live Activity shows the same running feed (NursingActivityAttributes.ContentState), unless Settings ›
  // Notifications › Running timers is off.
  const live = settings.reminders.liveTimers.on;
  syncLiveActivity(
    live && json.nursing ? JSON.stringify(json.nursing) : null,
    !live || s.nursingStart === null ? null : swift(s.nursingStart),
  );
  // And a running pumping session has its own (PumpingActivityAttributes).
  const pump = live ? s.pumping : null;
  syncPumpingActivity(pump ? pump.id : null, pump ? swift(pump.at) : null);
  // And a bottle, sleep or tummy time, or the Next feed card (TimerActivityAttributes).
  const t = lockTimer(s, settings.reminders);
  syncTimerActivity(
    t && {
      kind: t.kind,
      startedAt: swift(t.at),
      entryId: t.entryId,
      until: t.until === null ? null : swift(t.until),
      side: t.side,
    },
  );
  // The widget's Settings reads this key with the same raw values.
  storage.set('unitSystem', settings.unitSystem);
  // Temperature goes with the units and times with the phone's clock: no choice of their own any more.
  storage.set('temperatureUnit', 'automatic');
  storage.set('volumeUnit', settings.volumeUnit);
  storage.set('timeFormat', 'automatic');
  // And Midnight's settings (Theme.swift, Midnight.isOn), so the widget switches at its start and end by itself: its
  // hours are the baby's night.
  storage.set('appearance', settings.appearance);
  storage.set('midnightAtNight', settings.midnightAtNight ? 1 : 0);
  const night = nightHours();
  storage.set('midnightFrom', night.from);
  storage.set('midnightTo', night.until);
  ExtensionStorage.reloadWidget();
  // The Apple Watch app (targets/watch) gets the same snapshot from the phone (modules/live-activity WatchLink.swift).
  sendToWatch();
}
