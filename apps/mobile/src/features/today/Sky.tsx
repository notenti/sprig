// The little sky in front of Today's title: the time of day at a glance. When the greeting plays it acts out its part
// of the day: in the morning the horizon draws itself, the sun comes up over it and its rays pop out one by one; in
// the afternoon the sun opens and turns its rays out; in the evening it sinks into the horizon and draws its rays in;
// at night the moon and its star only fade in (Midnight: nothing travels). Otherwise, and under Reduce Motion, it
// rests at its last frame. Ink, like the title: the sun isn't amber, which is the right side.
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Reanimated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  useDerivedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import type { DayPart } from '../../data/greeting';
import { GLYPH_PATHS, strokeFor } from '../../ui/glyphs';
import { dark } from '../../ui/palette';
import { MS, SPRINGS } from '../../ui/physics';
import { usePalette } from '../../ui/theme';

type Spring = (typeof SPRINGS)[keyof typeof SPRINGS];

/** 0 → 1 once, `delay` ms after mounting, on a spring (or a fade); at 1 from the start when not playing. */
function useOnce(play: boolean, delay: number, how: Spring | 'fade'): SharedValue<number> {
  const v = useSharedValue(play ? 0 : 1);
  useEffect(() => {
    if (!play) return;
    v.set(withDelay(delay, how === 'fade' ? withTiming(1, { duration: MS.quiet }) : withSpring(1, how)));
  }, [play, delay, how, v]);
  return v;
}

const [SUN, LINES, RAYS] = GLYPH_PATHS.sunrise.map((p) => p.d);
const RAY = RAYS.split('M')
  .filter(Boolean)
  .map((d) => `M${d}`);
// Where each sunrise ray starts (its end nearest the sun), in the 24 grid: it grows out from there.
const RAY_FOOT = [
  [12, 7.5],
  [6.7, 9.7],
  [17.3, 9.7],
];
const HORIZON = 15;

export function Sky({ part, size, play, quiet }: { part: DayPart; size: number; play: boolean; quiet: boolean }) {
  const c = usePalette();
  const width = strokeFor(size, c.paper === dark.paper);
  const line = (d: string, key?: number) => (
    <Path key={key} d={d} fill="none" stroke={c.ink} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
  );
  const layer = (children: ReactNode) => (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={{ position: 'absolute' }}>
      {children}
    </Svg>
  );
  const props = { size, play: play && !quiet, layer, line };
  const body =
    part === 'morning' ? (
      <Sunrise {...props} />
    ) : part === 'evening' ? (
      <Sunset {...props} />
    ) : part === 'afternoon' ? (
      <Sun {...props} />
    ) : (
      <Moon {...props} />
    );
  // Midnight's quiet: the whole picture fades in where it is.
  const shown = useOnce(play && quiet, 0, 'fade');
  const fade = useAnimatedStyle(() => ({ opacity: shown.value }));
  return (
    <Reanimated.View
      style={[{ width: size, height: size }, fade]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {body}
    </Reanimated.View>
  );
}

type Part = {
  size: number;
  play: boolean;
  layer: (children: ReactNode) => ReactNode;
  line: (d: string, key?: number) => ReactNode;
};

const at = (size: number, x: number, y: number) => `${(x / 24) * size}px ${(y / 24) * size}px`;

/** The horizon and the ground, the sun behind the horizon (clipped at it), and the rays. */
function Horizon({ size, layer, line, sunY, rays }: Part & { sunY: SharedValue<number>; rays: SharedValue<number>[] }) {
  const sun = useAnimatedStyle(() => ({ transform: [{ translateY: (sunY.value / 24) * size }] }));
  return (
    <>
      <View style={{ position: 'absolute', width: size, height: (HORIZON / 24) * size, overflow: 'hidden' }}>
        <Reanimated.View style={[{ width: size, height: size }, sun]}>{layer(line(SUN))}</Reanimated.View>
      </View>
      {rays.map((r, i) => (
        <Ray key={i} size={size} grow={r} foot={RAY_FOOT[i]}>
          {layer(line(RAY[i]))}
        </Ray>
      ))}
    </>
  );
}

function Ray({
  size,
  grow,
  foot,
  children,
}: {
  size: number;
  grow: SharedValue<number>;
  foot: number[];
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: grow.value > 0.02 ? 1 : 0,
    transform: [{ scale: Math.max(0.001, grow.value) }],
  }));
  return (
    <Reanimated.View
      style={[{ position: 'absolute', width: size, height: size, transformOrigin: at(size, foot[0], foot[1]) }, style]}
    >
      {children}
    </Reanimated.View>
  );
}

