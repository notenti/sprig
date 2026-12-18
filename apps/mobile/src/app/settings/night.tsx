// Settings › Day and night: when the baby's night starts and ends, for the household (src/data/night.ts). A sleep
// starting in it is night sleep unless marked a nap, the feed reminder's night gap goes by it, and History's nights,
// night feeds and night sleep follow it.
import { View } from 'react-native';
import { DateTimeField } from '../../features/editor/Form';
import { SettingsPage } from '../../features/settings/Page';
import { startOfDay } from '../../data/queries';
import { DEFAULT_NIGHT, useNightHours } from '../../data/night';
import * as Tracker from '../../data/tracker';
import { ButtonLabel, Hairline, LineButton, Section, useNow } from '../../ui/components';
import { Text, SPACE } from '../../ui/theme';

const MIN = 60_000;

export default function NightSettings() {
  const night = useNightHours();
  const day = startOfDay(useNow(60_000));
  const field = (label: string, minutes: number, onChange: (m: number) => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near, minHeight: 52 }}>
      <Text variant="body" weight={500} style={{ flex: 1 }}>
        {label}
      </Text>
      <DateTimeField
        timeOnly
        value={day + minutes * MIN}
        max={day + 24 * 60 * MIN - 1}
        onChange={(t) => onChange(Math.round((t - day) / MIN))}
      />
    </View>
  );
  const custom = night.from !== DEFAULT_NIGHT.from || night.until !== DEFAULT_NIGHT.until;
  return (
    <SettingsPage title="Day and night" intro="When your baby’s night starts and ends. Both phones use the same hours.">
      <Section
        title="Night"
        footer="A sleep that starts at night counts as night sleep, unless you mark it a nap. The feed reminder’s night gap and History’s nights, night feeds and night sleep go by these hours too."
      >
        {field('Starts', night.from, (from) => Tracker.setNightHours({ from }))}
        <Hairline />
        {field('Ends', night.until, (until) => Tracker.setNightHours({ until }))}
      </Section>
      {custom && (
        <View style={{ paddingTop: SPACE.group }}>
          <LineButton onPress={() => Tracker.setNightHours(DEFAULT_NIGHT)}>
            <ButtonLabel title="Back to 7 PM to 6 AM" center />
          </LineButton>
        </View>
      )}
    </SettingsPage>
  );
}
