// Settings, grouped by who a setting reaches: this phone (Display, Details when logging, Siri on iPhone, Android's widget), the
// household you share with (Sharing, Day and night, and Caregivers and Assistants once sharing), and your data (Export, Import); then Send feedback
// and About. Each
// row shows what it's set to now, so most visits don't need to open anything. What's about the baby (Medicines,
// Doctor, Reminders) is in the menu.
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { requestPinWidget } from 'react-native-android-widget';
import { nightText, useNightHours } from '../../data/night';
import { useSettings } from '../../data/settings';
import { VERSION } from '../../features/settings/about';
import { sendFeedback } from '../../features/settings/feedback';
import { APPEARANCE_TITLES, detailsSummary, UNIT_SUMMARY } from '../../features/settings/display';
import { SettingsPage, SettingsRow } from '../../features/settings/Page';
import { useSharing, type SharingState } from '../../sync/session';
import { Section } from '../../ui/components';
import { WIDGET_NAME } from '../../widgets/android/SinceLastFeedWidget';

export default function Settings() {
  const settings = useSettings();
  const sharing = useSharing();
  const night = useNightHours();
  const android = Platform.OS === 'android';

  return (
    <SettingsPage title="Settings">
      <Section title="This phone">
        <SettingsRow
          glyph="settings"
          title="Display"
          value={`${APPEARANCE_TITLES[settings.appearance]} · ${UNIT_SUMMARY[settings.unitSystem]}`}
          onPress={() => router.push('/settings/display')}
        />
        <SettingsRow
          glyph="diaper"
          title="Details when logging"
          value={detailsSummary(settings.askDetails)}
          onPress={() => router.push('/settings/details')}
        />
        {!android && (
          <SettingsRow
            glyph="list"
            title="Siri"
            value="What to say"
            onPress={() => router.push('/settings/siri')}
            last
          />
        )}
        {android && (
          <SettingsRow
            glyph="plus"
            title="Add widget to home screen"
            action
            onPress={() => requestPinWidget({ widgetName: WIDGET_NAME }).catch(() => undefined)}
            last
          />
        )}
      </Section>

      <Section title="Shared">
        <SettingsRow
          glyph="sync"
          title="Sharing"
          value={sharingSummary(sharing)}
          onPress={() => router.push('/settings/sharing')}
        />
        <SettingsRow
          glyph="sleep"
          title="Day and night"
          value={`Night ${nightText(night)}`}
          onPress={() => router.push('/settings/night')}
          last={!sharing.household}
        />
        {sharing.household && (
          <SettingsRow
            glyph="share"
            title="Caregivers"
            value="Links, no app needed"
            onPress={() => router.push('/settings/caregivers')}
          />
        )}
        {sharing.household && (
          <SettingsRow
            glyph="globe"
            title="Assistants"
            value="Claude and other AI"
            onPress={() => router.push('/settings/assistants')}
            last
          />
        )}
      </Section>

      <Section title="Your data">
        <SettingsRow
          glyph="share"
          title="Export"
          value="CSV, Sprig file"
          onPress={() => router.push('/settings/export')}
        />
        <SettingsRow
          glyph="import"
          title="Import"
          value="Sprig file, Huckleberry"
          onPress={() => router.push('/settings/restore')}
          last
        />
      </Section>

      <Section>
        <SettingsRow glyph="edit" title="Send feedback" action onPress={sendFeedback} />
        <SettingsRow
          glyph="more"
          title="About"
          value={`Version ${VERSION}`}
          onPress={() => router.push('/settings/about')}
          last
        />
      </Section>
    </SettingsPage>
  );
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
