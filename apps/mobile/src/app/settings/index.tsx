// Settings: one row per group, each opening its own page (Sharing, Today, Reminders, Display, Export),
// and showing what it's set to now so most visits don't need to open anything.
import { router } from 'expo-router';
import { Alert, Platform } from 'react-native';
import { requestPinWidget } from 'react-native-android-widget';
import { benchmarkSave } from '../../data/bench';
import { TODAY_OPTIONAL_KINDS, useSettings, type Reminders } from '../../data/settings';
import { APPEARANCE_TITLES, UNIT_SUMMARY } from '../../features/settings/display';
import { Section, SettingsPage, SettingsRow } from '../../features/settings/Page';
import { useSharing, type SharingState } from '../../sync/session';
import { WIDGET_NAME } from '../../widgets/android/SinceLastFeedWidget';

export default function Settings() {
  const settings = useSettings();
  const sharing = useSharing();
  const shown = settings.todayKinds.filter((k) => TODAY_OPTIONAL_KINDS.includes(k)).length;

  return (
    <SettingsPage title="Settings">
      <Section>
        <SettingsRow glyph="sync" title="Sharing" value={sharingSummary(sharing)} onPress={() => router.push('/settings/sharing')} last />
      </Section>

      <Section>
        <SettingsRow glyph="today" title="Today" value={`${shown} of ${TODAY_OPTIONAL_KINDS.length} shown`} onPress={() => router.push('/settings/today')} />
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
        <SettingsRow glyph="share" title="Export" value="PDF, CSV" onPress={() => router.push('/settings/export')} last={Platform.OS !== 'android'} />
        {Platform.OS === 'android' && (
          <SettingsRow glyph="plus" title="Add widget to home screen" action onPress={() => requestPinWidget({ widgetName: WIDGET_NAME }).catch(() => undefined)} last />
        )}
      </Section>

      {__DEV__ && (
        <Section title="Debug">
          <SettingsRow
            glyph="clock"
            title="Measure save time"
            action
            last
            onPress={async () => {
              const lines: string[] = [];
              for (const which of ['json', 'incremental'] as const) {
                const r = await benchmarkSave(which);
                lines.push(`${which}: ${r.entries} entries, ${(r.bytes / 1e6).toFixed(1)} MB, save median ${r.saveMedianMs} ms (max ${r.saveMaxMs}), load ${r.loadMs} ms`);
              }
              Alert.alert('Save time (separate test database)', lines.join('\n\n'));
            }}
          />
        </Section>
      )}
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
