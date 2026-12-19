// With twins together on Today, the + sheet, Shortcuts and the editors log for one of them: this row says which,
// and a tap picks another, for as long as the sheet and what it opens are up (`pickForNow`). Chips like any row of picks: the picked one solid ink, the rest wash.
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { pickForNow, useBabies } from '../../data/babies';
import { haptic } from '../../ui/haptics';
import { Press } from '../../ui/press';
import { solid, Text, usePalette, SPACE, PILL } from '../../ui/theme';
import { BabyMark } from './BabyMark';
import { babyTitle } from './BabySwitcher';

export function ForBaby({ style }: { style?: StyleProp<ViewStyle> }) {
  const c = usePalette();
  const { together, current } = useBabies();
  if (together.length < 2) return null;
  return (
    <View
      style={[{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near, flexWrap: 'wrap' }, style]}
      accessibilityRole="radiogroup"
      accessibilityLabel="Log for"
    >
      <Text variant="subheadline" tone="secondary">
        For
      </Text>
      {together.map((b, i) => {
        const on = b.id === current.id;
        const look = on ? solid(c, c.ink) : { fill: c.wash, ink: c.ink };
        return (
          <Press
            key={b.id ?? 'first'}
            fill={{ rest: look.fill, pressed: on ? look.fill : c.hairline }}
            onPress={() => {
              if (on) return;
              haptic.select();
              pickForNow(b.id);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.near,
              minHeight: 44,
              paddingLeft: SPACE.near,
              paddingRight: SPACE.inset,
              borderRadius: PILL,
            }}
          >
            <BabyMark baby={b} role="lead" text="subheadline" />
            <Text variant="subheadline" weight={600} color={look.ink}>
              {babyTitle(b, i)}
            </Text>
          </Press>
        );
      })}
    </View>
  );
}
