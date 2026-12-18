// Sprout, Sprig's character: the app icon's sprig come to life. It speaks for the app where the app talks to you
// (Welcome before there's a baby, a day in History with nothing logged), and never shares a screen with a baby's face,
// which is the baby's own.
//
// A mood is a state it holds, not a clip that plays once:
// - `idle`: it breathes, blinks now and then, glances about, and its leaves sway in the air.
// - `happy`: a hop with a squash on landing and a smaller one after, arms up and wiggling, leaves perked, eyes smiling.
// - `waiting`: something to do here. It waves you in, looks about and taps a foot.
// - `sleepy`: eyes shut, leaves and arms drooping, breathing slow.
// Tap it and it's happy for a moment, then goes back to its mood.
//
// Each part is its own layer (sproutArt.ts) moving on the UI thread. At Midnight Sprout is asleep and still, as
// nothing moves on its own then; under Reduce Motion it keeps its moods' faces and poses but nothing travels or loops.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import Reanimated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { haptic } from '../../ui/haptics';
import { MS, SPRINGS } from '../../ui/physics';
import { useMidnight, usePalette, useReduceMotion } from '../../ui/theme';
import { ART, PIVOT, sproutLayers, type SproutLayers } from './sproutArt';

export type SproutMood = 'idle' | 'happy' | 'waiting' | 'sleepy';

/** Each mood's pose: leaves (degrees up, negative droops), each arm raised (degrees), and its face. */
const POSE: Record<
  SproutMood,
  { leaves: number; armL: number; armR: number; joy: number; sleep: number; flat: number }
> = {
  idle: { leaves: 0, armL: 0, armR: 0, joy: 0, sleep: 0, flat: 0 },
  happy: { leaves: 18, armL: 45, armR: 45, joy: 1, sleep: 0, flat: 0 },
  waiting: { leaves: -6, armL: -15, armR: 60, joy: 0, sleep: 0, flat: 1 },
  sleepy: { leaves: -28, armL: -20, armR: -20, joy: 0, sleep: 1, flat: 0 },
};

/** How long a tap keeps Sprout happy before it goes back to its mood. */
const CHEER_MS = 1500;

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const wave = { duration: MS.wave, easing: Easing.inOut(Easing.sin) };

type Props = {
  mood?: SproutMood;
  /** Its width; it's a little taller than wide. */
  size: number;
};

