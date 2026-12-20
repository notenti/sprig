// Reminders, from the menu: the household's one-off reminders ("Call the pediatrician at 2 PM"). Set on either phone,
// they show on both, in Today's To do as well; whether a phone also goes off for them is its own choice, in
// Settings › Notifications, with the feed, medicine and wind-down notifications (src/reminders/schedule.ts).
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { Press } from '../ui/press';
import { dateTime } from '../data/format';
import { useReminders } from '../data/reminders';
import { useSettings } from '../data/settings';
import * as Tracker from '../data/tracker';
import { useSharing } from '../sync/session';
import { ScreenHeader, useHeaderDivider } from '../features/timeline/Clock';
import { ButtonLabel, GlyphBadge, Hairline, LineButton, useNow } from '../ui/components';
import { Icon, Text, usePalette, SPACE, ROW_TEXT } from '../ui/theme';
import { confirm } from '../ui/confirm';

export default function RemindersScreen() {
  const { divider, scrollProps } = useHeaderDivider();
  const c = usePalette();
  const now = useNow(30_000);
  const sharing = useSharing();
  const { reminders: r } = useSettings();
  const soon = useReminders().filter((x) => x.at > now);
  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader divider={divider} title="Reminders" />
      <ScrollView
        {...scrollProps}
        contentContainerStyle={{ paddingHorizontal: SPACE.screen, paddingBottom: SPACE.end }}
      >
        <View style={{ paddingTop: SPACE.near }}>
          {soon.map((x, i) => (
            <View key={x.id}>
              {i > 0 && <Hairline inset={ROW_TEXT} />}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: SPACE.inset,
                  paddingVertical: SPACE.inset,
                }}
              >
                <GlyphBadge glyph="bell" />
                <View style={{ flex: 1, gap: SPACE.part }}>
                  <Text variant="subheadline" weight={600} numberOfLines={1}>
                    {x.title || 'Reminder'}
                  </Text>
                  <Text variant="footnote" tone="secondary" figures>
                    {dateTime(x.at)}
                  </Text>
                </View>
                <Press
                  give="fade"
                  onPress={() =>
                    confirm({
                      title: `Delete ${x.title ? `“${x.title}”` : 'this reminder'}?`,
                      message: 'It’s deleted on every phone in the household.',
                      action: 'Delete reminder',
                      onConfirm: () => Tracker.removeReminder(x.id),
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${x.title || 'reminder'}`}
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name="trash" role="solo" text="subheadline" color={c.secondary} />
                </Press>
              </View>
            </View>
          ))}
          <LineButton style={{ marginTop: SPACE.inset }} onPress={() => router.push('/reminder')}>
            <ButtonLabel title="Add reminder" glyph="plus" center />
          </LineButton>
          <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.near }}>
            {sharing.household
              ? 'Shared: they show on every phone in the household, and in Today’s To do.'
              : 'They show in Today’s To do. Once you share with a partner, they show on their phone too.'}{' '}
            {r.oneOff.on
              ? 'This phone goes off for them.'
              : 'This phone doesn’t go off for them: that’s in Settings › Notifications.'}
          </Text>
          {!r.oneOff.on && (
            <LineButton style={{ marginTop: SPACE.inset }} onPress={() => router.push('/settings/notifications')}>
              <ButtonLabel title="Open Notifications" glyph="bell" center />
            </LineButton>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
