// An invite link: https://sprigbaby.app/join/ABC-234 (Universal Links and App Links; the website serves the files
// that tie it to Sprig) or sprig://join/ABC-234. Opens Settings › Sharing ready to join with the code. A phone that
// joins this way skips Welcome: the baby's details come from the partner.
import { parseInviteCode } from '@sprig/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { updateSettings } from '../../data/settings';

export default function Join() {
  const { code } = useLocalSearchParams<{ code: string }>();
  useEffect(() => {
    const parsed = parseInviteCode(code ?? '');
    updateSettings({ welcomed: true });
    router.replace('/');
    router.push(parsed ? { pathname: '/settings/sharing', params: { code: parsed } } : '/settings/sharing');
  }, [code]);
  return null;
}
