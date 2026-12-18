// Settings › Details when logging: what Today's Diaper row asks after Pee or Poop, on this phone. No diaper details
// by default. (How the baby is fed isn't a setting: Today's Feed row follows the last day's feeds, queries.ts
// recentFeeding.)
import { Switch, View } from 'react-native';
import { updateSettings, useSettings, type AskDetails } from '../../data/settings';
import { SettingsPage } from '../../features/settings/Page';
import { Hairline, Section } from '../../ui/components';
import { switchColors, Text, usePalette, SPACE } from '../../ui/theme';

const ROWS: { key: keyof AskDetails; title: string; sub: string }[] = [
  { key: 'peeAmount', title: 'Pee amount', sub: 'Small, medium or large' },
  { key: 'poopAmount', title: 'Poop amount', sub: 'Small, medium or large' },
  { key: 'poopColor', title: 'Poop color', sub: 'Yellow, green, brown, black, red or white' },
];

export default function DetailsSettings() {
  const { askDetails } = useSettings();
  const c = usePalette();
  return (
    <SettingsPage title="Details when logging" intro="On this phone only.">
      <Section
        title="After a diaper change"
        footer="Off, one tap logs it and you can add these later with Edit. On, the row offers them for a few seconds after logging. Widgets always log with one tap."
      >
        {ROWS.map((r, i) => (
          <View key={r.key}>
            {i > 0 && <Hairline />}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.inset,
                paddingVertical: SPACE.inset,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text variant="body" weight={500}>
                  {r.title}
                </Text>
                <Text variant="footnote" tone="secondary">
                  {r.sub}
                </Text>
              </View>
              <Switch
                accessibilityLabel={`Ask for ${r.title.toLowerCase()}`}
                value={askDetails[r.key]}
                onValueChange={(on) => updateSettings({ askDetails: { ...askDetails, [r.key]: on } })}
                {...switchColors(c, askDetails[r.key])}
              />
            </View>
          </View>
        ))}
      </Section>
    </SettingsPage>
  );
}
