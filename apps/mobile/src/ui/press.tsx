// How a thing answers a finger (docs/motion.md › Touch). Everything runs on the UI thread, so the answer lands in the
// first frame the touch is seen, never after the JS thread gets round to it:
//
// - `give="scale"`: a button or tile you tap gives a little under the finger (`press`, critically damped) and springs
//   back up when let go (`release`, a hair past rest). Its fill darkens with it, and fades back as it rises.
// - `give="fade"`: a row or a link dims at once and fades back over `MS.unpress`, as a list row does on iOS.
// - `give="none"`: things that open when held (Pee, Start, a running card): a tap is only a tap, and the haptic and
//   the unfold are the feedback (ui skill §9).
//
// Reduce Motion keeps the fills and the dimming but drops the scale.
import { type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Reanimated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { MS, PRESS_SCALE, SPRINGS } from './physics';
import { useReduceMotion } from './theme';

const AnimatedPressable = Reanimated.createAnimatedComponent(Pressable);

export type Give = 'scale' | 'fade' | 'none';

export type PressProps = Omit<PressableProps, 'style' | 'children'> & {
  give?: Give;
  /** How far it gives: a big tile less than a small button. */
  scale?: number;
  /** The fill at rest and while pressed: the pressed fill shows at once and fades back with the release. */
  fill?: { rest: string; pressed: string };
  /** How dim a `fade` press goes. */
  dim?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/** A Pressable that answers on the UI thread: see the top of this file. */
export function Press({
  give = 'scale',
  scale = PRESS_SCALE.button,
  fill,
  dim = 0.55,
  style,
  onPressIn,
  onPressOut,
  disabled,
  children,
  ...pressable
}: PressProps) {
  const reduce = useReduceMotion();
  // 0 at rest, 1 pressed: the fill, the dimming and the scale all read it.
  const p = useSharedValue(0);
  // The scale has its own spring: it gives critically damped and comes back with a little life.
  const s = useSharedValue(1);
  const rest = fill?.rest;
  const pressed = fill?.pressed;
  const animated = useAnimatedStyle(() => {
    return {
      ...(rest !== undefined &&
        pressed !== undefined && {
          backgroundColor: interpolateColor(p.value, [0, 1], [rest, pressed]),
        }),
      ...(give === 'fade' && { opacity: 1 - (1 - dim) * p.value }),
      // Always there, at 1 when it doesn't give, so a tile that switches `give` never drops its transform.
      transform: [{ scale: s.value }],
    };
  });
  return (
    <AnimatedPressable
      {...pressable}
      disabled={disabled}
      onPressIn={(e) => {
        p.set(1);
        if (give === 'scale' && !reduce) s.set(withSpring(scale, SPRINGS.press));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        p.set(withTiming(0, { duration: MS.unpress }));
        if (give === 'scale') s.set(reduce ? 1 : withSpring(1, SPRINGS.release));
        onPressOut?.(e);
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}
