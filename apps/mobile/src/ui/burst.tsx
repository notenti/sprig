// A small burst of ink from something just done that's worth a moment: a ring of dots that flies out and fades, once.
// Only for the rare, happy things (a milestone ticked off), never for everyday logging, so it keeps meaning
// something. Nothing at Midnight (a dark room stays still) or under Reduce Motion.
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import Reanimated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { MS, SPRINGS } from './physics';
import { usePalette, useReduceMotion } from './theme';

const DOTS = 8;

/**
 * Sits behind (or around) something `size` across and bursts when `fire` changes to a new truthy value, never on
 * the first draw. Place it centred on the thing, with `pointerEvents` off: it takes no touches.
 */
export function Burst({
  fire,
  size,
  reach = 14,
  color,
}: {
  fire: string | number | null | undefined;
  size: number;
  reach?: number;
  color?: string;
}) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const out = useSharedValue(0);
  const shown = useSharedValue(0);
  const last = useRef(fire);
  useEffect(() => {
    const was = last.current;
    last.current = fire;
    if (!fire || fire === was || reduce || c.night) return;
    out.set(0);
    shown.set(1);
    out.set(withSpring(1, SPRINGS.arrive));
    shown.set(withDelay(MS.fade, withTiming(0, { duration: MS.unpress })));
  }, [fire, reduce, c.night, out, shown]);
  const box = size + 2 * reach + 8;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: box,
        height: box,
        left: (size - box) / 2,
        top: (size - box) / 2,
      }}
    >
      {Array.from({ length: DOTS }, (_, i) => (
        <Dot
          key={i}
          small={i % 2 === 1}
          angle={(i / DOTS) * 2 * Math.PI}
          from={size / 2}
          reach={reach}
          out={out}
          shown={shown}
          box={box}
          color={color ?? c.ink}
        />
      ))}
    </View>
  );
}

function Dot({
  small,
  angle,
  from,
  reach,
  out,
  shown,
  box,
  color,
}: {
  small: boolean;
  angle: number;
  from: number;
  reach: number;
  out: SharedValue<number>;
  shown: SharedValue<number>;
  box: number;
  color: string;
}) {
  // Every other dot is smaller and goes a little less far, so the ring reads as a spray rather than a clock face.
  const d = small ? 3 : 4;
  const style = useAnimatedStyle(() => {
    const r = from + 2 + (small ? 0.75 : 1) * reach * out.value;
    return {
      opacity: shown.value * (out.value > 0.02 ? 1 : 0),
      transform: [
        { translateX: Math.cos(angle) * r },
        { translateY: Math.sin(angle) * r },
        { scale: 1 - 0.5 * out.value },
      ],
    };
  });
  return (
    <Reanimated.View
      style={[
        {
          position: 'absolute',
          left: box / 2 - d / 2,
          top: box / 2 - d / 2,
          width: d,
          height: d,
          borderRadius: d / 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}
