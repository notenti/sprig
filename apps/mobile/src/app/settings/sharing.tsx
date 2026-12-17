// Settings › Sharing: share with a partner (src/features/sharing/Sharing.tsx does the work). `code` comes from an
// invite link (src/app/join/[code].tsx), `join` from Welcome's Join my partner.
import { parseInviteCode } from '@sprig/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { updateSettings, useSettings, WHATS_NEW } from '../../data/settings';
import { useSharing } from '../../sync/session';
import { Section } from '../../ui/components';
import { Sharing } from '../../features/sharing/Sharing';
import { SettingsPage } from '../../features/settings/Page';

export default function SharingSettings() {
  const { code, join } = useLocalSearchParams<{ code?: string; join?: string }>();
  const { household } = useSharing();
  const { welcomed } = useSettings();
  // Opened from Welcome's Join my partner: Back goes to Welcome until the phone joins (or starts) a household,
  // then Welcome is done and Back goes to Today.
  const [fromWelcome] = useState(() => !welcomed);
  useEffect(() => {
    if (fromWelcome && household && !welcomed) updateSettings({ whatsNew: WHATS_NEW, welcomed: true });
  }, [fromWelcome, household, welcomed]);
  const toToday = () => {
    router.dismissAll();
    router.replace('/');
  };
  return (
    <SettingsPage
      onBack={fromWelcome && welcomed ? toToday : undefined}
      title="Sharing"
      intro="Share with a partner, so you both see and add to the same baby, each on your own phone."
    >
      <Section>
        <Sharing code={code ? parseInviteCode(code) : undefined} join={!!join} />
      </Section>
    </SettingsPage>
  );
}