/** The horizon draws out from the middle. */
function Lines({ size, layer, line, drawn }: Part & { drawn: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.001, drawn.value) }] }));
  return (
    <Reanimated.View style={[{ position: 'absolute', width: size, height: size }, style]}>
      {layer(line(LINES))}
    </Reanimated.View>
  );
}

function Sunrise(p: Part) {
  const drawn = useOnce(p.play, 0, SPRINGS.arrive);
  const up = useOnce(p.play, 250, SPRINGS.dawn);
  const r0 = useOnce(p.play, 1100, SPRINGS.release);
  const r1 = useOnce(p.play, 1250, SPRINGS.release);
  const r2 = useOnce(p.play, 1400, SPRINGS.release);
  const sunY = useDerived(up, (v) => {
    'worklet';
    return (1 - v) * 7;
  });
  return (
    <>
      <Horizon {...p} sunY={sunY} rays={[r0, r1, r2]} />
      <Lines {...p} drawn={drawn} />
    </>
  );
}

function Sunset(p: Part) {
  const down = useOnce(p.play, 400, SPRINGS.dawn);
  const out0 = useOnce(p.play, 250, SPRINGS.arrive);
  const out1 = useOnce(p.play, 400, SPRINGS.arrive);
  const out2 = useOnce(p.play, 550, SPRINGS.arrive);
  const sunY = useDerived(down, (v) => {
    'worklet';
    return v * 2.2;
  });
  const less = (v: number) => {
    'worklet';
    return 1 - v;
  };
  const rays = [useDerived(out0, less), useDerived(out1, less), useDerived(out2, less)];
  const drawn = useSharedValue(1);
  return (
    <>
      <Horizon {...p} sunY={sunY} rays={rays} />
      <Lines {...p} drawn={drawn} />
    </>
  );
}

const [DISC, SUN_RAYS] = GLYPH_PATHS.appearanceLight.map((x) => x.d);

function Sun(p: Part) {
  const open = useOnce(p.play, 0, SPRINGS.arrive);
  const turn = useOnce(p.play, 300, SPRINGS.dawn);
  const disc = useAnimatedStyle(() => ({
    opacity: Math.min(1, open.value * 3),
    transform: [{ scale: 0.4 + 0.6 * open.value }],
  }));
  const rays = useAnimatedStyle(() => ({
    opacity: Math.min(1, turn.value * 2),
    transform: [{ rotate: `${-50 * (1 - turn.value)}deg` }, { scale: 0.6 + 0.4 * turn.value }],
  }));
  const box = { position: 'absolute', width: p.size, height: p.size } as const;
  return (
    <>
      <Reanimated.View style={[box, disc]}>{p.layer(p.line(DISC))}</Reanimated.View>
      <Reanimated.View style={[box, rays]}>{p.layer(p.line(SUN_RAYS))}</Reanimated.View>
    </>
  );
}

const [MOON, STAR] = GLYPH_PATHS.appearanceMidnight.map((x) => x.d);

function Moon(p: Part) {
  const rise = useOnce(p.play, 0, SPRINGS.dawn);
  const star = useOnce(p.play, 900, SPRINGS.release);
  const moon = useAnimatedStyle(() => ({
    opacity: rise.value,
    transform: [{ rotate: `${-25 * (1 - rise.value)}deg` }],
  }));
  const twinkle = useAnimatedStyle(() => ({
    opacity: star.value > 0.02 ? 1 : 0,
    transform: [{ scale: Math.max(0.001, star.value) }, { rotate: `${90 * (1 - Math.min(1, star.value))}deg` }],
  }));
  const box = { position: 'absolute', width: p.size, height: p.size } as const;
  return (
    <>
      <Reanimated.View style={[box, moon]}>{p.layer(p.line(MOON))}</Reanimated.View>
      <Reanimated.View style={[box, { transformOrigin: at(p.size, 5.75, 5.75) }, twinkle]}>
        {p.layer(p.line(STAR))}
      </Reanimated.View>
    </>
  );
}

/** A value read from another on the UI thread. */
function useDerived(from: SharedValue<number>, f: (v: number) => number): SharedValue<number> {
  return useDerivedValue(() => f(from.value));
}
