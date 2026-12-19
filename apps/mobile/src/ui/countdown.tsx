// A small ring that unwinds as a wait runs out: in the Diaper row's Done while the details wait, and in a just-ended
// sleep's Undo. It says the button is going away on its own, and how soon.
import { useEffect } from 'react';
import Reanimated, {
  Easing,
  type SharedValue,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

/**
 * How long anything just done offers to take it back, everywhere in Sprig: Undo on a shortcut, a dose or a diaper,
 * Keep feeding after Done, Undo after a sleep was set going again, Woke up's Undo. One length, so a parent learns it
 * once; the ring on the button shows it running out (except on a half-width Shortcuts tile, which has no room for it). (Keep sleeping is its own, longer wait: a baby who stirs often
 * settles again.)
 */
export const UNDO_MS = 8000;

const RING_R = 8;
const RING_LENGTH = 2 * Math.PI * RING_R;
const AnimatedCircle = Reanimated.createAnimatedComponent(Circle);

/** How much of a wait is left, 1 to 0, unwinding evenly over `ms` from when `on` turns true (back to full when off). */
export function useCountdown(ms: number, on: boolean): SharedValue<number> {
  const left = useSharedValue(1);
  useEffect(() => {
    left.set(1);
    if (on) left.set(withTiming(0, { duration: ms, easing: Easing.linear }));
  }, [on, ms, left]);
  return left;
}

/** The ring: `ink` for what's left, over a full `track`. Hide it under Reduce Motion; the wait still runs. */
export function CountdownRing({ left, ink, track }: { left: SharedValue<number>; ink: string; track: string }) {
  const ring = useAnimatedProps(() => ({ strokeDashoffset: RING_LENGTH * (1 - left.get()) }));
  return (
    <Svg width={20} height={20} viewBox="0 0 20 20" accessible={false}>
      <Circle cx={10} cy={10} r={RING_R} fill="none" stroke={track} strokeWidth={2.25} />
      <AnimatedCircle
        cx={10}
        cy={10}
        r={RING_R}
        fill="none"
        stroke={ink}
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeDasharray={RING_LENGTH}
        transform="rotate(-90 10 10)"
        animatedProps={ring}
      />
    </Svg>
  );
}
