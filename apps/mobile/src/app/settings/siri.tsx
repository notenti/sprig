// Settings › Siri (iPhone): what to say. The phrases are the App Shortcuts in plugins/app-intents/LiveActivityIntents.swift
// (SprigShortcuts), written out with each choice filled in; keep the two in step. Parents of other trackers said they
// couldn't find their app's voice commands, so the list is one tap from Settings.
import { View } from 'react-native';
import { SettingsPage } from '../../features/settings/Page';
import { Section } from '../../ui/components';
import { Text, SPACE } from '../../ui/theme';

const GROUPS: { title: string; phrases: string[]; footer?: string }[] = [
  {
    title: 'Diapers',
    phrases: ['Log pee in Sprig', 'Log poop in Sprig', 'Log pee and poop in Sprig'],
  },
  {
    title: 'Nursing',
    phrases: [
      'Start nursing in Sprig',
      'Start nursing on the left in Sprig',
      'Switch to right in Sprig',
      'Stop nursing in Sprig',
    ],
    footer: '“Start nursing” starts the side up next. Stopping saves the feed.',
  },
  {
    title: 'Sleep',
    phrases: ['Baby fell asleep in Sprig', 'Baby woke up in Sprig'],
  },
];

export default function SiriSettings() {
  return (
    <SettingsPage title="Siri" intro="Say “Hey Siri”, then one of these. Siri logs for the baby shown here.">
      {GROUPS.map((g) => (
        <Section key={g.title} title={g.title} footer={g.footer}>
          <View style={{ gap: SPACE.near }}>
            {g.phrases.map((p) => (
              <Text key={p} variant="body">
                “{p}”
              </Text>
            ))}
          </View>
        </Section>
      ))}
      <Section footer="They’re in the Shortcuts app too, to put on the Action button or a Home Screen.">{null}</Section>
    </SettingsPage>
  );
}
