// Settings › Today: which optional rows Today shows. Hidden ones stay in the + menu.
import { Switch, View } from 'react-native';
import { KIND_TITLES } from '../../data/describe';
import { TODAY_OPTIONAL_KINDS, updateSettings, useSettings } from '../../data/settings';
import { Row } from '../../features/editor/Form';
import { Section, SettingsPage } from '../../features/settings/Page';
import { tint } from '../../ui/palette';
import { Icon, kindColor, usePalette } from '../../ui/theme';

export default function TodaySettings() {
  const c = usePalette();
  const settings = useSettings();
  return (
    <SettingsPage title="Today">
      <Section title="Show on Today" footer="Hidden rows are still in the + menu, and show up on a day they're logged.">
        {TODAY_OPTIONAL_KINDS.map((k, i) => (
          <Row key={k} label={KIND_TITLES[k]} last={i === TODAY_OPTIONAL_KINDS.length - 1}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Icon name={k} role="lead" color={kindColor(c, k)} />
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
          </Row>
        ))}
      </Section>
    </SettingsPage>
  );
}
