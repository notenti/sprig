// Settings › Display: light, dark or midnight, and the units numbers are shown in.
import { Switch, View } from 'react-native';
import { updateSettings, useSettings, type Appearance, type UnitSystem } from '../../data/settings';
import { APPEARANCE_TITLES, UNIT_TITLES } from '../../features/settings/display';
import { Section, SettingsPage } from '../../features/settings/Page';
import { Segmented } from '../../ui/components';
import { tint } from '../../ui/palette';
import { Text, usePalette } from '../../ui/theme';

export default function DisplaySettings() {
  const settings = useSettings();
  const c = usePalette();
  // Only where it changes something: Light keeps the day look all night, Midnight is already on.
  const canSchedule = settings.appearance !== 'light' && settings.appearance !== 'midnight';
  return (
    <SettingsPage title="Display" intro="On this phone only.">
      <Section
        title="Appearance"
        footer="System follows the phone's light or dark mode. Midnight is dimmer and warmer, for a dark room. The widgets always follow the phone."
      >
        <Segmented<Appearance>
          label="Appearance"
          value={settings.appearance}
          onChange={(appearance) => updateSettings({ appearance })}
          options={(['system', 'light', 'dark', 'midnight'] as const).map((value) => ({ value, title: APPEARANCE_TITLES[value] }))}
        />
        {canSchedule && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, marginTop: 4 }}>
            <Text variant="body" weight={500} style={{ flex: 1 }}>
              Midnight from 10 PM to 6 AM
            </Text>
            <Switch
              accessibilityLabel="Midnight from 10 PM to 6 AM"
              value={settings.midnightAtNight}
              onValueChange={(midnightAtNight) => updateSettings({ midnightAtNight })}
              trackColor={{ true: tint(c.moss, true), false: c.hairline }}
              thumbColor={settings.midnightAtNight ? c.moss : c.stone}
            />
          </View>
        )}
      </Section>
      <Section title="Units" footer="Automatic follows the phone's region. Entries are always stored in metric.">
        <Segmented<UnitSystem>
          label="Units"
          value={settings.unitSystem}
          onChange={(unitSystem) => updateSettings({ unitSystem })}
          options={(['automatic', 'metric', 'us'] as const).map((value) => ({ value, title: UNIT_TITLES[value] }))}
        />
      </Section>
    </SettingsPage>
  );
}
