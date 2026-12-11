// Settings › Today: which optional rows Today shows. Hidden ones stay in the + menu.
import { Switch, View } from 'react-native';
import { KIND_TITLES } from '../../data/describe';
import { TODAY_OPTIONAL_KINDS, updateSettings, useSettings } from '../../data/settings';
import { Section, SettingsPage } from '../../features/settings/Page';
import { Hairline } from '../../ui/components';
import { tint } from '../../ui/palette';
import { Icon, kindColor, Text, usePalette } from '../../ui/theme';

export default function TodaySettings() {
  const c = usePalette();
  const settings = useSettings();
  return (
    <SettingsPage title="Today">
      <Section title="Show on Today" footer="Hidden rows are still in the + menu, and show up on a day they're logged.">
        {TODAY_OPTIONAL_KINDS.map((k, i) => (
          <View key={k}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingVertical: 6 }}>
              <Icon name={k} role="lead" color={kindColor(c, k)} />
              <Text style={{ flex: 1 }}>{KIND_TITLES[k]}</Text>
              <Switch
                accessibilityLabel={`Show ${KIND_TITLES[k].toLowerCase()} on Today`}
                value={settings.todayKinds.includes(k)}
                trackColor={{ true: tint(c.moss, true), false: c.hairline }}
                thumbColor={settings.todayKinds.includes(k) ? c.moss : c.stone}
                onValueChange={(on) =>
                  updateSettings({
                    todayKinds: TODAY_OPTIONAL_KINDS.filter((x) => (x === k ? on : settings.todayKinds.includes(x))),
                  })
                }
              />
            </View>
            {i < TODAY_OPTIONAL_KINDS.length - 1 && <Hairline inset={38} />}
          </View>
        ))}
      </Section>
    </SettingsPage>
  );
}
