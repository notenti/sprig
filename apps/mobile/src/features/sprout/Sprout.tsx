// Sprout, Sprig's character: the app icon's sprig come to life. It speaks for the app where the app talks to you
// (Welcome before there's a baby, a day in History with nothing logged), and never shares a screen with a baby's face,
// which is the baby's own.
//
// A mood is a state it holds, not a clip that plays once:
// - `idle`: it breathes, blinks now and then, glances about, and its leaves sway in the air. Every so often it fidgets:
//   a little bounce, a shake of its leaves, a tilt of its head, a beam at you.
// - `happy`: a hop with a squash on landing and a smaller one after, arms up and wiggling, eyes smiling. Its leaves
//   trail the hop: dragged down on the way up, flung up on the way down, then wobbling to rest.
// - `waiting`: something to do here. It waves you in, leaning into the wave, looks about, taps a foot and fidgets.
// - `sleepy`: eyes shut, leaves and arms drooping, breathing slow. It nods off to one side and jerks back up, and z's
//   drift up from its head.
// It sprouts when it first appears: up out of the ground, a little too far and back, its leaves unfurling. Press it and it
// crouches and looks at your finger; let go and it's happy for a moment, then goes back to its mood.
//
// Each part is its own layer (sproutArt.ts) moving on the UI thread. At Midnight Sprout is asleep and still, as
// nothing moves on its own then; under Reduce Motion it keeps its moods' faces and poses but nothing travels or loops.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, type GestureResponderEvent } from 'react-native';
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
/** How many z's drift up at once, each a third of the way behind the one before. */
const ZS = 3;
/** Where the z's sit when nothing moves (Midnight, Reduce Motion): along their way up, as if paused. */
const STILL_Z = [0.25, 0.6];

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const wave = { duration: MS.wave, easing: Easing.inOut(Easing.sin) };

/** A hop `h` units high: up slowing, down speeding, a thrown ball's arc. */
const up = (h: number) =>
  withSequence(
    withTiming(h, { duration: MS.hop, easing: Easing.out(Easing.quad) }),
    withTiming(0, { duration: MS.hop, easing: Easing.in(Easing.quad) }),
  );

