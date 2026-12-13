// Settings › Sharing: the account and household (src/features/sharing/Sharing.tsx does the work).
import { Section } from '../../ui/components';
import { Sharing } from '../../features/sharing/Sharing';
import { SettingsPage } from '../../features/settings/Page';

export default function SharingSettings() {
  return (
    <SettingsPage title="Sharing" intro="Share one log with a partner's phone. It's optional: the log always stays on this phone too.">
      <Section>
        <Sharing />
      </Section>
    </SettingsPage>
  );
}
