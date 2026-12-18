// A baby's face (src/data/face.ts), drawn round at `size` in this palette (light, dark or Midnight).
//
// A `live` face is a little alive, the way a baby is: now and then it blinks (sometimes twice) and its eyes glance
// off somewhere and come back. Touch it and it looks at your finger, follows it while you drag, and smiles with its
// eyes when you let go. `asleep` closes its eyes (Today's face while a sleep is running). All of it runs on the UI
// thread. Nothing moves by itself at Midnight or under Reduce Motion: a touch still gets its smile, in place.
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { AppState, View, type GestureResponderEvent } from 'react-native';
import { SvgXml } from 'react-native-svg';
import Reanimated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { type Face } from '../../data/face';
import { MS, SPRINGS } from '../../ui/physics';
import { useMidnight, usePalette, useReduceMotion } from '../../ui/theme';
import { EYE_LINE, faceLayers } from './faceArt';

/** How far the eyes travel when they look somewhere, as a share of the face's size. */
const LOOK = { x: 0.022, y: 0.014 };
/** How closed the eyes are in a smile. */
const SMILE = 0.45;

export type BabyFaceHandle = {
  /** Look at a point on the face (its own coordinates), as a finger lands or moves on it. */
  lookAt: (x: number, y: number) => void;
  /** Look ahead again and smile with the eyes, as a finger lifts. */
  smile: () => void;
};

type Props = {
  face: Face;
  size: number;
  live?: boolean;
  asleep?: boolean;
  /** Watch fingers on the face itself: it looks where one is, follows it, and smiles when it lifts. It only watches,
   * so a `Press` around it still gets its tap. */
  follow?: boolean;
};

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

export const BabyFace = forwardRef<BabyFaceHandle, Props>(function BabyFace(
  { face, size, live = false, asleep = false, follow = false },
  ref,
) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const midnight = useMidnight();
  const layers = useMemo(() => faceLayers(face, c, { asleep }), [face, c, asleep]);

  const lid = useSharedValue(1); // 1 open, 0 shut
  const gx = useSharedValue(0); // -1 … 1 across
  const gy = useSharedValue(0);

  // Idle life: blinks and glances, each on its own loose clock so two faces never move together.
  const idle = live && !asleep && !reduce && !midnight;
  useEffect(() => {
    if (!idle) return;
    let blinkTimer: ReturnType<typeof setTimeout>;
    let lookTimer: ReturnType<typeof setTimeout>;
    let awake = AppState.currentState === 'active';
    const blinkOnce = () =>
      withSequence(withTiming(0, { duration: MS.blink }), withTiming(1, { duration: MS.blink * 2 }));
    const blink = () => {
      if (awake) lid.set(Math.random() < 0.2 ? withSequence(blinkOnce(), withDelay(60, blinkOnce())) : blinkOnce());
      blinkTimer = setTimeout(blink, rand(2600, 6500));
    };
    const look = () => {
      if (awake) {
        const [x, y] = [rand(-1, 1), rand(-0.6, 0.8)];
        const hold = rand(700, 1600);
        gx.set(withSequence(withSpring(x, SPRINGS.glance), withDelay(hold, withSpring(0, SPRINGS.glance))));
        gy.set(withSequence(withSpring(y, SPRINGS.glance), withDelay(hold, withSpring(0, SPRINGS.glance))));
      }
      lookTimer = setTimeout(look, rand(4500, 9500));
    };
    blinkTimer = setTimeout(blink, rand(800, 3000));
    lookTimer = setTimeout(look, rand(2500, 6000));
    const sub = AppState.addEventListener('change', (s) => (awake = s === 'active'));
    return () => {
      clearTimeout(blinkTimer);
      clearTimeout(lookTimer);
      sub.remove();
    };
  }, [idle, lid, gx, gy]);

  // A new look (a part picked, a new roll) blinks once, so the face seems to notice.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!live || asleep || reduce) return;
    lid.set(withSequence(withTiming(0, { duration: MS.blink }), withTiming(1, { duration: MS.blink * 2 })));
  }, [face, live, asleep, reduce, lid]);

  const handle = useMemo<BabyFaceHandle>(
    () => ({
      lookAt: (x, y) => {
        if (asleep) return;
        const k = (v: number) => Math.max(-1, Math.min(1, v));
        const tx = k((x - size / 2) / (size * 0.4));
        const ty = k((y - size * EYE_LINE) / (size * 0.4));
        cancelAnimation(lid);
        lid.set(1);
        gx.set(reduce ? tx : withSpring(tx, SPRINGS.glance));
        gy.set(reduce ? ty : withSpring(ty, SPRINGS.glance));
      },
      smile: () => {
        if (asleep) return;
        gx.set(reduce ? 0 : withSpring(0, SPRINGS.glance));
        gy.set(reduce ? 0 : withSpring(0, SPRINGS.glance));
        lid.set(
          reduce
            ? withSequence(withTiming(SMILE, { duration: 0 }), withDelay(MS.smile, withTiming(1, { duration: 0 })))
            : withSequence(withSpring(SMILE, SPRINGS.release), withDelay(MS.smile, withSpring(1, SPRINGS.glance))),
        );
      },
    }),
    [asleep, size, reduce, lid, gx, gy],
  );
  useImperativeHandle(ref, () => handle, [handle]);
  const at = (e: GestureResponderEvent) => handle.lookAt(e.nativeEvent.locationX, e.nativeEvent.locationY);
  const touches = follow
    ? { onTouchStart: at, onTouchMove: at, onTouchEnd: handle.smile, onTouchCancel: handle.smile }
    : {};

  const eyes = useAnimatedStyle(() => ({
    transform: [
      { translateX: gx.get() * LOOK.x * size },
      { translateY: gy.get() * LOOK.y * size },
      { scaleY: Math.max(0.06, lid.get()) },
    ],
  }));

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}
      {...touches}
    >
      <SvgXml xml={layers.back} width={size} height={size} />
      <Reanimated.View
        style={[
          { position: 'absolute', width: size, height: size, transformOrigin: ['50%', `${EYE_LINE * 100}%`, 0] },
          eyes,
        ]}
      >
        <SvgXml xml={layers.eyes} width={size} height={size} />
      </Reanimated.View>
      <SvgXml xml={layers.front} width={size} height={size} style={{ position: 'absolute' }} />
    </View>
  );
});
