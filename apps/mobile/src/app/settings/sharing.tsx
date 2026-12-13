// Settings › Sharing: the account and household (src/features/sharing/Sharing.tsx does the work).
import { Section } from '../../ui/components';
import { Sharing } from '../../features/sharing/Sharing';
import { SettingsPage } from '../../features/settings/Page';

export default function SharingSettings() {
  return (
    <SettingsPage title="Sharing" intro="Share Sprig with a partner, so you both see and add to the same baby. It's optional: everything stays on this phone too.">
      <Section>
        <Sharing />
      </Section>
    </SettingsPage>
  );
}
