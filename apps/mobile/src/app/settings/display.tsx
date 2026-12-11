// Settings › Display: light or dark, and the units numbers are shown in.
import { updateSettings, useSettings, type Appearance, type UnitSystem } from '../../data/settings';
import { APPEARANCE_TITLES, UNIT_TITLES } from '../../features/settings/display';
import { Section, SettingsPage } from '../../features/settings/Page';
import { Segmented } from '../../ui/components';

export default function DisplaySettings() {
  const settings = useSettings();
  return (
    <SettingsPage title="Display" intro="On this phone only.">
      <Section title="Appearance" footer="System follows the phone's light or dark mode. The widgets always do.">
        <Segmented<Appearance>
          label="Appearance"
          value={settings.appearance}
          onChange={(appearance) => updateSettings({ appearance })}
          options={(['system', 'light', 'dark'] as const).map((value) => ({ value, title: APPEARANCE_TITLES[value] }))}
        />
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
