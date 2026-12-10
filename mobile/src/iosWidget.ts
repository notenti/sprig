import { ExtensionStorage } from '@bacons/apple-targets';

// SPIKE: writes the JSON the copied Swift widget (targets/widget) decodes as WidgetSnapshot.
// ExtensionStorage stores it as a string in the App Group's UserDefaults; on Android the module is
// missing and every call is a no-op.

const APP_GROUP = 'group.dev.local.sprig.expo';
const KEY = 'widgetSnapshot';

type Side = 'left' | 'right';

/** Swift's JSONDecoder default (.deferredToDate): seconds since 2001-01-01 00:00 UTC. */
type SwiftDate = number;

/** Mirrors the Codable WidgetSnapshot. Optional fields may be left out; the rest are required. */
export type WidgetSnapshot = {
  day: SwiftDate;
  nextSide: Side;
  todayFeeds: number;
  todayPee: number;
  todayPoop: number;
  lastFeedStart?: SwiftDate;
  lastFeedSide?: Side;
  lastFeedRuns?: { side: Side; seconds: number }[];
  lastBottle?: SwiftDate;
  lastBottleML?: number;
  lastPee?: SwiftDate;
  lastPoop?: SwiftDate;
};

const SWIFT_EPOCH_MS = Date.UTC(2001, 0, 1);

export function swiftDate(date: Date): SwiftDate {
  return (date.getTime() - SWIFT_EPOCH_MS) / 1000;
}

/** Local midnight, as Swift's Calendar.current.startOfDay(for:). */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

const storage = new ExtensionStorage(APP_GROUP);

export function writeSnapshot(snapshot: WidgetSnapshot): void {
  storage.set(KEY, JSON.stringify(snapshot));
  ExtensionStorage.reloadWidget();
}

export function readSnapshotJSON(): string | null {
  return storage.get(KEY);
}
