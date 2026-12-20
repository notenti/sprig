// Settings › Baby's night: when the baby's night starts and ends, for the household (src/data/night.ts). A sleep
// starting in it is night sleep unless marked a nap, the feed notification's night gap goes by it, History's nights,
// night feeds and night sleep follow it, and Midnight comes on for it (Settings › Appearance).
import { DateTimeField } from '../../features/editor/Form';
import { SettingsGroup, SettingsItem, SettingsPage, SettingsRow } from '../../features/settings/Page';
import { startOfDay } from '../../data/queries';
import { DEFAULT_NIGHT, nightText, useNightHours } from '../../data/night';
import * as Tracker from '../../data/tracker';
import { useNow } from '../../ui/components';

const MIN = 60_000;

export default function NightSettings() {
  const night = useNightHours();
  const day = startOfDay(useNow(60_000));
  const field = (minutes: number, onChange: (m: number) => void) => (
    <DateTimeField
      timeOnly
      value={day + minutes * MIN}
      max={day + 24 * 60 * MIN - 1}
      onChange={(t) => onChange(Math.round((t - day) / MIN))}
    />
  );
  const custom = night.from !== DEFAULT_NIGHT.from || night.until !== DEFAULT_NIGHT.until;
  return (
    <SettingsPage
      title="Baby’s night"
      intro="When your baby’s night starts and ends. Both phones use the same hours."
      grouped
    >
      <SettingsGroup
        first
        footer="A sleep that starts at night counts as night sleep, unless you mark it a nap. The feed notification’s night gap, History’s nights and Midnight go by these hours too."
      >
        <SettingsItem title="Starts">{field(night.from, (from) => Tracker.setNightHours({ from }))}</SettingsItem>
        <SettingsItem title="Ends">{field(night.until, (until) => Tracker.setNightHours({ until }))}</SettingsItem>
      </SettingsGroup>
      {custom && (
        <SettingsGroup>
          <SettingsRow
            title={`Back to ${nightText(DEFAULT_NIGHT)}`}
            action
            onPress={() => Tracker.setNightHours(DEFAULT_NIGHT)}
          />
        </SettingsGroup>
      )}
    </SettingsPage>
  );
}
