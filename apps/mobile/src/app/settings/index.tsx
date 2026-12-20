// Settings: who it's about first (the baby's card, which opens the Baby page), then a few panels of rows, each row
// with what it's set to now, so most visits don't need to open anything. How this phone looks (Appearance, Units and
// time, Siri or Android's widget); the baby's day (Baby's night, Notifications, Diaper details); who shares and the
// data (Sharing, with Caregivers and Assistants inside it; Your data); then Send feedback and About. What's about the
// baby (Medicines, Doctor, Reminders) is in the menu.
import { router } from 'expo-router';
import { Platform, View } from 'react-native';
import { requestPinWidget } from 'react-native-android-widget';
import { useBabies } from '../../data/babies';
import { age, duration } from '../../data/format';
import { nightText, useNightHours } from '../../data/night';
import { useSettings, type Reminders } from '../../data/settings';
import { usesMetric } from '../../data/units';
import { BabyFace } from '../../features/babies/BabyFace';
import { VERSION } from '../../features/settings/about';
import { sendFeedback } from '../../features/settings/feedback';
import { APPEARANCE_TITLES, detailsSummary } from '../../features/settings/display';
import { SettingsGroup, SettingsPage, SettingsRow } from '../../features/settings/Page';
import { useNotificationsDenied } from '../../reminders/permission';
import { useSharing, type SharingState } from '../../sync/session';
import { Press } from '../../ui/press';
import { Icon, Text, usePalette, SPACE } from '../../ui/theme';
import { WIDGET_NAME } from '../../widgets/android/SinceLastFeedWidget';

export default function Settings() {
  const settings = useSettings();
  const sharing = useSharing();
  const night = useNightHours();
  const denied = useNotificationsDenied();
  const android = Platform.OS === 'android';

  return (
    <SettingsPage title="Settings" grouped>
      <SettingsGroup first>
        <BabyRow shared={!!sharing.household} />
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow
          glyph="appearanceSystem"
          title="Appearance"
          value={APPEARANCE_TITLES[settings.appearance]}
          onPress={() => router.push('/settings/appearance')}
        />
        <SettingsRow
          glyph="number"
          title="Units and time"
          value={usesMetric() ? 'Metric' : 'US'}
          onPress={() => router.push('/settings/units')}
        />
        {!android && (
          <SettingsRow glyph="list" title="Siri" value="What to say" onPress={() => router.push('/settings/siri')} />
        )}
        {android && (
          <SettingsRow
            glyph="plus"
            title="Add widget"
            action
            onPress={() => requestPinWidget({ widgetName: WIDGET_NAME }).catch(() => undefined)}
          />
        )}
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow
          glyph="sleep"
          title="Baby’s night"
          value={nightText(night)}
          onPress={() => router.push('/settings/night')}
        />
        <SettingsRow
          glyph="bell"
          title="Notifications"
          value={denied ? 'Off' : notificationsSummary(settings.reminders)}
          onPress={() => router.push('/settings/notifications')}
        />
        <SettingsRow
          glyph="diaper"
          title="Diaper details"
          value={detailsSummary(settings.askDetails)}
          onPress={() => router.push('/settings/details')}
        />
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow
          glyph="sync"
          title="Sharing"
          value={sharingSummary(sharing)}
          onPress={() => router.push('/settings/sharing')}
        />
        <SettingsRow glyph="import" title="Your data" onPress={() => router.push('/settings/data')} />
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow glyph="edit" title="Send feedback" action onPress={sendFeedback} />
        <SettingsRow glyph="more" title="About" value={VERSION} onPress={() => router.push('/settings/about')} />
      </SettingsGroup>
    </SettingsPage>
  );
}

/** The baby this phone shows: their face, name and age, and whether they're shared. Opens the Baby page. */
function BabyRow({ shared }: { shared: boolean }) {
  const c = usePalette();
  const { current } = useBabies();
  const old = current.birth != null ? age(current.birth) : null;
  const line = [old, shared ? 'shared' : null].filter(Boolean).join(', ');
  const name = current.name.trim() || 'Your baby';
  return (
    <Press
      give="fade"
      onPress={() => router.push('/baby')}
      accessibilityRole="button"
      accessibilityLabel={line ? `${name}, ${line}` : name}
      accessibilityHint="Opens the baby’s page"
      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.inset, padding: SPACE.group }}
    >
      <BabyFace face={current.face} size={48} />
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="body" weight={600} numberOfLines={1}>
          {name}
        </Text>
        {line !== '' && (
          <Text variant="subheadline" tone="secondary" numberOfLines={1}>
            {line.charAt(0).toUpperCase() + line.slice(1)}
          </Text>
        )}
      </View>
      <Icon name="chevron" color={c.tertiary} />
    </Press>
  );
}

/** What goes off on this phone: "Feeds every 3h", "Feeds, medicine", or "Off". */
function notificationsSummary(r: Reminders) {
  const on = [
    r.feed.on && 'feeds',
    r.medicine.on && 'medicine',
    r.windDown.on && 'wind-down',
    r.oneOff.on && 'reminders',
  ].filter((x): x is string => !!x);
  if (on.length === 0) return 'Off';
  if (on.length === 1 && r.feed.on) return `Feeds every ${duration(r.feed.minutes * 60)}`;
  const text = on.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function sharingSummary(s: SharingState) {
  if (!s.user) return 'Off';
  if (!s.household) return 'Signed in';
  return {
    off: 'Off',
    connecting: 'Connecting…',
    synced: 'Shared',
    offline: 'Offline',
    removed: 'Off',
  }[s.status];
}
