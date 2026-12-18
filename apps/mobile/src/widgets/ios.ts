// Hands the Swift widget (targets/widget) its snapshot: the WidgetSnapshot JSON in the App Group's
// UserDefaults, where ExtensionStorage writes. On Android the module is missing and this no-ops.
import { ExtensionStorage } from '@bacons/apple-targets';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { sendToWatch, syncLiveActivity, syncPumpingActivity } from '../../modules/live-activity';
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
  // The Live Activity shows the same running feed (NursingActivityAttributes.ContentState).
  syncLiveActivity(
    json.nursing ? JSON.stringify(json.nursing) : null,
    s.nursingStart === null ? null : swift(s.nursingStart),
  );
  // And a running pumping session has its own (PumpingActivityAttributes).
  syncPumpingActivity(s.pumping ? s.pumping.id : null, s.pumping ? swift(s.pumping.at) : null);
  // The widget's Settings reads this key with the same raw values.
  storage.set('unitSystem', settings.unitSystem);
  storage.set('temperatureUnit', settings.temperatureUnit);
  storage.set('volumeUnit', settings.volumeUnit);
  storage.set('timeFormat', settings.timeFormat);
  // And Midnight's two settings (Theme.swift, Midnight.isOn), so the widget switches at its start and end by itself.
  storage.set('appearance', settings.appearance);
  storage.set('midnightAtNight', settings.midnightAtNight ? 1 : 0);
  storage.set('midnightFrom', settings.midnightFrom);
  storage.set('midnightTo', settings.midnightTo);
  ExtensionStorage.reloadWidget();
  // The Apple Watch app (targets/watch) gets the same snapshot from the phone (modules/live-activity WatchLink.swift).
  sendToWatch();
}
