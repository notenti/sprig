// A baby's mark: their initial on their color (babies.ts). It sits beside the baby's name wherever twins are shown
// together, so a glance tells them apart; where names share a first letter (Mia, Max) it carries the letters that
// don't (`shortNames`). It names a baby; it is never a button's or tile's color, which stay their family's.
import { View } from 'react-native';
import { type Baby } from '../../data/babies';
import { babyHue } from '../../ui/palette';
import { solid, Text, useGlyphSize, usePalette, type GlyphFit } from '../../ui/theme';

/** The mark at the size a glyph would take in that place (`role` and `text`), or a fixed `size`. */
export function BabyMark({
  baby,
  letters,
  size,
  ...fit
}: GlyphFit & {
  baby: Pick<Baby, 'color' | 'name'>;
  letters?: string;
  size?: number;
}) {
  const c = usePalette();
  const glyph = useGlyphSize(fit);
  const d = size ?? Math.round(glyph * 1.5);
  const look = solid(c, babyHue(c, baby.color));
  const shown = (letters ?? baby.name.slice(0, 1) ?? '').toUpperCase() || '·';
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{
        width: d,
        height: d,
        borderRadius: d / 2,
        backgroundColor: look.fill,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        size={Math.round(d * (shown.length > 1 ? 0.4 : 0.5))}
        weight={700}
        color={look.ink}
        allowFontScaling={false}
      >
        {shown}
      </Text>
    </View>
  );
}
