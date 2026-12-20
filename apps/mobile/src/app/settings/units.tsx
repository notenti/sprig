// Settings › Units and time: the units numbers are shown in (temperature goes with them; bottles may differ, for a
// hospital's mL beside a home scale's pounds), and home's time zone. Times follow the phone's own 12- or 24-hour switch.
// Entries are always stored in metric.
import { updateSettings, useSettings, type UnitSystem, type VolumeUnit } from '../../data/settings';
import { phoneUsesMetric, usesMetric } from '../../data/units';
import { hereZone, hoursApart, shiftOf, useHereZone, zonePlace } from '../../data/zone';
import { unitTitles, volumeTitles } from '../../features/settings/display';
import { SettingsChoice, SettingsGroup, SettingsItem, SettingsPage, SettingsRow } from '../../features/settings/Page';
import { useNow } from '../../ui/components';

export default function UnitsSettings() {
  const settings = useSettings();
  const units = unitTitles(phoneUsesMetric());
  const volumes = volumeTitles(usesMetric());
  return (
    <SettingsPage title="Units and time" grouped>
      <SettingsGroup
        first
        footer="Automatic follows the phone’s region. Temperature goes with the measurements, and times with the phone’s 12- or 24-hour setting. Entries are always saved in metric."
      >
        <SettingsChoice<UnitSystem>
          title="Measurements"
          value={settings.unitSystem}
          onChange={(unitSystem) => updateSettings({ unitSystem })}
          options={(['automatic', 'us', 'metric'] as const).map((value) => ({ value, title: units[value] }))}
        />
        <SettingsChoice<VolumeUnit>
          title="Bottles"
          value={settings.volumeUnit}
          onChange={(volumeUnit) => updateSettings({ volumeUnit })}
          options={(['automatic', 'oz', 'ml'] as const).map((value) => ({ value, title: volumes[value] }))}
        />
      </SettingsGroup>
      <HomeZone />
    </SettingsPage>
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
    <SettingsGroup
      footer={
        away
          ? `This phone is on ${zonePlace(here)} time, ${hoursApart(ahead)} ${ahead > 0 ? 'behind' : 'ahead of'} home. Times show as the clock read where each entry was logged.`
          : 'Times show as the clock read where each entry was logged.'
      }
    >
      <SettingsItem title="Home time zone" sub={home ? zonePlace(home) : 'Not set'} />
      {away && (
        <SettingsRow title={`Make ${zonePlace(here)} home`} action onPress={() => updateSettings({ homeZone: here })} />
      )}
    </SettingsGroup>
  );
}
