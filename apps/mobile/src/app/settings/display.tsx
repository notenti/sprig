// Settings › Display: light, dark or midnight, Today's hello, the units numbers are shown in, 12- or 24-hour times,
// and home's time zone.
import type { ReactNode } from 'react';
import { Switch, View } from 'react-native';
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { ROW_LAYOUT } from '../../ui/arrive';
import { MS } from '../../ui/physics';
import {
  updateSettings,
  useSettings,
  type Appearance,
  type TemperatureUnit,
  type VolumeUnit,
  type TimeFormat,
  type UnitSystem,
} from '../../data/settings';
import {
  APPEARANCE_GLYPHS,
  APPEARANCE_NOTES,
  APPEARANCE_TITLES,
  TEMPERATURE_TITLES,
  TIME_TITLES,
  UNIT_TITLES,
  VOLUME_TITLES,
} from '../../features/settings/display';
import { DateTimeField } from '../../features/editor/Form';
import { SettingsPage } from '../../features/settings/Page';
import { startOfDay } from '../../data/queries';
import { ButtonLabel, Hairline, LineButton, Segmented, useNow, Section } from '../../ui/components';
import { switchColors, Text, usePalette, useReduceMotion, SPACE } from '../../ui/theme';
import { hereZone, hoursApart, shiftOf, useHereZone, zonePlace } from '../../data/zone';

export default function DisplaySettings() {
  const settings = useSettings();
  const c = usePalette();
  // Only where it changes something: Light keeps the day look all night, Midnight is already on.
  const canSchedule = settings.appearance !== 'light' && settings.appearance !== 'midnight';
  // Midnight's hours come and go with Appearance and its switch: they fade, and what's below slides, rather than
  // jumping. None of it with Reduce Motion.
  const reduce = useReduceMotion();
  const appear = reduce ? undefined : FadeIn.duration(MS.fade);
  const leave = reduce ? undefined : FadeOut.duration(120);
  const move = reduce ? undefined : ROW_LAYOUT;
  return (
    <SettingsPage title="Display" intro="On this phone only.">
      <Section title="Appearance">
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
        <Reanimated.View layout={move}>
          <Text variant="footnote" tone="secondary" style={{ marginTop: SPACE.part, marginBottom: SPACE.inset }}>
            {APPEARANCE_NOTES[settings.appearance]}
          </Text>
        </Reanimated.View>
        {canSchedule && (
          <Reanimated.View entering={appear} exiting={leave} layout={move}>
            <Hairline />
            <UnitRow label="Midnight at night" last>
              <Switch
                accessibilityLabel="Midnight at night"
                value={settings.midnightAtNight}
                onValueChange={(midnightAtNight) => updateSettings({ midnightAtNight })}
                {...switchColors(c, settings.midnightAtNight)}
              />
            </UnitRow>
            {settings.midnightAtNight && (
              <Reanimated.View entering={appear} exiting={leave}>
                <Hairline />
                <MidnightHours from={settings.midnightFrom} to={settings.midnightTo} />
              </Reanimated.View>
            )}
          </Reanimated.View>
        )}
      </Section>
      <Reanimated.View layout={move}>
        <Section
          title="Today"
          footer="When you open Sprig in a new part of the day, the title says hello with a little sky, then goes back to Today."
        >
          <UnitRow label="Say hello" last>
            <Switch
              accessibilityLabel="Say hello"
              value={settings.greeting}
              onValueChange={(greeting) => updateSettings({ greeting })}
              {...switchColors(c, settings.greeting)}
            />
          </UnitRow>
        </Section>
      </Reanimated.View>
      <Reanimated.View layout={move}>
        <Section
          title="Units"
          footer="Auto follows the phone: its region for measurements, its 24-hour switch for time. Auto temperature and volume go with measurements. Entries are always stored in metric."
        >
          <UnitRow label="Measurements">
            <Segmented<UnitSystem>
              compact
              label="Measurements"
              value={settings.unitSystem}
              onChange={(unitSystem) => updateSettings({ unitSystem })}
              options={(['automatic', 'metric', 'us'] as const).map((value) => ({
                value,
                title: UNIT_TITLES[value],
              }))}
            />
          </UnitRow>
          <UnitRow label="Temperature">
            <Segmented<TemperatureUnit>
              compact
              label="Temperature"
              value={settings.temperatureUnit}
              onChange={(temperatureUnit) => updateSettings({ temperatureUnit })}
              options={(['automatic', 'c', 'f'] as const).map((value) => ({
                value,
                title: TEMPERATURE_TITLES[value],
              }))}
            />
          </UnitRow>
          <UnitRow label="Volume">
            <Segmented<VolumeUnit>
              compact
              label="Volume"
              value={settings.volumeUnit}
              onChange={(volumeUnit) => updateSettings({ volumeUnit })}
              options={(['automatic', 'ml', 'oz'] as const).map((value) => ({
                value,
                title: VOLUME_TITLES[value],
              }))}
            />
          </UnitRow>
          <UnitRow label="Time" last>
            <Segmented<TimeFormat>
              compact
              label="Time"
              value={settings.timeFormat}
              onChange={(timeFormat) => updateSettings({ timeFormat })}
              options={(['automatic', '12h', '24h'] as const).map((value) => ({
                value,
                title: TIME_TITLES[value],
              }))}
            />
          </UnitRow>
        </Section>
      </Reanimated.View>
      <Reanimated.View layout={move}>
        <HomeZone />
      </Reanimated.View>
    </SettingsPage>
  );
}

