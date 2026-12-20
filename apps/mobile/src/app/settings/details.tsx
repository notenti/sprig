// Settings › Diaper details: what Today's Diaper row asks after Pee or Poop, on this phone. No details by default. (How
// the baby is fed isn't a setting: Today's Feed row follows the last day's feeds, queries.ts recentFeeding.)
import { updateSettings, useSettings, type AskDetails } from '../../data/settings';
import { SettingsGroup, SettingsPage, SettingsSwitch } from '../../features/settings/Page';

const ROWS: { key: keyof AskDetails; title: string; sub: string }[] = [
  { key: 'peeAmount', title: 'Pee amount', sub: 'Small, medium or large' },
  { key: 'poopAmount', title: 'Poop amount', sub: 'Small, medium or large' },
  { key: 'poopColor', title: 'Poop color', sub: 'Yellow, green, brown, black, red or white' },
];

export default function DetailsSettings() {
  const { askDetails } = useSettings();
  return (
    <SettingsPage title="Diaper details" grouped>
      <SettingsGroup
        first
        footer="On, Today’s Diaper row offers these for a few seconds after you log pee or poop. Off, one tap logs it and you can add them later with Edit. Widgets always log with one tap. On this phone only."
      >
        {ROWS.map((r) => (
          <SettingsSwitch
            key={r.key}
            title={r.title}
            sub={r.sub}
            label={`Ask for ${r.title.toLowerCase()}`}
            value={askDetails[r.key]}
            onChange={(on) => updateSettings({ askDetails: { ...askDetails, [r.key]: on } })}
          />
        ))}
      </SettingsGroup>
    </SettingsPage>
  );
}
