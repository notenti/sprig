// One question to ask the doctor, as the Doctor page and the Ask the doctor sheet list it.
import { router } from 'expo-router';
import { View } from 'react-native';
import { askedOn } from '../../data/describe';
import type { EventEntry } from '../../data/schema';
import * as Tracker from '../../data/tracker';
import { Hairline, LineButton } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { Press } from '../../ui/press';
import { Icon, Text, usePalette, SPACE, PILL } from '../../ui/theme';

/** One question: its text and when it was noted, with Asked; once asked, struck through with the day. Tap to edit. */
export function QuestionRow({ q, first }: { q: EventEntry; first: boolean }) {
  const c = usePalette();
  const isAsked = q.askedAt !== null;
  const caption = isAsked ? `Asked ${askedOn(q.askedAt!)}` : `Noted ${askedOn(q.at)}`;
  return (
    <View>
      {!first && <Hairline />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.inset, paddingVertical: SPACE.inset }}>
        <Press
          give="fade"
          onPress={() => router.push({ pathname: '/question', params: { id: q.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${q.text}, ${caption}`}
          accessibilityHint="Opens it to change or delete"
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.inset }}
        >
          <Icon name={isAsked ? 'check' : 'question'} role="lead" text="body" color={isAsked ? c.tertiary : c.ink} />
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
            <Text variant="footnote" tone="secondary">
              {caption}
            </Text>
          </View>
        </Press>
        {!isAsked && (
          <LineButton
            style={{ minHeight: 44, paddingHorizontal: SPACE.group, borderRadius: PILL }}
            onPress={() => {
              Tracker.markAsked(q.id, true);
              haptic.logged();
            }}
            accessibilityLabel={`Asked: ${q.text}`}
            accessibilityHint="Marks it asked"
          >
            <Text variant="subheadline" weight={600} color={c.ink}>
              Asked
            </Text>
          </LineButton>
        )}
      </View>
    </View>
  );
}
