// Sprout, Sprig's character: the app icon's sprig come to life. It speaks for the app where the app talks to you
// (Welcome and its questions, a day in History with nothing logged), and never shares a screen with a baby's face,
// which is the baby's own.
//
// A mood is a state it holds, not a clip that plays once:
// - `idle`: it breathes, blinks, glances about and its leaves sway. Every so often it does something of its own: a
//   yawn, a stretch, a shake of its leaves, a look up at its berries, a little dance. Left alone a while, it dozes off.
// - `happy`: a hop with a squash on landing and a smaller one after, arms up and wiggling, leaves perked, eyes smiling.
// - `waiting`: something to do here. It waves you in, looks about, taps a foot, and now and then bounces on the spot.
// - `sleepy`: eyes shut, leaves and arms drooping, breathing slow.
//
// It answers a finger: its eyes follow one on it and it leans toward it; a tap makes it hop, three quick taps make it
// flip in the air, and holding it makes it giggle and wiggle until let go. A screen can have it look at where the
// parent touched (`lookAt`) or cheer (`cheer`), so it seems to follow along.
//
// Each part is its own layer (sproutArt.ts) moving on the UI thread. At Midnight Sprout is asleep and still, as
// nothing moves on its own then; under Reduce Motion it keeps its moods' faces and poses but nothing travels or loops.
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type ComponentRef } from 'react';
import { AppState, View, type GestureResponderEvent } from 'react-native';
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

export type SproutHandle = {
  /** Look toward a point on the screen (a touch's pageX and pageY), as if watching what the parent does. */
  lookAt: (pageX: number, pageY: number) => void;
  /** Be happy for a moment: a hop, arms up. */
  cheer: () => void;
};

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
/** Left alone this long while idle, Sprout dozes off (until it's touched). */
const DOZE_MS = 45000;
/** Taps this close together count toward a flip. */
const QUICK_MS = 450;

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
const swing = { duration: MS.wave, easing: Easing.inOut(Easing.sin) };
const slowly = (n: number) => ({ duration: MS.wave * n, easing: Easing.inOut(Easing.sin) });

type Props = {
  mood?: SproutMood;
  /** Its width; it's a little taller than wide. */
  size: number;
  /** Arrive with a small hop, as when a new page opens with Sprout on it. */
  greet?: boolean;
};

