// "You're on Los Angeles time now": in the line under Today's title, once, after the phone lands in a new time zone,
// until Got it. Or, when the parents are apart, the baby's clock: "Mia's on London time, 8:40 AM there". What it says,
// and when, is data/zone.ts's (`useZoneNote`); this only draws it: a small globe, the words, and Got it when it asks
// for one. TodayHeader shows it in place of the day's line (Greeting.tsx's DayLine) while it's there.
import { View } from 'react-native';
import type { ZoneNote as Note } from '../../data/zone';
import { ButtonLabel, LineButton } from '../../ui/components';
import { Icon, Text, usePalette, SPACE } from '../../ui/theme';

export function ZoneLine({ note }: { note: Note }) {
  const c = usePalette();
  return (
    <View style={{ gap: SPACE.near, paddingBottom: note.dismiss ? SPACE.near : 0 }}>
      <View
        style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.near }}
        accessible
        accessibilityLabel={note.text}
      >
        <Icon name="globe" text="subheadline" color={c.ink} />
        <View style={{ flex: 1 }}>
          <Text variant="subheadline" weight={600}>
            {note.title}
          </Text>
          {note.detail && (
            <Text variant="subheadline" tone="secondary" figures>
              {note.detail}
            </Text>
          )}
        </View>
      </View>
      {note.dismiss && (
        <View style={{ alignSelf: 'flex-start' }}>
          <LineButton compact onPress={note.dismiss} accessibilityHint="Hides this note">
            <ButtonLabel title="Got it" />
          </LineButton>
        </View>
      )}
    </View>
  );
}
