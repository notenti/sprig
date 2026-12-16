// "You're on Los Angeles time now": on Today, once, after the phone lands in a new time zone, until Got it. Or, when
// the parents are apart, the baby's clock: "Mia's on London time, 8:40 AM there". What it says, and when, is
// data/zone.ts's (`useZoneNote`); this only draws it, as a row: a globe on a wash badge, the words, Got it.
import { View } from 'react-native';
import { useBabies } from '../../data/babies';
import { useZoneNote } from '../../data/zone';
import { ButtonLabel, LineButton } from '../../ui/components';
import { Icon, Text, usePalette, SPACE } from '../../ui/theme';

export function ZoneNote() {
  const c = usePalette();
  const { current: baby } = useBabies();
  const note = useZoneNote(baby?.name || null);
  if (!note) return null;
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.inset, paddingBottom: SPACE.group }}
      accessible={!note.dismiss}
      accessibilityLabel={note.dismiss ? undefined : note.text}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: c.wash,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="globe" role="lead" text="subheadline" color={c.ink} />
      </View>
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="subheadline" weight={600}>
          {note.title}
        </Text>
        {note.detail && (
          <Text variant="footnote" tone="secondary" figures>
            {note.detail}
          </Text>
        )}
      </View>
      {note.dismiss && (
        <LineButton compact onPress={note.dismiss} accessibilityHint="Hides this note">
          <ButtonLabel title="Got it" />
        </LineButton>
      )}
    </View>
  );
}
