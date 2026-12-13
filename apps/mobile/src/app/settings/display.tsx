// Settings › Display: light, dark or midnight, and the units numbers are shown in.
import { Switch, View } from 'react-native';
import { updateSettings, useSettings, type Appearance, type UnitSystem } from '../../data/settings';
import { APPEARANCE_TITLES, UNIT_TITLES } from '../../features/settings/display';
import { DateTimeField, Row } from '../../features/editor/Form';
import { Section, SettingsPage } from '../../features/settings/Page';
import { startOfDay } from '../../data/queries';
import { Hairline, Segmented, useNow } from '../../ui/components';
import { solid, Text, usePalette } from '../../ui/theme';

export default function DisplaySettings() {
  const settings = useSettings();
  const c = usePalette();
  // Only where it changes something: Light keeps the day look all night, Midnight is already on.
  const canSchedule = settings.appearance !== 'light' && settings.appearance !== 'midnight';
  return (
    <SettingsPage title="Display" intro="On this phone only.">
      <Section
        title="Appearance"
        footer="System follows the phone's light or dark mode. Midnight is dimmer and warmer, for a dark room, and the widgets switch with it."
      >
        <Segmented<Appearance>
          label="Appearance"
          value={settings.appearance}
          onChange={(appearance) => updateSettings({ appearance })}
          options={(['system', 'light', 'dark', 'midnight'] as const).map((value) => ({ value, title: APPEARANCE_TITLES[value] }))}
        />
      </Section>
      {canSchedule && (
        <Section footer="Switches to Midnight between these times, whatever the phone's own mode.">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
            <Text variant="body" weight={500} style={{ flex: 1 }}>
              Midnight at night
            </Text>
            <Switch
              accessibilityLabel="Midnight at night"
              value={settings.midnightAtNight}
              onValueChange={(midnightAtNight) => updateSettings({ midnightAtNight })}
              trackColor={{ true: solid(c, c.ink).fill, false: c.hairline }}
              thumbColor={settings.midnightAtNight ? solid(c, c.ink).ink : c.stone}
            />
          </View>
          {settings.midnightAtNight && (
            <>
              <Hairline />
              <ClockRow label="Starts" minutes={settings.midnightFrom} onChange={(midnightFrom) => updateSettings({ midnightFrom })} />
              <ClockRow label="Ends" minutes={settings.midnightTo} onChange={(midnightTo) => updateSettings({ midnightTo })} last />
            </>
          )}
        </Section>
      )}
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

const MIN = 60_000;

/** A time of day, as minutes after midnight, with the phone's own time picker. */
function ClockRow({ label, minutes, onChange, last }: { label: string; minutes: number; onChange: (m: number) => void; last?: boolean }) {
  const day = startOfDay(useNow(60_000));
  return (
    <Row label={label} last={last}>
      <DateTimeField timeOnly value={day + minutes * MIN} max={day + 24 * 60 * MIN - 1} onChange={(t) => onChange(Math.round((t - day) / MIN))} />
    </Row>
  );
}