type Fidget = 'bounce' | 'flutter' | 'tilt' | 'beam';
/** What it does now and then between its mood's own moves. Waiting already leans into its wave, so it doesn't tilt. */
const FIDGETS: Record<'idle' | 'waiting', readonly Fidget[]> = {
  idle: ['bounce', 'flutter', 'tilt', 'beam'],
  waiting: ['bounce', 'flutter', 'beam'],
};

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

  const grow = useSharedValue(still ? 1 : 0); // 0 in the ground, 1 grown
  const breath = useSharedValue(0); // 0 … 1, out and in
  const sway = useSharedValue(0); // -1 … 1
  const lid = useSharedValue(1); // 1 open, 0 shut
  const gx = useSharedValue(0); // -1 … 1, where the eyes look
  const gy = useSharedValue(0);
  const hop = useSharedValue(0); // units up
  const squash = useSharedValue(0); // 1 flattened, -1 stretched
  const lean = useSharedValue(0); // degrees, the whole body tipping from its feet
  const flutter = useSharedValue(0); // degrees, the leaves shaken (or trailing a hop) on top of their pose
  const leaves = useSharedValue(POSE[shown].leaves);
  const armL = useSharedValue(POSE[shown].armL);
  const armR = useSharedValue(POSE[shown].armR);
  const foot = useSharedValue(0);
  const joy = useSharedValue(POSE[shown].joy);
  const sleep = useSharedValue(POSE[shown].sleep);
  const flat = useSharedValue(POSE[shown].flat);
  const snore = useSharedValue(0); // 0 … 1, the z's drifting up, round and round

  // Sprouting when it's first drawn: up out of the ground on `release`, so it goes a little too far and back. Once
  // grown it stays grown (springing from 1 to 1 does nothing).
  useEffect(() => {
    grow.set(still ? 1 : withDelay(MS.wave, withSpring(1, SPRINGS.release)));
  }, [still, grow]);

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

  // The z's while it sleeps, drifting up for good (or paused on their way, when nothing moves).
  useEffect(() => {
    cancelAnimation(snore);
    snore.set(0);
    if (shown === 'sleepy' && !still)
      snore.set(withRepeat(withTiming(1, { duration: MS.snore, easing: Easing.linear }), -1));
  }, [shown, still, snore]);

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
    for (const v of [foot, lean, flutter, hop, squash]) cancelAnimation(v);
    foot.set(0);
    gx.set(0);
    gy.set(0);
    lid.set(1);
    if (still) {
      for (const v of [lean, flutter, hop, squash]) v.set(0);
      armR.set(p.armR);
      return;
    }
    for (const v of [lean, flutter, squash]) v.set(withSpring(0, SPRINGS.leaf));
    hop.set(withTiming(0, { duration: MS.hop }));
    if (shown === 'happy') {
      // Crouch, up, land squashed and spring back tall; then a smaller hop.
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
      // The leaves trail it: dragged down as it rises, flung up as it falls, and wobbling to rest after the second.
      flutter.set(
        withDelay(
          MS.wave / 2,
          withSequence(
            withTiming(-22, { duration: MS.hop, easing: Easing.out(Easing.quad) }),
            withTiming(12, { duration: MS.hop, easing: Easing.in(Easing.quad) }),
            withTiming(-12, { duration: MS.hop + MS.wave / 2 }),
            withTiming(8, { duration: MS.hop }),
            withSpring(0, SPRINGS.leaf),
          ),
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
      // A wave of three, a rest, again, leaning into each wave; and a foot tapping between waves. The arm's round and
      // the lean's take the same time, so they stay together.
      const swing = () => withSequence(withTiming(p.armR + 25, wave), withTiming(p.armR - 15, wave));
      const rest = 1800;
      const settle = MS.wave * 2;
      armR.set(
        withSequence(
          withTiming(p.armR, { duration: settle }),
          withRepeat(
            withSequence(
              swing(),
              swing(),
              swing(),
              withTiming(p.armR, { duration: settle }),
              withDelay(rest, withTiming(p.armR, { duration: 0 })),
            ),
            -1,
          ),
        ),
      );
      const into = { duration: MS.wave * 2, easing: Easing.inOut(Easing.sin) };
      lean.set(
        withDelay(
          settle,
          withRepeat(
            withSequence(
              withTiming(4, into),
              withDelay(MS.wave * 4, withTiming(0, into)),
              withDelay(rest, withTiming(0, { duration: 0 })),
            ),
            -1,
          ),
        ),
      );
      const tap = () => withSequence(withTiming(-14, wave), withTiming(0, wave));
      foot.set(withDelay(1400, withRepeat(withSequence(tap(), tap(), withDelay(2200, withTiming(0))), -1)));
    } else if (shown === 'sleepy') {
      armR.set(withSpring(p.armR, SPRINGS.leaf));
      // Nodding off: the head sinks to one side, rests there, jerks back up with a wobble, and sleeps on a while.
      lean.set(
        withDelay(
          1200,
          withRepeat(
            withSequence(
              withTiming(-7, { duration: MS.nod, easing: Easing.in(Easing.sin) }),
              withDelay(MS.nod / 3, withSpring(0, SPRINGS.squash)),
              withDelay(MS.nod * 1.5, withTiming(0, { duration: 0 })),
            ),
            -1,
          ),
        ),
      );
    } else {
      armR.set(withSpring(p.armR, SPRINGS.leaf));
    }
  }, [shown, still, leaves, armL, armR, joy, sleep, flat, foot, gx, gy, lid, hop, squash, lean, flutter]);

  // Blinks, glances and fidgets, on their own loose clocks; waiting looks about more, and further.
  useEffect(() => {
    if (still || (shown !== 'idle' && shown !== 'waiting')) return;
    let awake = AppState.currentState === 'active';
    const far = shown === 'waiting';
    const fidgets = FIDGETS[shown];
    let blinkTimer: ReturnType<typeof setTimeout>;
    let lookTimer: ReturnType<typeof setTimeout>;
    let fidgetTimer: ReturnType<typeof setTimeout>;
    const once = () =>
      withSequence(withTiming(0, { duration: MS.sproutBlink }), withTiming(1, { duration: MS.sproutBlink * 2 }));
    const blink = () => {
      if (awake) lid.set(Math.random() < 0.25 ? withSequence(once(), withDelay(60, once())) : once());
      blinkTimer = setTimeout(blink, rand(2400, 5500));
    };
    const glance = { duration: MS.wave, easing: Easing.out(Easing.cubic) };
    const lookAt = (x: number, y: number, hold: number) => {
      gx.set(withSequence(withTiming(x, glance), withDelay(hold, withTiming(0, glance))));
      gy.set(withSequence(withTiming(y, glance), withDelay(hold, withTiming(0, glance))));
    };
    const look = () => {
      if (awake) {
        const [x, y] = far ? [rand(-1, 1), rand(-1, 0.4)] : [rand(-0.6, 0.6), rand(-0.4, 0.4)];
        lookAt(x, y, rand(600, 1400));
      }
      lookTimer = setTimeout(look, far ? rand(1800, 3500) : rand(4000, 8000));
    };
    const fidget = () => {
      const what = fidgets[Math.floor(Math.random() * fidgets.length)];
      if (!awake) {
        // Nothing while the app is away.
      } else if (what === 'bounce') {
        // Two little hops on the spot, landing soft.
        hop.set(withSequence(up(5), up(3)));
        squash.set(
          withSequence(
            withTiming(-0.15, { duration: MS.hop }),
            withTiming(0.35, { duration: MS.hop }),
            withTiming(-0.1, { duration: MS.hop }),
            withTiming(0.25, { duration: MS.hop }),
            withSpring(0, SPRINGS.squash),
          ),
        );
      } else if (what === 'flutter') {
        // A shake of the leaves, like shaking off a raindrop.
        flutter.set(
          withSequence(
            withTiming(14, wave),
            withTiming(-10, wave),
            withTiming(8, wave),
            withTiming(-5, wave),
            withSpring(0, SPRINGS.leaf),
          ),
        );
      } else if (what === 'tilt') {
        // A curious tilt of the head, looking the same way, and back.
        const side = Math.random() < 0.5 ? -1 : 1;
        const hold = rand(700, 1200);
        lean.set(withSequence(withSpring(8 * side, SPRINGS.leaf), withDelay(hold, withSpring(0, SPRINGS.leaf))));
        lookAt(side * 0.8, -0.3, hold);
      } else {
        // Beaming at you: smiles with its eyes for a moment.
        joy.set(
          withSequence(withTiming(1, { duration: MS.fade }), withDelay(900, withTiming(0, { duration: MS.fade }))),
        );
      }
      fidgetTimer = setTimeout(fidget, rand(5000, 9000));
    };
    blinkTimer = setTimeout(blink, rand(700, 2500));
    lookTimer = setTimeout(look, rand(1200, 3000));
    fidgetTimer = setTimeout(fidget, rand(2500, 4500));
    const sub = AppState.addEventListener('change', (s) => (awake = s === 'active'));
    return () => {
      clearTimeout(blinkTimer);
      clearTimeout(lookTimer);
      clearTimeout(fidgetTimer);
      sub.remove();
    };
  }, [still, shown, lid, gx, gy, hop, squash, flutter, lean, joy]);

  const k = size / ART.w;
  const h = ART.h * k;

  // Pressed: it crouches, ready to jump, and looks at your finger. Let go and it hops (it's happy).
  const pressIn = (e: GestureResponderEvent) => {
    if (still) return;
    squash.set(withTiming(0.5, { duration: MS.hop }));
    const [ex, ey] = PIVOT.eyes;
    const toward = (n: number) => Math.max(-1, Math.min(1, n / 30));
    gx.set(withTiming(toward(e.nativeEvent.locationX / k - ex), { duration: MS.wave }));
    gy.set(withTiming(toward(e.nativeEvent.locationY / k - ey), { duration: MS.wave }));
  };
  // Pressed, then the finger moved off (a scroll): it stands back up.
  const pressOut = () => {
    if (!still) squash.set(withSpring(0, SPRINGS.squash));
  };
  const cheer = () => {
    haptic.select();
    clearTimeout(cheerTimer.current);
    setCheering(false);
    // A new state each tap, so a tap while already cheering hops again.
    requestAnimationFrame(() => setCheering(true));
    cheerTimer.current = setTimeout(() => setCheering(false), CHEER_MS);
  };

  const origin = ([x, y]: readonly [number, number]) =>
    [`${(x / ART.w) * 100}%`, `${(y / ART.h) * 100}%`, 0] as [string, string, number];

  const bodyStyle = useAnimatedStyle(() => {
    const b = breath.get() * 2 - 1;
    const s = squash.get();
    const g = grow.get();
    return {
      transform: [
        { translateY: -hop.get() * k },
        { rotate: `${lean.get()}deg` },
        { scaleX: g * (1 - 0.008 * b) * (1 + 0.1 * s) },
        { scaleY: g * (1 + 0.018 * b) * (1 - 0.12 * s) },
      ],
    };
  });
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, grow.get()) * (1 - hop.get() / 24),
    transform: [{ scaleX: grow.get() * (1 - hop.get() / 40 + 0.08 * squash.get()) }],
  }));
  const stemStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sway.get() * 2}deg` }] }));
  // The leaves are folded down while it comes up out of the ground and unfurl as it grows (a little past, as it
  // overshoots); the arms are tucked in and open the same way, half as far.
  const leafLStyle = useAnimatedStyle(() => {
    const unfurl = (1 - grow.get()) * 70;
    return { transform: [{ rotate: `${leaves.get() + flutter.get() - unfurl + sway.get() * 3}deg` }] };
  });
  const leafRStyle = useAnimatedStyle(() => {
    const unfurl = (1 - grow.get()) * 70;
    return { transform: [{ rotate: `${-(leaves.get() + flutter.get() - unfurl) + sway.get() * 3}deg` }] };
  });
  // The berries trail the sway a little, and bounce with a hop.
  const berriesStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (squash.get() * 1.5 + breath.get() * 0.6) * k }, { rotate: `${-sway.get() * 4}deg` }],
  }));
  const armLStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${armL.get() - (1 - grow.get()) * 35}deg` }],
  }));
  const armRStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${-(armR.get() - (1 - grow.get()) * 35)}deg` }],
  }));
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
    <Pressable
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      onPressIn={pressIn}
      onPressOut={pressOut}
      onPress={cheer}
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
      {shown === 'sleepy' &&
        (still ? STILL_Z : Array.from({ length: ZS }, (_, i) => i / ZS)).map((at) => (
          <Z key={at} xml={layers.z} k={k} snore={snore} at={at} />
        ))}
    </Pressable>
  );
}

/** One z, `at` of the way up when `snore` is 0: growing as it rises, fading in and out. */
function Z({ xml, k, snore, at }: { xml: string; k: number; snore: SharedValue<number>; at: number }) {
  const [x0, y0] = PIVOT.zFrom;
  const [x1, y1] = PIVOT.zTo;
  const z = 10 * k;
  const style = useAnimatedStyle(() => {
    const t = (snore.get() + at) % 1;
    return {
      opacity: Math.sin(Math.PI * t) * 0.7,
      transform: [
        // Up and to the right, wavering a little side to side as it goes.
        { translateX: (x0 + (x1 - x0) * t + Math.sin(t * Math.PI * 3) * 2) * k - z / 2 },
        { translateY: (y0 + (y1 - y0) * t) * k - z / 2 },
        { scale: 0.6 + 0.7 * t },
        { rotate: `${-12 + 18 * t}deg` },
      ],
    };
  });
  return (
    <Reanimated.View style={[{ position: 'absolute', left: 0, top: 0, width: z, height: z }, style]}>
      <SvgXml xml={xml} width={z} height={z} />
    </Reanimated.View>
  );
}
