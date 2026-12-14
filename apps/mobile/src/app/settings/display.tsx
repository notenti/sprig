// Settings › Display: light, dark or midnight, the units numbers are shown in, and 12- or 24-hour times.
import type { ReactNode } from 'react';
import { Switch, View } from 'react-native';
import { updateSettings, useSettings, type Appearance, type TemperatureUnit, type TimeFormat, type UnitSystem } from '../../data/settings';
import { APPEARANCE_GLYPHS, APPEARANCE_NOTES, APPEARANCE_TITLES, TEMPERATURE_TITLES, TIME_TITLES, UNIT_TITLES } from '../../features/settings/display';
import { DateTimeField, Row } from '../../features/editor/Form';
import { SettingsPage } from '../../features/settings/Page';
import { startOfDay } from '../../data/queries';
import { Hairline, Segmented, useNow, Section } from '../../ui/components';
import { solid, Text, usePalette } from '../../ui/theme';

export default function DisplaySettings() {
  const settings = useSettings();
  const c = usePalette();
  // Only where it changes something: Light keeps the day look all night, Midnight is already on.
  const canSchedule = settings.appearance !== 'light' && settings.appearance !== 'midnight';
  return (
    <SettingsPage title="Display" intro="On this phone only.">
      <Section title="Appearance" footer={APPEARANCE_NOTES[settings.appearance]}>
        <UnitRow label={APPEARANCE_TITLES[settings.appearance]} last>
          <Segmented<Appearance>
            compact
            label="Appearance"
            value={settings.appearance}
            onChange={(appearance) => updateSettings({ appearance })}
            options={(['system', 'light', 'dark', 'midnight'] as const).map((value) => ({
              value,
              title: APPEARANCE_TITLES[value],
              glyph: APPEARANCE_GLYPHS[value],
            }))}
          />
        </UnitRow>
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
      <Section title="Units" footer="Auto follows the phone: its region for measurements, its 24-hour switch for time. Auto temperature goes with measurements. Entries are always stored in metric.">
        <UnitRow label="Measurements">
          <Segmented<UnitSystem>
            compact
            label="Measurements"
            value={settings.unitSystem}
            onChange={(unitSystem) => updateSettings({ unitSystem })}
            options={(['automatic', 'metric', 'us'] as const).map((value) => ({ value, title: UNIT_TITLES[value] }))}
          />
        </UnitRow>
        <UnitRow label="Temperature">
          <Segmented<TemperatureUnit>
            compact
            label="Temperature"
            value={settings.temperatureUnit}
            onChange={(temperatureUnit) => updateSettings({ temperatureUnit })}
            options={(['automatic', 'c', 'f'] as const).map((value) => ({ value, title: TEMPERATURE_TITLES[value] }))}
          />
        </UnitRow>
        <UnitRow label="Time" last>
          <Segmented<TimeFormat>
            compact
            label="Time"
            value={settings.timeFormat}
            onChange={(timeFormat) => updateSettings({ timeFormat })}
            options={(['automatic', '12h', '24h'] as const).map((value) => ({ value, title: TIME_TITLES[value] }))}
          />
        </UnitRow>
      </Section>
    </SettingsPage>
  );
}

/** A label (or, for Appearance, the name of the one chosen), and its choice at the end of the row. */
function UnitRow({ label, last, children }: { label: string; last?: boolean; children: ReactNode }) {
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
        <Text variant="body" weight={500} style={{ flex: 1 }}>
          {label}
        </Text>
        {children}
      </View>
      {!last && <Hairline />}
    </>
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