export const Sprout = forwardRef<SproutHandle, Props>(function Sprout({ mood = 'idle', size, greet = false }, ref) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const midnight = useMidnight();
  const layers = useMemo(() => sproutLayers(c), [c]);
  const [cheering, setCheering] = useState(0); // a new number each cheer, 0 when not cheering
  const [dozing, setDozing] = useState(false);
  const [held, setHeld] = useState(false);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const later = (name: string, ms: number, fn: () => void) => {
    clearTimeout(timers.current[name]);
    timers.current[name] = setTimeout(fn, ms);
  };
  useEffect(() => {
    const pending = timers.current;
    return () => Object.values(pending).forEach(clearTimeout);
  }, []);
  const box = useRef<ComponentRef<typeof View>>(null);

  // At Midnight it sleeps; a tap still wakes it for a moment.
  const shown: SproutMood = cheering || held ? 'happy' : midnight || dozing ? 'sleepy' : mood;
  const still = reduce || midnight;

  const breath = useSharedValue(0); // 0 … 1, out and in
  const sway = useSharedValue(0); // -1 … 1
  const lid = useSharedValue(1); // 1 open, 0 shut
  const gx = useSharedValue(0); // -1 … 1, where the eyes look
  const gy = useSharedValue(0);
  const hop = useSharedValue(0); // units up
  const dx = useSharedValue(0); // units across (a dance step)
  const squash = useSharedValue(0); // 1 flattened, -1 stretched tall
  const lean = useSharedValue(0); // degrees, from the feet
  const spin = useSharedValue(0); // degrees, around the middle
  const leaves = useSharedValue(POSE[shown].leaves);
  const shiver = useSharedValue(0); // degrees, the leaves shaking
  const bob = useSharedValue(0); // the berries bouncing, in units
  const armL = useSharedValue(POSE[shown].armL);
  const armR = useSharedValue(POSE[shown].armR);
  const foot = useSharedValue(0);
  const joy = useSharedValue(POSE[shown].joy);
  const sleep = useSharedValue(POSE[shown].sleep);
  const flat = useSharedValue(POSE[shown].flat);
  const yawn = useSharedValue(0);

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

  /** Up and back down, like a thrown ball, `h` units high, after `wait` ms; it crouches first and lands squashed.
   * Returns when it lands. */
  const jump = (h: number, wait = 0) => {
    const air = MS.hop * Math.sqrt(h / 16);
    hop.set(
      withDelay(
        wait + MS.wave / 2,
        withSequence(
          withTiming(h, { duration: air, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: air, easing: Easing.in(Easing.quad) }),
        ),
      ),
    );
    squash.set(
      withDelay(
        wait,
        withSequence(
          withTiming(0.5, { duration: MS.wave / 2 }),
          withTiming(-0.4, { duration: air }),
          withTiming(0, { duration: air }),
          withTiming(1, { duration: MS.wave / 3 }),
          withSpring(0, SPRINGS.squash),
        ),
      ),
    );
    return wait + MS.wave / 2 + air * 2;
  };

  // Its own little doings, each a few seconds, ending back in its pose.
  const glance = (x: number, y: number, hold: number) => {
    const g = { duration: MS.wave, easing: Easing.out(Easing.cubic) };
    gx.set(withSequence(withTiming(x, g), withDelay(hold, withTiming(0, g))));
    gy.set(withSequence(withTiming(y, g), withDelay(hold, withTiming(0, g))));
  };
  const there = (v: SharedValue<number>, base: number, peak: number, hold: number, n = 3) =>
    v.set(withSequence(withTiming(peak, slowly(n)), withDelay(hold, withSpring(base, SPRINGS.leaf))));
  const doYawn = () => {
    const p = POSE[shown];
    yawn.set(withSequence(withTiming(1, slowly(3)), withDelay(900, withTiming(0, slowly(2)))));
    there(armL, p.armL, 55, 900);
    there(armR, p.armR, 55, 900);
    there(squash, 0, -0.35, 900);
  };
  const doStretch = () => {
    const p = POSE[shown];
    there(squash, 0, -0.5, 700, 4);
    there(armL, p.armL, 65, 700, 4);
    there(armR, p.armR, 65, 700, 4);
    there(leaves, p.leaves, 22, 700, 4);
    lid.set(withSequence(withTiming(0.1, slowly(2)), withDelay(900, withTiming(1, slowly(2)))));
  };
  const shake = (v: SharedValue<number>, a: number) =>
    v.set(
      withSequence(
        withRepeat(withSequence(withTiming(a, swing), withTiming(-a, swing)), 4, true),
        withSpring(0, SPRINGS.leaf),
      ),
    );
  const doShake = () => {
    shake(shiver, 9);
    shake(lean, 3);
  };
  const doBerries = () => {
    const p = POSE[shown];
    glance(0.4, -1, 1400);
    bob.set(
      withDelay(
        MS.wave * 2,
        withSequence(
          withTiming(-3, swing),
          withSpring(0, SPRINGS.squash),
          withTiming(-2, swing),
          withSpring(0, SPRINGS.squash),
        ),
      ),
    );
    joy.set(
      withDelay(
        MS.wave * 4,
        withSequence(withTiming(1, { duration: MS.fade }), withDelay(700, withTiming(p.joy, { duration: MS.fade }))),
      ),
    );
  };
  const doDance = () => {
    const p = POSE[shown];
    const step = (x: number) => withTiming(x, slowly(2));
    dx.set(withSequence(step(-5), step(5), step(-5), step(5), step(0)));
    lean.set(withSequence(step(-7), step(7), step(-7), step(7), withSpring(0, SPRINGS.leaf)));
    armL.set(withSequence(step(50), step(10), step(50), step(10), withSpring(p.armL, SPRINGS.leaf)));
    armR.set(withSequence(step(10), step(50), step(10), step(50), withSpring(p.armR, SPRINGS.leaf)));
    joy.set(
      withSequence(
        withTiming(1, { duration: MS.fade }),
        withDelay(MS.wave * 8, withTiming(p.joy, { duration: MS.fade })),
      ),
    );
  };
  const bounce = () => jump(6, jump(6) + MS.wave / 2);
  // A flip is its own jump: the cheer that follows it doesn't hop again.
  const flipping = useRef(false);
  const flip = () => {
    flipping.current = true;
    const lands = jump(28);
    spin.set(
      withDelay(
        MS.wave / 2,
        withSequence(
          withTiming(360, { duration: lands - MS.wave / 2, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 0 }),
        ),
      ),
    );
  };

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
    fade(yawn, 0);
    cancelAnimation(foot);
    foot.set(0);
    if (still) {
      armR.set(p.armR);
      return;
    }
    if (shown === 'happy') {
      // Hop, then a smaller one, arms up and wiggling. Held, it giggles: a quick wiggle for as long as it's held.
      if (held) {
        lean.set(withRepeat(withSequence(withTiming(6, swing), withTiming(-6, swing)), -1, true));
        squash.set(withRepeat(withSequence(withTiming(0.25, swing), withTiming(-0.1, swing)), -1, true));
      } else if (flipping.current) {
        flipping.current = false;
      } else {
        jump(8, jump(16) + MS.wave);
      }
      const wiggle = (v: SharedValue<number>, base: number, a: number, b: number) =>
        v.set(
          withSequence(
            withSpring(base, SPRINGS.leaf),
            withRepeat(withSequence(withTiming(base + a, swing), withTiming(base + b, swing)), held ? -1 : 3, true),
            withSpring(base, SPRINGS.leaf),
          ),
        );
      wiggle(armL, p.armL, 20, -10);
      wiggle(armR, p.armR, -10, 20);
      return () => {
        if (!held) return;
        lean.set(withSpring(0, SPRINGS.leaf));
        squash.set(withSpring(0, SPRINGS.squash));
      };
    }
    if (shown === 'waiting') {
      // A wave of three, a rest, again; a foot tapping between waves.
      const one = () => withSequence(withTiming(p.armR + 25, swing), withTiming(p.armR - 15, swing));
      armR.set(
        withSequence(
          withSpring(p.armR, SPRINGS.leaf),
          withRepeat(
            withSequence(one(), one(), one(), withSpring(p.armR, SPRINGS.leaf), withDelay(1800, withTiming(p.armR))),
            -1,
          ),
        ),
      );
      const tap = () => withSequence(withTiming(-14, swing), withTiming(0, swing));
      foot.set(withDelay(1400, withRepeat(withSequence(tap(), tap(), withDelay(2200, withTiming(0))), -1)));
      return;
    }
    armR.set(withSpring(p.armR, SPRINGS.leaf));
    // The doings above read only shared values and `shown`, so this follows `shown`, `still` and `held` alone.
  }, [shown, still, held]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arriving on a page: a small hop hello.
  useEffect(() => {
    if (greet && !still && shown !== 'sleepy') jump(10);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Blinks and glances on their own loose clocks; waiting looks about more, and further, and bounces now and then.
  // Idle, it now and then does something of its own, and dozes off when left alone long enough.
  useEffect(() => {
    if (still || shown === 'sleepy' || shown === 'happy') return;
    const pending = timers.current;
    let awake = AppState.currentState === 'active';
    const far = shown === 'waiting';
    let blinkTimer: ReturnType<typeof setTimeout>;
    let lookTimer: ReturnType<typeof setTimeout>;
    let actTimer: ReturnType<typeof setTimeout>;
    const once = () =>
      withSequence(withTiming(0, { duration: MS.sproutBlink }), withTiming(1, { duration: MS.sproutBlink * 2 }));
    const blink = () => {
      if (awake) lid.set(Math.random() < 0.25 ? withSequence(once(), withDelay(60, once())) : once());
      blinkTimer = setTimeout(blink, rand(2400, 5500));
    };
    const look = () => {
      if (awake) {
        const [x, y] = far ? [rand(-1, 1), rand(-1, 0.4)] : [rand(-0.6, 0.6), rand(-0.4, 0.4)];
        glance(x, y, rand(600, 1400));
      }
      lookTimer = setTimeout(look, far ? rand(1800, 3500) : rand(4000, 8000));
    };
    const act = () => {
      if (awake) (far ? bounce : pick([doYawn, doStretch, doShake, doBerries, doDance]))();
      actTimer = setTimeout(act, far ? rand(6000, 10000) : rand(7000, 13000));
    };
    blinkTimer = setTimeout(blink, rand(700, 2500));
    lookTimer = setTimeout(look, rand(1200, 3000));
    actTimer = setTimeout(act, rand(3000, 6000));
    if (shown === 'idle') later('doze', DOZE_MS, () => setDozing(true));
    const sub = AppState.addEventListener('change', (s) => (awake = s === 'active'));
    return () => {
      clearTimeout(blinkTimer);
      clearTimeout(lookTimer);
      clearTimeout(actTimer);
      clearTimeout(pending.doze);
      sub.remove();
    };
  }, [still, shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const cheer = () => {
    setDozing(false);
    if (shown === 'happy' && !still) jump(12); // already happy: another hop
    setCheering(Date.now());
    later('cheer', CHEER_MS, () => setCheering(0));
  };

  // Touches on Sprout itself: eyes and a lean follow the finger; a tap cheers, three quick taps flip, a hold giggles.
  const taps = useRef<number[]>([]);
  const follow = (e: GestureResponderEvent) => {
    const { locationX: x, locationY: y } = e.nativeEvent;
    const k = (v: number) => Math.max(-1, Math.min(1, v));
    const tx = k((x - size / 2) / (size * 0.5));
    const ty = k((y - (size * PIVOT.eyes[1]) / ART.w) / (size * 0.5));
    cancelAnimation(lid);
    lid.set(1);
    gx.set(still ? tx : withSpring(tx, SPRINGS.leaf));
    gy.set(still ? ty : withSpring(ty, SPRINGS.leaf));
    if (!still) lean.set(withSpring(tx * 6, SPRINGS.leaf));
  };
  const touches = {
    onTouchStart: (e: GestureResponderEvent) => {
      follow(e);
      later('hold', MS.hold, () => {
        haptic.build();
        setDozing(false);
        setHeld(true);
      });
    },
    onTouchMove: follow,
    onTouchEnd: () => {
      clearTimeout(timers.current.hold);
      const rest = (v: SharedValue<number>) => v.set(still ? 0 : withSpring(0, SPRINGS.leaf));
      rest(lean);
      rest(gx);
      rest(gy);
      if (held) {
        setHeld(false);
        return;
      }
      const now = Date.now();
      taps.current = [...taps.current.filter((t) => now - t < QUICK_MS * 2), now];
      haptic.select();
      if (taps.current.length >= 3 && !still) {
        taps.current = [];
        flip();
      }
      cheer();
    },
    onTouchCancel: () => {
      clearTimeout(timers.current.hold);
      setHeld(false);
    },
  };

  useImperativeHandle(ref, () => ({
    lookAt: (pageX, pageY) =>
      box.current?.measureInWindow((x, y, w) => {
        if (still) return;
        const k = (v: number) => Math.max(-1, Math.min(1, v));
        const tx = k((pageX - (x + w / 2)) / (w * 1.5));
        const ty = k((pageY - (y + (w * PIVOT.eyes[1]) / ART.w)) / (w * 1.5));
        glance(tx, ty, 1200);
      }),
    cheer,
  }));

  const k = size / ART.w;
  const h = ART.h * k;
  const origin = ([x, y]: readonly [number, number]) =>
    [`${(x / ART.w) * 100}%`, `${(y / ART.h) * 100}%`, 0] as [string, string, number];

  const bodyStyle = useAnimatedStyle(() => {
    const b = breath.get() * 2 - 1;
    const s = squash.get();
    return {
      transform: [
        { translateX: dx.get() * k },
        { translateY: -hop.get() * k },
        { rotate: `${lean.get()}deg` },
        { scaleX: (1 - 0.008 * b) * (1 + 0.1 * s) },
        { scaleY: (1 + 0.018 * b) * (1 - 0.12 * s) },
      ],
    };
  });
  const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.get()}deg` }] }));
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - hop.get() / 30),
    transform: [{ translateX: dx.get() * k }, { scaleX: Math.max(0.3, 1 - hop.get() / 40 + 0.08 * squash.get()) }],
  }));
  const stemStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sway.get() * 2 - lean.get() * 0.4}deg` }] }));
  const leafLStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${leaves.get() + sway.get() * 3 + shiver.get()}deg` }],
  }));
  const leafRStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${-leaves.get() + sway.get() * 3 - shiver.get()}deg` }],
  }));
  // The berries trail the sway a little, and bounce with a hop.
  const berriesStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: (squash.get() * 1.5 + breath.get() * 0.6 + bob.get()) * k },
      { rotate: `${-sway.get() * 4 - lean.get() * 0.6 + shiver.get() * 0.5}deg` },
    ],
  }));
  const armLStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${armL.get()}deg` }] }));
  const armRStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-armR.get()}deg` }] }));
  const footStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${foot.get()}deg` }] }));
  const eyesStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.max(joy.get(), sleep.get(), yawn.get()),
    transform: [
      { translateX: gx.get() * 3 * k },
      { translateY: gy.get() * 2.4 * k },
      { scaleY: Math.max(0.08, lid.get()) },
    ],
  }));
  const joyStyle = useAnimatedStyle(() => ({ opacity: joy.get() * (1 - yawn.get()) }));
  const shutStyle = useAnimatedStyle(() => ({ opacity: Math.max(sleep.get(), yawn.get()) * (1 - joy.get()) }));
  const sleepMouthStyle = useAnimatedStyle(() => ({ opacity: sleep.get() * (1 - yawn.get()) * (1 - joy.get()) }));
  const yawnStyle = useAnimatedStyle(() => ({ opacity: yawn.get() }));
  const flatStyle = useAnimatedStyle(() => ({ opacity: flat.get() * (1 - joy.get()) * (1 - yawn.get()) }));
  const smileStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.max(joy.get(), sleep.get(), flat.get(), yawn.get()),
  }));

  const whole = { position: 'absolute' as const, width: size, height: h };
  const layer = (name: keyof SproutLayers, style?: object, pivot?: readonly [number, number]) => (
    <Reanimated.View
      key={name}
      pointerEvents="none"
      style={[whole, pivot && { transformOrigin: origin(pivot) }, style]}
    >
      <SvgXml xml={layers[name]} width={size} height={h} />
    </Reanimated.View>
  );

  return (
    <View
      ref={box}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: h }}
      {...touches}
    >
      {layer('shadow', shadowStyle, PIVOT.ground)}
      <Reanimated.View pointerEvents="none" style={[whole, { transformOrigin: origin(PIVOT.ground) }, bodyStyle]}>
        <Reanimated.View style={[whole, { transformOrigin: origin(PIVOT.middle) }, spinStyle]}>
          {layer('footL')}
          {layer('footR', footStyle, PIVOT.footR)}
          <Reanimated.View style={[whole, { transformOrigin: origin(PIVOT.stem) }, stemStyle]}>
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
          {layer('eyesShut', shutStyle)}
          {layer('mouthSmile', smileStyle)}
          {layer('mouthOpen', joyStyle)}
          {layer('mouthSleep', sleepMouthStyle)}
          {layer('mouthYawn', yawnStyle)}
          {layer('mouthFlat', flatStyle)}
        </Reanimated.View>
      </Reanimated.View>
    </View>
  );
});
