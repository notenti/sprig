// A baby's mark: their face (BabyFace), or for a baby from before faces their initial on their color (babies.ts). It
// sits beside the baby's name wherever twins are shown together, so a glance tells them apart; an initial where names
// share a first letter (Mia, Max) carries the letters that don't (`shortNames`). It names a baby; it is never a
// button's or tile's color, which stay their family's.
import { Text, View } from 'react-native';
import { type Baby } from '../../data/babies';
import { babyHue } from '../../ui/palette';
import { font, solid, useGlyphSize, usePalette, type GlyphFit } from '../../ui/theme';
import { BabyFace } from './BabyFace';

/** The mark at the size a glyph would take in that place (`role` and `text`), or a fixed `size`. */
export function BabyMark({
  baby,
  letters,
  size,
  ...fit
}: GlyphFit & {
  baby: Pick<Baby, 'color' | 'name' | 'face'>;
  letters?: string;
  size?: number;
}) {
  const c = usePalette();
  const glyph = useGlyphSize(fit);
  const d = size ?? Math.round(glyph * 1.5);
  if (baby.face) return <BabyFace face={baby.face} size={d} />;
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
      {/* A monogram drawn to its circle, like a glyph: its size follows the mark's, not a text style. */}
      <Text
        style={[font(Math.round(d * (shown.length > 1 ? 0.4 : 0.5)), 700), { color: look.ink }]}
        allowFontScaling={false}
      >
        {shown}
      </Text>
    </View>
  );
}