/** A label (or, for Appearance, the name of the one chosen), and its choice at the end of the row. */
function UnitRow({ label, last, children }: { label: string; last?: boolean; children: ReactNode }) {
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.inset, minHeight: 52 }}>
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

/** When Midnight comes on and goes off, on one line: "Between [10:00 PM] and [6:00 AM]". */
function MidnightHours({ from, to }: { from: number; to: number }) {
  const day = startOfDay(useNow(60_000));
  const field = (minutes: number, onChange: (m: number) => void) => (
    <DateTimeField
      timeOnly
      value={day + minutes * MIN}
      max={day + 24 * 60 * MIN - 1}
      onChange={(t) => onChange(Math.round((t - day) / MIN))}
    />
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near, minHeight: 52 }}>
      <Text variant="body" weight={500} style={{ flex: 1 }}>
        Between
      </Text>
      {field(from, (midnightFrom) => updateSettings({ midnightFrom }))}
      <Text variant="body" tone="secondary">
        and
      </Text>
      {field(to, (midnightTo) => updateSettings({ midnightTo }))}
    </View>
  );
}

/**
 * Home time zone: where the family lives. Entries keep the zone they were logged in; ones saved before Sprig kept
 * zones read in home time, so they stay put on a trip. Set once, to where the phone was; away from it, one tap makes
 * here home (after a move).
 */
function HomeZone() {
  const home = useSettings().homeZone ?? hereZone();
  const here = useHereZone();
  const now = useNow(60_000);
  const away = here !== null && home !== null && here !== home && shiftOf(home, now) !== 0;
  const ahead = home ? shiftOf(home, now) : 0;
  return (
    <Section
      title="Time zone"
      footer="Times show as the clock read where each entry was logged. Older entries, saved before Sprig kept time zones, read in home time."
    >
      <UnitRow label="Home" last={!away}>
        <Text variant="body" tone="secondary">
          {home ? zonePlace(home) : 'Not set'}
        </Text>
      </UnitRow>
      {away && (
        <View style={{ gap: SPACE.near, paddingVertical: SPACE.inset }}>
          <Text variant="footnote" tone="secondary">
            This phone is on {zonePlace(here)} time, {hoursApart(ahead)} {ahead > 0 ? 'behind' : 'ahead of'} home.
          </Text>
          <LineButton
            compact
            style={{ alignSelf: 'flex-start' }}
            onPress={() => updateSettings({ homeZone: here })}
            accessibilityHint="Makes this time zone home"
          >
            <ButtonLabel title={`Set to ${zonePlace(here)}`} />
          </LineButton>
        </View>
      )}
    </Section>
  );
}
