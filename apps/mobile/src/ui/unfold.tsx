// Things that unfold in place (ui skill §9): what's held grows its own lower half, and its button rolls to its new
// word. `Unfold` is a card's half, `UnderPanel` a tile's, `Roll` the word, `useHold` the touch. Everything rides the
// tiles' spring (src/ui/belt.tsx), a little over and back, and starts to grow under the finger before it opens.
import { haptic } from './haptics';
import { type ComponentProps, createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { View, type ViewProps } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Reanimated, {
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { MS, SPRINGS } from './physics';
import { opaque } from './palette';
import { Icon, PANEL, TILE, useReduceMotion, usePalette, SPACE } from './theme';

/** The tiles' spring: about 6% over, settled in about 420 ms. */
export const SPRING = SPRINGS.tile;
/** How long a touch is held before the thing opens. */
export const HOLD_MS = MS.hold;
/** How long a half stays drawn after it's told to fold: the spring's settle, and a little. */
const FOLD_MS = 520;

/**
 * A half's height, springing to its content when `open` and back to nothing. Nothing grows under the finger: a touch
 * shows nothing until the hold lands, so a plain tap never seems to start something.
 */
function useGrowth(open: boolean, content: number) {
  const reduce = useReduceMotion();
  const grow = useSharedValue(0);
  useEffect(() => {
    const to = open ? content : 0;
    grow.value = reduce ? to : withSpring(to, SPRING);
  }, [open, content, reduce, grow]);
  return useDerivedValue(() => Math.max(0, grow.value));
}

/** Mounted while open or being pressed, and for a fold's length after. */
function useMounted(show: boolean) {
  const [mounted, setMounted] = useState(show);
  if (show && !mounted) setMounted(true);
  useEffect(() => {
    if (show) return;
    const t = setTimeout(() => setMounted(false), FOLD_MS);
    return () => clearTimeout(t);
  }, [show]);
  return mounted;
}

/**
 * A card's lower half (the running sleep card's), growing down from nothing to its own height when `open`, on the
 * spring. Its content is laid out the whole time and the card's edge uncovers it: nothing fades or slides. A touch
 * (`pressed`) mounts it, ready to open. `slide` is for a line that comes out from under what's above it (the hint
 * under Welcome's name field): it rides the growing edge down instead of being uncovered.
 */
export function Unfold({
  open,
  pressed = false,
  slide = false,
  children,
}: {
  open: boolean;
  pressed?: boolean;
  slide?: boolean;
  children: ReactNode;
}) {
  const [content, setContent] = useState(0);
  const mounted = useMounted(open || pressed);
  const h = useGrowth(open, content);
  const style = useAnimatedStyle(() => ({ height: h.value }));
  return (
    <Reanimated.View
      style={[{ overflow: 'hidden' }, style]}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!open}
    >
      {mounted && (
        <View
          style={[{ position: 'absolute', left: 0, right: 0 }, slide ? { bottom: 0 } : { top: 0 }]}
          onLayout={(e) => setContent(e.nativeEvent.layout.height)}
        >
          {children}
        </View>
      )}
    </Reanimated.View>
  );
}

/**
 * One of a few faces (words, glyphs) in the same box, rolling between them: the one going rolls up and out as the next
 * rolls up from below, clipped by the box. Going back to an earlier one rolls down. The box is as wide as the widest.
 */
export function Roll({ index, items }: { index: number; items: ReactNode[] }) {
  const reduce = useReduceMotion();
  const pos = useSharedValue(index);
  const line = useSharedValue(0);
  useEffect(() => {
    pos.value = reduce ? index : withSpring(index, SPRING);
  }, [index, reduce, pos]);
  return (
    <View style={{ overflow: 'hidden' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* As wide as the widest face, as tall as the one showing. */}
      {items.map((item, i) => (
        <View key={`w${i}`} style={{ height: 0, overflow: 'hidden', alignSelf: 'center' }}>
          {item}
        </View>
      ))}
      <View style={{ opacity: 0, alignSelf: 'center' }} onLayout={(e) => (line.value = e.nativeEvent.layout.height)}>
        {items[index]}
      </View>
      {items.map((item, i) => (
        <RollFace key={i} i={i} pos={pos} line={line}>
          {item}
        </RollFace>
      ))}
    </View>
  );
}

function RollFace({
  i,
  pos,
  line,
  children,
}: {
  i: number;
  pos: SharedValue<number>;
  line: SharedValue<number>;
  children: ReactNode;
}) {
  // Until the line is measured (the first frame after a tile mounts) every face would sit on the one showing, the
  // check drawn across the glyph: only the face showing is drawn until then.
  const style = useAnimatedStyle(() => ({
    opacity: line.value > 0 || Math.round(pos.value) === i ? 1 : 0,
    transform: [{ translateY: (i - pos.value) * line.value }],
  }));
  return (
    <Reanimated.View
      style={[
        {
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      {children}
    </Reanimated.View>
  );
}

/**
 * The touch of something that opens when held. Nothing shows while the finger is down, so a tap is just a tap; at
 * about half a second a firm click lands and `onHold` runs. A scroll (moving before then) cancels it, as any Pressable
 * does. `charging` false: the press isn't reported (a half is already open somewhere, so this press only folds it).
 */
export function useHold(
  onHold: () => void,
  o: { charging?: boolean; onPressIn?: () => void; onPressOut?: () => void } = {},
) {
  return {
    delayLongPress: HOLD_MS,
    onPressIn: () => {
      if (o.charging === false) return;
      o.onPressIn?.();
    },
    onPressOut: () => {
      o.onPressOut?.();
    },
    onLongPress: () => {
      haptic.hold();
      onHold();
    },
  };
}

/**
 * What a held thing's glyph rolls to while its half is open: a chevron pointing up, "fold this away". Tapping it only
 * folds; the half's own button is the one that does anything.
 */
export function FoldGlyph(props: Omit<ComponentProps<typeof Icon>, 'name'>) {
  return (
    <View style={{ transform: [{ rotate: '-90deg' }] }}>
      <Icon name="chevron" {...props} />
    </View>
  );
}

/** What a reveal's controls are drawn on: its fill, and the ink drawn on it. */
export type Surface = { fill: string; ink: string };

/** How deep the flares where a tile meets its half are, at most. */
const NECK = 12;
/** How much more the half grows, after it has dropped a tile's corner's depth, before it has spread across the row. */
const SPREAD_BY = 40;

const AnimatedPath = Reanimated.createAnimatedComponent(Path);

/** How round a held tile's bottom corners still are, once its half has grown `h`: they square off as it drops. */
function cornerAt(h: number) {
  'worklet';
  return TILE * (1 - Math.min(1, Math.max(0, h) / TILE));
}

/** The growth of the half a tile is joined to, for the tile's own bottom corners (`Box`). */
const Joined = createContext<SharedValue<number> | null>(null);

/** A tile held, or being pressed, so its half grows from it: `Box`es inside square their bottom corners as it does. */
export function JoinedTo({ growth, children }: { growth: SharedValue<number> | null; children: ReactNode }) {
  return <Joined.Provider value={growth}>{children}</Joined.Provider>;
}

/** A tile's face. Joined to a half (`JoinedTo`), its bottom corners square off on the same frames as the half drops. */
export function Box({
  style,
  ...rest
}: Omit<ViewProps, 'style'> & { style?: ComponentProps<typeof Reanimated.View>['style'] }) {
  const growth = useContext(Joined);
  const corners = useAnimatedStyle(() => {
    const k = growth ? cornerAt(growth.value) : TILE;
    return { borderBottomLeftRadius: k, borderBottomRightRadius: k };
  });
  return <Reanimated.View style={[style, corners]} {...rest} />;
}

/** How far across the row the half has spread at height `h`, 0 to 1: none until it has dropped TILE, eased in and out. */
function spreadAt(h: number) {
  'worklet';
  const t = Math.min(1, Math.max(0, (h - TILE) / SPREAD_BY));
  return t * t * (3 - 2 * t);
}

/**
 * A tile's lower half, drawn as one shape with the tile and morphing as it grows, like a drop. A tile can't grow (the
 * row's footprint is fixed), so first the tile seems to stretch: its rounded bottom corners move down as they are.
 * Then the drop spreads out under the row, the tile's sides flaring out into it with concave curves, into a panel of
 * the tile's own fill as wide as the row. A side flush with the row's edge runs straight down. The controls are
 * clipped to the shape as it spreads. It's one path, redrawn every frame from the height, so there's no seam, no
 * doubled tint and no corner that snaps. `left`, `width`: the tile in the row; with no tile (`width` 0) nothing shows.
 */
export function UnderPanel({
  open,
  pressed = false,
  growth,
  fill,
  left,
  width,
  row,
  children,
}: {
  open: boolean;
  pressed?: boolean;
  /** Mirrors the half's growth, for the held tile's corners (`JoinedTo`). */
  growth?: SharedValue<number>;
  fill: string;
  left: number;
  width: number;
  row: number;
  children: ReactNode;
}) {
  const c = usePalette();
  const [content, setContent] = useState(0);
  const mounted = useMounted(open || pressed);
  const h = useGrowth(open, content);
  useAnimatedReaction(
    () => h.value,
    (v) => {
      growth?.set(v);
    },
  );
  const l = left;
  const r = left + width;
  const w = row;
  const outer = useAnimatedStyle(() => ({ height: h.value }));
  const shape = useAnimatedProps(() => ({
    d: width > 0 && w > 0 ? underShape(l, r, w, h.value) : '',
  }));
  // The controls, uncovered only where the shape has spread to.
  const clip = useAnimatedStyle(() => {
    const s = spreadAt(h.value);
    return { left: l * (1 - s), right: (w - r) * (1 - s), height: h.value };
  });
  const hold = useAnimatedStyle(() => ({ left: -l * (1 - spreadAt(h.value)) }));
  // The drawing reaches up into the tile's bottom corners, and down past the content for the spring's overshoot.
  const tall = Math.max(content, 120) * 1.2 + TILE;
  return (
    <Reanimated.View style={outer}>
      {mounted && w > 0 && (
        // Whole points, rounded up: Svg cuts a fractional size down to a whole one, which clipped the shape's right
        // edge a pixel or two short of the tiles above it. Nothing is drawn past the row.
        <Svg
          width={Math.ceil(w)}
          height={Math.ceil(tall)}
          style={{ position: 'absolute', top: -TILE, left: 0 }}
          pointerEvents="none"
          accessible={false}
        >
          {/* Opaque, so it can reach up under the tile's edge: drawn edge to edge, the two left a hairline of the page
              between them wherever the edge fell between pixels. */}
          <AnimatedPath animatedProps={shape} fill={opaque(fill, c.paper)} />
        </Svg>
      )}
      <Reanimated.View
        style={[{ position: 'absolute', top: 0, overflow: 'hidden' }, clip]}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        accessibilityElementsHidden={!open}
      >
        {mounted && (
          <Reanimated.View
            style={[{ position: 'absolute', top: 0, width: w }, hold]}
            onLayout={(e) => setContent(e.nativeEvent.layout.height)}
          >
            <View style={{ marginTop: NECK, padding: SPACE.group, gap: SPACE.near }}>{children}</View>
          </Reanimated.View>
        )}
      </Reanimated.View>
    </Reanimated.View>
  );
}

/**
 * The outline at height `h` under a tile from `l` to `r` in a row `w` wide, in the drawing's points (its top is TILE
 * above the row's bottom, where the tile's rounded corners begin). Down the left, along the bottom, up the right, then
 * back along the tile's own rounded bottom edge, so it fills only what the tile doesn't.
 */
function underShape(l: number, r: number, w: number, h: number) {
  'worklet';
  if (h < 0.5) return '';
  const T = TILE;
  const Y = (v: number) => v + T;
  const s = spreadAt(h);
  // The panel's edges, from the tile's out to the row's.
  const pl = l * (1 - s);
  const pr = r + (w - r) * s;
  // Each side: how far it has spread, its flare (where the tile's side meets the panel's top) and the panel's top
  // corner. While the drop is shallower than a corner, there is neither: the tile's own corners have just moved down.
  const side = (d: number) => {
    const f = Math.max(0, Math.min(NECK, d / 2, h - T));
    const k = Math.max(0, Math.min(T, d - f, h - T - f));
    return { f, k };
  };
  const L = side(l - pl);
  const R = side(pr - r);
  const deep = h >= T;
  const d: string[] = [`M ${l} ${Y(-T)}`];
  if (deep) {
    d.push(
      `L ${l} ${Y(0)}`,
      `A ${L.f} ${L.f} 0 0 1 ${l - L.f} ${Y(L.f)}`,
      `L ${pl + L.k} ${Y(L.f)}`,
      `A ${L.k} ${L.k} 0 0 0 ${pl} ${Y(L.f + L.k)}`,
    );
  }
  // The bottom corners: the tile's own while it only stretches, a panel's (`PANEL`) once it has spread, so they run
  // parallel to the corners of the controls inside it. A tile as wide as the row never spreads: it keeps its own, so
  // its top and bottom corners match.
  const b = l < 0.5 && r > w - 0.5 ? T : T + (PANEL - T) * s;
  d.push(
    `L ${pl} ${Y(h - b)}`,
    `A ${b} ${b} 0 0 0 ${pl + b} ${Y(h)}`,
    `L ${pr - b} ${Y(h)}`,
    `A ${b} ${b} 0 0 0 ${pr} ${Y(h - b)}`,
  );
  if (deep) {
    d.push(
      `L ${pr} ${Y(R.f + R.k)}`,
      `A ${R.k} ${R.k} 0 0 0 ${pr - R.k} ${Y(R.f)}`,
      `L ${r + R.f} ${Y(R.f)}`,
      `A ${R.f} ${R.f} 0 0 1 ${r} ${Y(0)}`,
    );
  }
  // Back along the tile's bottom, its corners as round as they still are (`Box`), a point up inside the tile: the two
  // overlap, so no seam of the page shows where they meet, even where the edge falls between pixels. The fill is the
  // tile's own as one opaque color, so the overlap doesn't show either.
  const c = cornerAt(h);
  const o = 1;
  d.push(
    `L ${r} ${Y(-c - o)}`,
    `A ${c} ${c} 0 0 1 ${r - c} ${Y(-o)}`,
    `L ${l + c} ${Y(-o)}`,
    `A ${c} ${c} 0 0 1 ${l} ${Y(-c - o)}`,
    'Z',
  );
  return d.join(' ');
}

/** Leaving: as quick as SPRING, critically damped, so nothing bounces back into view. */
const LEAVING = SPRINGS.fold;
/** How long something that has ended stays to say so, before it folds away. */
export const ENDED_MS = 900;
/** How long it takes to fold away, near enough. */
export const FOLD_AWAY_MS = 420;

/**
 * Something that has ended and goes: after `ENDED_MS`, its own height folds up to nothing, its bottom edge rising and
 * clipping it, while everything below rides up into its place. The same fold as a half's, all the way. Under Reduce
 * Motion it just goes, after the same beat.
 */
export function FoldAway({ gone, children }: { gone: boolean; children: ReactNode }) {
  const reduce = useReduceMotion();
  const height = useSharedValue(0);
  const leaving = useSharedValue(0);
  useEffect(() => {
    if (!gone) return;
    leaving.set(1);
    height.set(withDelay(ENDED_MS, reduce ? withTiming(0, { duration: 0 }) : withSpring(0, LEAVING)));
  }, [gone, reduce, height, leaving]);
  const style = useAnimatedStyle(() =>
    leaving.value ? { height: Math.max(0, height.value), overflow: 'hidden' as const } : {},
  );
  return (
    <Reanimated.View style={style}>
      <View
        onLayout={(e) => {
          if (!gone) height.set(e.nativeEvent.layout.height);
        }}
      >
        {children}
      </View>
    </Reanimated.View>
  );
}

/** `value`, held on for a fold's length after it goes (to null), so what folds away still has what it showed. */
export function useLinger<T>(value: T | null, ms = FOLD_MS): T | null {
  const [kept, setKept] = useState(value);
  if (value !== null && value !== kept) setKept(value);
  useEffect(() => {
    if (value !== null) return;
    const t = setTimeout(() => setKept(null), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return value ?? kept;
}
