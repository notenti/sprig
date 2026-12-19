// One question to ask the doctor, as the Doctor page and the Ask the doctor sheet list it.
import { router } from 'expo-router';
import { View } from 'react-native';
import { askedOn } from '../../data/describe';
import type { EventEntry } from '../../data/schema';
import * as Tracker from '../../data/tracker';
import { Hairline } from '../../ui/components';
import { Mark } from '../milestones/Milestones';
import { haptic } from '../../ui/haptics';
import { Press } from '../../ui/press';
import { Text, SPACE } from '../../ui/theme';

/** One question: its round mark ticks it asked (as a milestone is ticked), then it's struck through with the day. Tap
 * the words to edit. */
export function QuestionRow({ q, first }: { q: EventEntry; first: boolean }) {
  const isAsked = q.askedAt !== null;
  const caption = isAsked ? `Asked ${askedOn(q.askedAt!)}` : null;
  return (
    <View>
      {!first && <Hairline />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.inset, paddingVertical: SPACE.inset }}>
        <Press
          give="scale"
          onPress={() => {
            Tracker.markAsked(q.id, !isAsked);
            if (isAsked) haptic.select();
            else haptic.logged();
          }}
          hitSlop={SPACE.near}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isAsked }}
          accessibilityLabel={`Asked: ${q.text}`}
          accessibilityHint={isAsked ? 'Puts it back on the list to ask' : 'Marks it asked'}
        >
          <Mark ticked={q.askedAt} quiet />
        </Press>
        <Press
          give="fade"
          onPress={() => router.push({ pathname: '/question', params: { id: q.id } })}
          accessibilityRole="button"
          accessibilityLabel={caption ? `${q.text}, ${caption}` : q.text}
          accessibilityHint="Opens it to change or delete"
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.inset }}
        >
          <View style={{ flex: 1, gap: SPACE.part }}>
            <Text
              variant="body"
              weight={500}
              tone={isAsked ? 'tertiary' : 'ink'}
              numberOfLines={3}
              style={isAsked && { textDecorationLine: 'line-through' }}
            >
              {q.text}
            </Text>
            {caption && (
              <Text variant="footnote" tone="secondary">
                {caption}
              </Text>
            )}
          </View>
        </Press>
      </View>
    </View>
  );
}
