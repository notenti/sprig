// Settings › Siri (iPhone): what to say. The phrases are the App Shortcuts in plugins/app-intents/LiveActivityIntents.swift
// (SprigShortcuts), written out with each choice filled in; keep the two in step. Parents of other trackers said they
// couldn't find their app's voice commands, so the list is one tap from Settings.
import { SettingsGroup, SettingsItem, SettingsPage } from '../../features/settings/Page';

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
    <SettingsPage title="Siri" intro="Say “Hey Siri”, then one of these. Siri logs for the baby shown here." grouped>
      {GROUPS.map((g, i) => (
        <SettingsGroup key={g.title} first={i === 0} label={g.title} footer={g.footer}>
          {g.phrases.map((p) => (
            <SettingsItem key={p} title={`“${p}”`} />
          ))}
        </SettingsGroup>
      ))}
      <SettingsGroup footer="They’re in the Shortcuts app too, to put on the Action button or a Home Screen.">
        {null}
      </SettingsGroup>
    </SettingsPage>
  );
}
