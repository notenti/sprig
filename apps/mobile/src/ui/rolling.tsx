// Figures that roll to their new value, a character at a time, like an odometer or iOS's numeric text transition
// (docs/motion.md › Figures). When a parent logs a pee, the Pee count rolls up one and "since diaper" rolls back to
// 0m: the change they caused, where they'll look for it. Only the characters that changed move; the rest stay put.
//
// - Up (the value grew): the old character rolls up and out as the new one rolls up from below. Down: the mirror.
// - Each character is clipped to its own line, so nothing shows outside the figure.
// - A figure that changes by itself (`ticking`: a running clock, "since feed") rolls, except at Midnight, where time
//   passing changes it in place: nothing moves in a dark room unless a parent made it. A reset still rolls.
// - Reduce Motion: it changes in place.
// - `fit`: shrinks to the space it has, as `adjustsFontSizeToFit` would (which a row of characters can't use).
import { type ComponentProps, useEffect, useState } from 'react';
import { View } from 'react-native';
import Reanimated, { type SharedValue, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SPRINGS } from './physics';
import { Text, usePalette, useReduceMotion } from './theme';

type TextProps = Omit<ComponentProps<typeof Text>, 'children' | 'numberOfLines' | 'adjustsFontSizeToFit'>;

export type RollingProps = TextProps & {
  value: string;
  /** What the figure counts, to roll up when it grows and down when it shrinks. Without it, it rolls up. */
  n?: number;
  /** Changes by itself as time passes (a running clock, "since feed"): in place at Midnight, unless it went down. */
  ticking?: boolean;
  /** Shrink to fit the width it's given. */
  fit?: boolean;
  /** What a screen reader says, if not the value. */
  label?: string;
};

export function Rolling({ value, n, ticking, fit, label, style, ...text }: RollingProps) {
  const c = usePalette();
  const reduce = useReduceMotion();
  // Which way the last change went: kept with the value it came from.
  const [last, setLast] = useState({ value, n, dir: 1 as 1 | -1 });
  if (value !== last.value) {
    const dir = n === undefined || last.n === undefined || n >= last.n ? 1 : -1;
    setLast({ value, n, dir });
  }
  // At Midnight, time passing changes the figure in place; a change someone made (back to 0m, a count) still rolls.
  const still = reduce || (!!ticking && c.night && last.dir === 1);
  const chars = [...value];
  const [box, setBox] = useState({ room: 0, need: 0 });
  const shrink = fit && box.room > 0 && box.need > box.room ? box.room / box.need : 1;
  const row = (
    <View
      style={{
        flexDirection: 'row',
        alignSelf: 'flex-start',
        flexShrink: 0,
        transform: [{ scale: Math.min(1, shrink) }],
        transformOrigin: 'left center',
      }}
      onLayout={fit ? (e) => setBox((b) => ({ ...b, need: e.nativeEvent.layout.width })) : undefined}
    >
      {chars.map((ch, i) => (
        // Keyed from the right, so "9m" to "10m" keeps the m and the 9's place, and the 1 rolls in.
        <Char key={chars.length - i} ch={ch} dir={last.dir} still={still} text={text} />
      ))}
    </View>
  );
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={label ?? value}
      style={[{ minWidth: 0 }, fit && { alignSelf: 'stretch', flexDirection: 'row' }, style]}
      onLayout={fit ? (e) => setBox((b) => ({ ...b, room: e.nativeEvent.layout.width })) : undefined}
    >
      {row}
    </View>
  );
}

/**
 * One character, rolling to the next when it changes. Each new face gets the next place on a strip, and the strip's
 * position springs along it: the faces are drawn where the strip puts them, so the new one is already below (out of
 * sight) on the frame it mounts, and nothing flashes in place before rolling.
 */
function Char({ ch, dir, still, text }: { ch: string; dir: 1 | -1; still: boolean; text: TextProps }) {
  const [faces, setFaces] = useState({ cur: ch, prev: null as string | null, k: 0, dir });
  if (ch !== faces.cur) setFaces({ cur: ch, prev: faces.cur, k: faces.k + 1, dir });
  const pos = useSharedValue(0);
  const line = useSharedValue(0);
  useEffect(() => {
    if (faces.k === 0) return;
    pos.set(still ? faces.k : withSpring(faces.k, SPRINGS.digit));
  }, [faces.k, still, pos]);
  return (
    <View style={{ overflow: 'hidden' }}>
      <Text {...text} style={{ opacity: 0 }} onLayout={(e) => line.set(e.nativeEvent.layout.height)}>
        {faces.cur}
      </Text>
      {faces.prev !== null && (
        <Face k={faces.k - 1} pos={pos} line={line} dir={faces.dir} text={text}>
          {faces.prev}
        </Face>
      )}
      <Face k={faces.k} pos={pos} line={line} dir={faces.dir} text={text} current>
        {faces.cur}
      </Face>
    </View>
  );
}

function Face({
  k,
  pos,
  line,
  dir,
  text,
  current,
  children,
}: {
  k: number;
  pos: SharedValue<number>;
  line: SharedValue<number>;
  dir: 1 | -1;
  text: TextProps;
  current?: boolean;
  children: string;
}) {
  const style = useAnimatedStyle(() => {
    // Until the line is measured, only the current face shows, where it rests.
    if (line.value === 0) return { opacity: current ? 1 : 0, transform: [{ translateY: 0 }] };
    const off = k - pos.value;
    return {
      opacity: Math.abs(off) >= 1 && !current ? 0 : 1,
      transform: [{ translateY: dir * off * line.value }],
    };
  });
  return (
    <Reanimated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' }, style]}>
      <Text {...text}>{children}</Text>
    </Reanimated.View>
  );
}
