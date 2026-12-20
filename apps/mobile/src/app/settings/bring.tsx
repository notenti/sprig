// Settings › Your data › From another app (and Welcome's "Bring your history from another app"): the
// baby trackers Sprig can read an export from. Each opens a preview of what it would add before anything is written.
import { SettingsGroup, SettingsPage, SettingsRow } from '../../features/settings/Page';
import { importHuckleberry } from '../../features/settings/pickImport';

export default function BringHistory() {
  return (
    <SettingsPage
      title="From another app"
      intro="Sprig reads the file another baby tracker exports. You see what it would add before anything is added."
      grouped
    >
      <SettingsGroup
        first
        footer="In the other app, export your data and save the file to Files, iCloud Drive or Google Drive, then pick it here."
      >
        <SettingsRow glyph="import" title="Huckleberry" value="CSV file" action onPress={importHuckleberry} />
      </SettingsGroup>
    </SettingsPage>
  );
}
