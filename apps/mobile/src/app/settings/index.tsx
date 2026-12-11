// Settings: one row per group, each opening its own page (Sharing, Reminders, Display, Export),
// and showing what it's set to now so most visits don't need to open anything.
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { requestPinWidget } from 'react-native-android-widget';
import { useSettings, type Reminders } from '../../data/settings';
import { APPEARANCE_TITLES, UNIT_SUMMARY } from '../../features/settings/display';
import { Section, SettingsPage, SettingsRow } from '../../features/settings/Page';
import { useSharing, type SharingState } from '../../sync/session';
import { WIDGET_NAME } from '../../widgets/android/SinceLastFeedWidget';

export default function Settings() {
  const settings = useSettings();
  const sharing = useSharing();

  return (
    <SettingsPage title="Settings">
      <Section>
        <SettingsRow glyph="sync" title="Sharing" value={sharingSummary(sharing)} onPress={() => router.push('/settings/sharing')} last />
      </Section>

      <Section>
        <SettingsRow glyph="bell" title="Reminders" value={remindersSummary(settings.reminders)} onPress={() => router.push('/reminders')} />
        <SettingsRow
          glyph="settings"
          title="Display"
          value={`${APPEARANCE_TITLES[settings.appearance]} · ${UNIT_SUMMARY[settings.unitSystem]}`}
          onPress={() => router.push('/settings/display')}
          last
        />
      </Section>

      <Section>
        <SettingsRow glyph="share" title="Export and import" value="PDF, CSV, Sprig file" onPress={() => router.push('/settings/export')} last={Platform.OS !== 'android'} />
        {Platform.OS === 'android' && (
          <SettingsRow glyph="plus" title="Add widget to home screen" action onPress={() => requestPinWidget({ widgetName: WIDGET_NAME }).catch(() => undefined)} last />
        )}
      </Section>
    </SettingsPage>
  );
}

function sharingSummary(s: SharingState) {
  if (!s.user) return 'Off';
  if (!s.household) return 'Signed in';
  return { off: 'Off', connecting: 'Connecting…', synced: 'Shared', offline: 'Offline', removed: 'Off' }[s.status];
}

function remindersSummary(r: Reminders) {
  const on = [r.feed.on, r.medicine.on, r.windDown.on].filter(Boolean).length + r.custom.length;
  return on ? `${on} on` : 'Off';
}
