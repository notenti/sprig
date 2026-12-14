// Settings: one row per group, each opening its own page (Sharing, Display, Medicines, Details when logging, Export, About). Reminders are in the menu.
// and showing what it's set to now so most visits don't need to open anything.
import { Section } from '../../ui/components';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { requestPinWidget } from 'react-native-android-widget';
import { useMedicines, type Medicine } from '../../data/medicines';
import { useSettings } from '../../data/settings';
import { APPEARANCE_TITLES, detailsSummary, UNIT_SUMMARY } from '../../features/settings/display';
import { SettingsPage, SettingsRow } from '../../features/settings/Page';
import { useSharing, type SharingState } from '../../sync/session';
import { VERSION } from '../../features/settings/about';
import { WIDGET_NAME } from '../../widgets/android/SinceLastFeedWidget';

export default function Settings() {
  const settings = useSettings();
  const sharing = useSharing();
  const medicines = useMedicines();

  return (
    <SettingsPage title="Settings">
      <Section>
        <SettingsRow glyph="sync" title="Sharing" value={sharingSummary(sharing)} onPress={() => router.push('/settings/sharing')} last />
      </Section>

      <Section>
        <SettingsRow
          glyph="settings"
          title="Display"
          value={`${APPEARANCE_TITLES[settings.appearance]} · ${UNIT_SUMMARY[settings.unitSystem]}`}
          onPress={() => router.push('/settings/display')}
          last={Platform.OS !== 'android'}
        />
        {Platform.OS === 'android' && (
          <SettingsRow glyph="plus" title="Add widget to home screen" action onPress={() => requestPinWidget({ widgetName: WIDGET_NAME }).catch(() => undefined)} last />
        )}
      </Section>

      <Section>
        <SettingsRow glyph="medicine" title="Medicines" value={medicinesSummary(medicines)} onPress={() => router.push('/medicines')} last />
      </Section>

      <Section>
        <SettingsRow glyph="diaper" title="Details when logging" value={detailsSummary(settings.askDetails)} onPress={() => router.push('/settings/details')} last />
      </Section>

      <Section>
        <SettingsRow glyph="share" title="Export and import" value="PDF, CSV, Sprig file" onPress={() => router.push('/settings/export')} last />
      </Section>

      <Section>
        <SettingsRow glyph="more" title="About" value={`Version ${VERSION}`} onPress={() => router.push('/settings/about')} last />
      </Section>
    </SettingsPage>
  );
}

function medicinesSummary(all: Medicine[]) {
  const n = all.filter((m) => !m.finished).length;
  return n === 0 ? 'None' : n === 1 ? '1 in use' : `${n} in use`;
}

function sharingSummary(s: SharingState) {
  if (!s.user) return 'Off';
  if (!s.household) return 'Signed in';
  return { off: 'Off', connecting: 'Connecting…', synced: 'Shared', offline: 'Offline', removed: 'Off' }[s.status];
}
