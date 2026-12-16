// A quiet line under the since strip when a shared log hasn't synced for a while, so a parent knows the
// other phone may be behind. Says nothing when all is well, and nothing when the log isn't shared.
import { dateTime, time } from '../../data/format';
import { notSyncedSince } from '../../sync/stale';
import { useSharing } from '../../sync/session';
import { useNow } from '../../ui/components';
import { Icon, Text, usePalette, SPACE } from '../../ui/theme';
import { View } from 'react-native';
import { startOfDay } from '../../data/queries';

export function SyncNote() {
  const s = useSharing();
  const now = useNow(60_000);
  const c = usePalette();
  const at = notSyncedSince(s, now);
  if (at === null) return null;
  const when = at >= startOfDay(now) ? time(at) : dateTime(at);
  return (
    <View
      accessible
      accessibilityLabel={`Not synced since ${when}. Your partner's phone may be behind.`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near, paddingBottom: SPACE.inset }}
    >
      <Icon name="sync" role="lead" text="footnote" color={c.secondary} />
      <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
        Not synced since {when}. Your partner’s phone may be behind.
      </Text>
    </View>
  );
}
