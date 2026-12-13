// First launch: a short note at the top of an empty Today, with the two things worth doing before the first
// entry (the baby's name and birth date, or joining a partner's log). It goes away once anything is logged,
// and never shows on a phone that's signed in or already has a name: no separate welcome screen to get past.
import { router } from 'expo-router';
import { View } from 'react-native';
import { useBabies } from '../../data/babies';
import { useEntries } from '../../data/log';
import { useSharing } from '../../sync/session';
import { ButtonLabel, LineButton } from '../../ui/components';
import { Text } from '../../ui/theme';

export function WelcomeNote() {
  const log = useEntries();
  const { current } = useBabies();
  const sharing = useSharing();
  if (log.length > 0 || current.name || current.birth != null || sharing.user) return null;
  return (
    <View style={{ gap: 10, paddingBottom: 16 }}>
      <Text variant="subheadline" tone="secondary">
        Tap a side to start a feed, or a diaper to log it. Everything stays on this phone.
      </Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <LineButton compact onPress={() => router.push('/babies')}>
          <ButtonLabel title="Add name and birth date" glyph="edit" />
        </LineButton>
        <LineButton compact onPress={() => router.push('/settings/sharing')}>
          <ButtonLabel title="Join a partner’s log" glyph="sync" />
        </LineButton>
      </View>
    </View>
  );
}
