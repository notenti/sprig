// Settings › Sharing: share with a partner (src/features/sharing/Sharing.tsx does the work). `code` comes from an
// invite link (src/app/join/[code].tsx), `join` from Welcome's Join my partner.
import { parseInviteCode } from '@sprig/shared';
import { useLocalSearchParams } from 'expo-router';
import { Section } from '../../ui/components';
import { Sharing } from '../../features/sharing/Sharing';
import { SettingsPage } from '../../features/settings/Page';

export default function SharingSettings() {
  const { code, join } = useLocalSearchParams<{ code?: string; join?: string }>();
  return (
    <SettingsPage title="Sharing" intro="Share with a partner, so you both see and add to the same baby, each on your own phone.">
      <Section>
        <Sharing code={code ? parseInviteCode(code) : undefined} join={!!join} />
      </Section>
    </SettingsPage>
  );
}
