// What every running timer shows, the same way: a glyph and what's running on one line, the clock under it. A
// nursing side's tile, a bottle being timed and a sleep or tummy-time timer all draw it, so the clock is the
// same size and weight wherever something is running.
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { clock } from '../../data/format';
import { type Glyph } from '../../ui/glyphs';
import { Icon, SIZES, Text, type TextSize, SPACE } from '../../ui/theme';
import { Rolling } from '../../ui/rolling';

export function TimerFace({
  glyph,
  title,
  seconds,
  ink,
  size = SIZES.largeTitle,
  aside,
}: {
  glyph: Glyph;
  title: string;
  seconds: number;
  ink: string;
  /** The clock's size: `title` (28) inside Today's slimmer tiles. */
  size?: TextSize;
  /** A short line beside the clock (a bottle's use-by), so the face stays two lines tall. */
  aside?: ReactNode;
}) {
  return (
    <View style={{ flex: 1, gap: SPACE.part }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
        <Icon name={glyph} role="lead" text="subheadline" color={ink} />
        <Text variant="subheadline" weight={600} color={ink} numberOfLines={1} style={{ flexShrink: 1 }}>
          {title}
        </Text>
      </View>
      {aside ? (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.near }}>
          <Rolling value={clock(seconds)} n={seconds} ticking size={size} weight={600} figures color={ink} />
          <View style={{ flexShrink: 1 }}>{aside}</View>
        </View>
      ) : (
        <Rolling value={clock(seconds)} n={seconds} ticking size={size} weight={600} figures color={ink} fit />
      )}
    </View>
  );
}