export function Sprout({ mood = 'idle', size }: Props) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const midnight = useMidnight();
  const layers = useMemo(() => sproutLayers(c), [c]);
  const [cheering, setCheering] = useState(false);
  const cheerTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(cheerTimer.current), []);

  // At Midnight it sleeps; a tap still wakes it for a moment.
  const shown: SproutMood = cheering ? 'happy' : midnight ? 'sleepy' : mood;
  const still = reduce || midnight;

  const breath = useSharedValue(0); // 0 … 1, out and in
  const sway = useSharedValue(0); // -1 … 1
  const lid = useSharedValue(1); // 1 open, 0 shut
  const gx = useSharedValue(0); // -1 … 1, where the eyes look
  const gy = useSharedValue(0);
  const hop = useSharedValue(0); // units up
  const squash = useSharedValue(0); // 1 flattened, -1 stretched
  const leaves = useSharedValue(POSE[shown].leaves);
  const armL = useSharedValue(POSE[shown].armL);
  const armR = useSharedValue(POSE[shown].armR);
  const foot = useSharedValue(0);
  const joy = useSharedValue(POSE[shown].joy);
  const sleep = useSharedValue(POSE[shown].sleep);
  const flat = useSharedValue(POSE[shown].flat);

  // Breathing and swaying, always going (but never at Midnight or under Reduce Motion), slower asleep.
  useEffect(() => {
    if (still) {
      cancelAnimation(breath);
      cancelAnimation(sway);
      breath.set(0);
      sway.set(0);
      return;
    }
    const slow = shown === 'sleepy' ? 1.6 : 1;
    breath.set(0);
    breath.set(withRepeat(withTiming(1, { duration: MS.breath * slow, easing: Easing.inOut(Easing.sin) }), -1, true));
    sway.set(-1);
    sway.set(withRepeat(withTiming(1, { duration: MS.sway * slow, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [still, shown, breath, sway]);

  // The mood's pose and face. Leaves and arms spring there; the face crossfades.
  useEffect(() => {
    const p = POSE[shown];
    const to = (v: SharedValue<number>, n: number) => v.set(still ? n : withSpring(n, SPRINGS.leaf));
    const fade = (v: SharedValue<number>, n: number) => v.set(still ? n : withTiming(n, { duration: MS.fade }));
    to(leaves, p.leaves);
    to(armL, p.armL);
    fade(joy, p.joy);
    fade(sleep, p.sleep);
    fade(flat, p.flat);
    cancelAnimation(foot);
    foot.set(0);
    gx.set(0);
    gy.set(0);
    lid.set(1);
    if (still) {
      armR.set(p.armR);
      return;
    }
    if (shown === 'happy') {
      // Crouch, up, land squashed and spring back tall; then a smaller hop.
      const up = (h: number) =>
        withSequence(
          withTiming(h, { duration: MS.hop, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: MS.hop, easing: Easing.in(Easing.quad) }),
        );
      hop.set(withSequence(withDelay(MS.wave / 2, up(16)), withDelay(MS.wave / 2, up(8))));
      const land = withSequence(withTiming(1, { duration: MS.wave / 3 }), withSpring(0, SPRINGS.squash));
      squash.set(
        withSequence(
          withTiming(0.5, { duration: MS.wave / 2 }),
          withTiming(-0.4, { duration: MS.hop }),
          withTiming(0, { duration: MS.hop }),
          land,
          withTiming(-0.25, { duration: MS.hop }),
          withTiming(0, { duration: MS.hop }),
          land,
        ),
      );
      // Arms up and wiggling, three times, then held up.
      armL.set(
        withSequence(
          withSpring(p.armL, SPRINGS.leaf),
          withRepeat(withSequence(withTiming(p.armL + 20, wave), withTiming(p.armL - 10, wave)), 3, true),
          withSpring(p.armL, SPRINGS.leaf),
        ),
      );
      armR.set(
        withSequence(
          withSpring(p.armR, SPRINGS.leaf),
          withRepeat(withSequence(withTiming(p.armR - 10, wave), withTiming(p.armR + 20, wave)), 3, true),
          withSpring(p.armR, SPRINGS.leaf),
        ),
      );
    } else if (shown === 'waiting') {
      // A wave of three, a rest, again; and a foot tapping between waves.
      const swing = () => withSequence(withTiming(p.armR + 25, wave), withTiming(p.armR - 15, wave));
      armR.set(
        withSequence(
          withSpring(p.armR, SPRINGS.leaf),
          withRepeat(
            withSequence(
              swing(),
              swing(),
              swing(),
              withSpring(p.armR, SPRINGS.leaf),
              withDelay(1800, withTiming(p.armR)),
            ),
            -1,
          ),
        ),
      );
      const tap = () => withSequence(withTiming(-14, wave), withTiming(0, wave));
      foot.set(withDelay(1400, withRepeat(withSequence(tap(), tap(), withDelay(2200, withTiming(0))), -1)));
    } else {
      armR.set(withSpring(p.armR, SPRINGS.leaf));
    }
  }, [shown, still, leaves, armL, armR, joy, sleep, flat, foot, gx, gy, lid, hop, squash]);

  // Blinks and glances, on their own loose clocks; waiting looks about more, and further.
  useEffect(() => {
    if (still || shown === 'sleepy' || shown === 'happy') return;
    let awake = AppState.currentState === 'active';
    const far = shown === 'waiting';
    let blinkTimer: ReturnType<typeof setTimeout>;
    let lookTimer: ReturnType<typeof setTimeout>;
    const once = () =>
      withSequence(withTiming(0, { duration: MS.sproutBlink }), withTiming(1, { duration: MS.sproutBlink * 2 }));
    const blink = () => {
      if (awake) lid.set(Math.random() < 0.25 ? withSequence(once(), withDelay(60, once())) : once());
      blinkTimer = setTimeout(blink, rand(2400, 5500));
    };
    const look = () => {
      if (awake) {
        const [x, y] = far ? [rand(-1, 1), rand(-1, 0.4)] : [rand(-0.6, 0.6), rand(-0.4, 0.4)];
        const hold = rand(600, 1400);
        const glance = { duration: MS.wave, easing: Easing.out(Easing.cubic) };
        gx.set(withSequence(withTiming(x, glance), withDelay(hold, withTiming(0, glance))));
        gy.set(withSequence(withTiming(y, glance), withDelay(hold, withTiming(0, glance))));
      }
      lookTimer = setTimeout(look, far ? rand(1800, 3500) : rand(4000, 8000));
    };
    blinkTimer = setTimeout(blink, rand(700, 2500));
    lookTimer = setTimeout(look, rand(1200, 3000));
    const sub = AppState.addEventListener('change', (s) => (awake = s === 'active'));
    return () => {
      clearTimeout(blinkTimer);
      clearTimeout(lookTimer);
      sub.remove();
    };
  }, [still, shown, lid, gx, gy]);

  const cheer = () => {
    haptic.select();
    clearTimeout(cheerTimer.current);
    setCheering(false);
    // A new state each tap, so a tap while already cheering hops again.
    requestAnimationFrame(() => setCheering(true));
    cheerTimer.current = setTimeout(() => setCheering(false), CHEER_MS);
  };

  const k = size / ART.w;
  const h = ART.h * k;
  const origin = ([x, y]: readonly [number, number]) =>
    [`${(x / ART.w) * 100}%`, `${(y / ART.h) * 100}%`, 0] as [string, string, number];

  const bodyStyle = useAnimatedStyle(() => {
    const b = breath.get() * 2 - 1;
    const s = squash.get();
    return {
      transform: [
        { translateY: -hop.get() * k },
        { scaleX: (1 - 0.008 * b) * (1 + 0.1 * s) },
        { scaleY: (1 + 0.018 * b) * (1 - 0.12 * s) },
      ],
    };
  });
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: 1 - hop.get() / 24,
    transform: [{ scaleX: 1 - hop.get() / 40 + 0.08 * squash.get() }],
  }));
  const stemStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sway.get() * 2}deg` }] }));
  const leafLStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${leaves.get() + sway.get() * 3}deg` }] }));
  const leafRStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-leaves.get() + sway.get() * 3}deg` }] }));
  // The berries trail the sway a little, and bounce with a hop.
  const berriesStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (squash.get() * 1.5 + breath.get() * 0.6) * k }, { rotate: `${-sway.get() * 4}deg` }],
  }));
  const armLStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${armL.get()}deg` }] }));
  const armRStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-armR.get()}deg` }] }));
  const footStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${foot.get()}deg` }] }));
  const eyesStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.max(joy.get(), sleep.get()),
    transform: [
      { translateX: gx.get() * 3 * k },
      { translateY: gy.get() * 2 * k },
      { scaleY: Math.max(0.08, lid.get()) },
    ],
  }));
  const joyStyle = useAnimatedStyle(() => ({ opacity: joy.get() }));
  const sleepStyle = useAnimatedStyle(() => ({ opacity: sleep.get() }));
  const flatStyle = useAnimatedStyle(() => ({ opacity: flat.get() * (1 - joy.get()) }));
  const smileStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.max(joy.get(), sleep.get(), flat.get()) }));

  const layer = (name: keyof SproutLayers, style?: object, pivot?: readonly [number, number]) => (
    <Reanimated.View
      key={name}
      style={[{ position: 'absolute', width: size, height: h }, pivot && { transformOrigin: origin(pivot) }, style]}
    >
      <SvgXml xml={layers[name]} width={size} height={h} />
    </Reanimated.View>
  );

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      onTouchEnd={cheer}
      style={{ width: size, height: h }}
    >
      {layer('shadow', shadowStyle, PIVOT.ground)}
      <Reanimated.View
        style={[{ position: 'absolute', width: size, height: h, transformOrigin: origin(PIVOT.ground) }, bodyStyle]}
      >
        {layer('footL')}
        {layer('footR', footStyle, PIVOT.footR)}
        <Reanimated.View
          style={[{ position: 'absolute', width: size, height: h, transformOrigin: origin(PIVOT.stem) }, stemStyle]}
        >
          {layer('stem')}
          {layer('leafL', leafLStyle, PIVOT.leafL)}
          {layer('leafR', leafRStyle, PIVOT.leafR)}
          {layer('berries', berriesStyle, PIVOT.berries)}
        </Reanimated.View>
        {layer('body')}
        {layer('armL', armLStyle, PIVOT.armL)}
        {layer('armR', armRStyle, PIVOT.armR)}
        {layer('eyesOpen', eyesStyle, PIVOT.eyes)}
        {layer('eyesHappy', joyStyle)}
        {layer('eyesShut', sleepStyle)}
        {layer('mouthSmile', smileStyle)}
        {layer('mouthOpen', joyStyle)}
        {layer('mouthSleep', sleepStyle)}
        {layer('mouthFlat', flatStyle)}
      </Reanimated.View>
    </View>
  );
}
