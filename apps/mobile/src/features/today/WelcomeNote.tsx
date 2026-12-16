// A one-line hint at the top of an empty Today, after the Welcome (app/welcome.tsx): how to log the first thing.
// It goes away once anything is logged, and never shows on a phone that's signed in to a shared log.
import { View } from 'react-native';
import { useEntries } from '../../data/log';
import { useSharing } from '../../sync/session';
import { Text, SPACE } from '../../ui/theme';

export function WelcomeNote() {
  const log = useEntries();
  const sharing = useSharing();
  if (log.length > 0 || sharing.user) return null;
  return (
    <View style={{ paddingBottom: SPACE.group }}>
      <Text variant="subheadline" tone="secondary">
        Tap a side to start a feed, or a diaper to log it.
      </Text>
    </View>
  );
}
