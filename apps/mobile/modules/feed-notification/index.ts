// The ongoing notification during a feed on Android (android/…/FeedNotificationModule.kt). The
// words and buttons come from src/notifications/feed.ts; this only hands them to Android.
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type FeedButton = { id: string; label: string };
export type FeedNotificationState = {
  title: string;
  text: string;
  /** Epoch ms a count-up timer starts from, or null when paused. */
  timerBase: number | null;
  color: string;
  /** Its small icon: the glyph of what's running (FeedNotificationModule.kt). Nursing when missing. */
  icon?: 'nursing' | 'sleep' | 'tummyTime' | 'bottle' | 'pump' | 'feed';
  buttons: FeedButton[];
};

type Native = {
  show(state: FeedNotificationState): void;
  hide(): void;
  canPost(): boolean;
};

const native = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('SprigFeedNotification') : null;

export const showFeedNotification = (s: FeedNotificationState) => native?.show(s);
export const hideFeedNotification = () => native?.hide();
export const canPostNotifications = () => native?.canPost() ?? false;
