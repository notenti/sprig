// The belt: how a row of tiles on Today turns into another row (the motion the user chose, "One belt, with give").
// Tiles are physical: they never stretch, fade, turn or change color, and the row is always exactly full. Arriving
// tiles grow from nothing on a spring, each a little after the one ahead of it on the belt; leaving tiles give up
// their room from the end the belt runs toward, shrinking evenly so each keeps its shape. Feed and Diaper both ride
// it. Each row keeps its own sides: the tiles a tap brings come in from the left, the resting row from the right.
import { type ReactNode, useEffect } from 'react';
import Reanimated, {
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { SPRINGS } from './physics';
import { scheduleOnRN } from 'react-native-worklets';
import { SPACE } from './space';

export const BELT_GAP = SPACE.near;

/**
 * A resting tile's right side: its width, or, the row's last, the row's own right edge. Give it a left on a whole
 * pixel too (`PixelRatio.roundToNearestPixel`): from a fractional left and width, the last tile rounded a pixel past
 * the row, the hairlines and the half that unfolds under it.
 */
export const edge = (t: { width: number; last?: boolean }) => (t.last ? { right: 0 } : { width: t.width });
/**
 * The spring every arriving tile rides: about 6% over, settled in about 420 ms. It counts as done once a tile is within
 * about half a point of rest, not the default hair's breadth: the row takes taps again only when the belt is done, and
 * the default's last fraction of a second moves nothing you can see.
 */
const SPRING = SPRINGS.tile;
/** Each arriving tile starts this many ms after the one ahead of it, per point of belt between them. */
const LAG_PER_PT = 0.2;
const MAX_TILES = 8;
/** Leaving tiles with nothing arriving: as quick as SPRING, critically damped so none grows back. */
const LEAVING = SPRINGS.fold;
const AT_REST = [0, 0, 0, 0, 0, 0, 0, 0];

/** A tile on the belt: its size at rest, and its place among the arriving tiles (left to right), or -1 if leaving. */
export type BeltSlot = { w: number; h: number; arriving: number };
/**
 * One move, with every tile in the order it stands on the belt. Forward runs the belt left: the leaving tiles are
 * first and go out at the left, the arriving ones come in at the right. Backward is the mirror.
 */
export type BeltSpec = {
  width: number;
  forward: boolean;
  slots: BeltSlot[];
  hFrom: number;
  hTo: number;
};
type Layout = { tiles: { x: number; y: number; s: number }[]; h: number };

/** Each tile's width in a row `width` wide: its weight's share, after the gaps. */
export function beltWidths(weights: number[], width: number) {
  const unit = (width - BELT_GAP * (weights.length - 1)) / weights.reduce((n, w) => n + w, 0);
  return weights.map((w) => w * unit);
}

/**
 * The springs and layout of one row's belt. `run` starts a move and calls `onDone` once every tile has settled.
 * `moving` is whether the row is drawing its tiles on the belt: the belt keeps them where they stopped until the row
 * has drawn itself at rest, so nothing jumps back to where the move began in between (the save's redraw can hold
 * that commit up for a few frames).
 *
 * A row can be one lane of several stacked rows (Diaper's details). A lane below the first sets `gapAbove`: the
 * gap above it opens and closes with its height, so a lane that comes or goes takes nothing more than its tiles.
 * A lane that only comes or only goes rides the belt like the rest, packed against its end, as tall as its tallest tile.
 */
export function useBelt(moving: boolean, gapAbove = false) {
  const s0 = useSharedValue(1);
  const s1 = useSharedValue(1);
  const s2 = useSharedValue(1);
  const s3 = useSharedValue(1);
  const s4 = useSharedValue(1);
  const s5 = useSharedValue(1);
  const s6 = useSharedValue(1);
  const s7 = useSharedValue(1);
  const spec = useSharedValue<BeltSpec | null>(null);
  const layout = useDerivedValue(() =>
    belt(spec.get(), [s0.get(), s1.get(), s2.get(), s3.get(), s4.get(), s5.get(), s6.get(), s7.get()]),
  );
  const heightStyle = useAnimatedStyle(() => {
    const l = layout.get();
    const sp = spec.get();
    if (!l || !sp) return {};
    const full = Math.max(sp.hFrom, sp.hTo, 1);
    return gapAbove ? { height: l.h, marginTop: BELT_GAP * Math.min(1, l.h / full) } : { height: l.h };
  });

  /** Starts a move, `delay` ms from now (a lane below starts a little after the one above it). */
  function run(sp: BeltSpec, onDone: () => void, delay = 0) {
    const springs = [s0, s1, s2, s3, s4, s5, s6, s7];
    const arriving = sp.slots.filter((s) => s.arriving >= 0).sort((a, b) => a.arriving - b.arriving);
    spec.set(sp);
    // A lane with only leaving tiles: one spring takes them all out together, with no overshoot to bring them back.
    if (!arriving.length) {
      s0.set(0);
      s0.set(
        withDelay(
          delay,
          withSpring(1, LEAVING, () => scheduleOnRN(onDone)),
        ),
      );
      return;
    }
    // The tile at the front of the belt (the first to arrive, in the direction it runs) starts at once; each one
    // behind it a little later, by how much belt lies between them.
    const lead = sp.forward ? 0 : arriving.length - 1;
    const ahead = (i: number) => {
      let pts = 0;
      for (let k = Math.min(i, lead); k < Math.max(i, lead); k++) pts += arriving[k].w + BELT_GAP;
      return pts;
    };
    const last = arriving.reduce((m, _, i) => (ahead(i) >= ahead(m) ? i : m), 0);
    arriving.forEach((_, i) => {
      springs[i].set(0);
      springs[i].set(
        withDelay(
          delay + ahead(i) * LAG_PER_PT,
          withSpring(1, SPRING, () => {
            if (i === last) scheduleOnRN(onDone);
          }),
        ),
      );
    });
  }

  useEffect(() => {
    if (!moving) spec.set(null);
  }, [moving, spec]);

  return { layout, heightStyle, run };
}

/**
 * A tile riding the belt: drawn at its full size and moved and scaled as one piece from its top-left corner. It
 * mounts in the same commit that starts the move, often before the UI thread has the belt's first layout, so it
 * starts where the belt starts (every arriving tile at nothing) rather than at the row's left edge for a frame.
 */
export function Moving({
  index,
  layout,
  spec,
  children,
}: {
  index: number;
  layout: SharedValue<Layout | null>;
  spec: BeltSpec;
  children: ReactNode;
}) {
  const start = belt(spec, AT_REST)?.tiles[index] ?? { x: 0, y: 0, s: 0 };
  const { w, h } = spec.slots[index];
  const style = useAnimatedStyle(() => {
    const s = layout.get()?.tiles[index] ?? start;
    return { transform: [{ translateX: s.x }, { translateY: s.y }, { scale: s.s }] };
  });
  return (
    <Reanimated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: 0,
          top: 0,
          width: w,
          height: h,
          transformOrigin: 'top left',
        },
        style,
      ]}
    >
      {children}
    </Reanimated.View>
  );
}

/**
 * A lane laid out with no spare room spread in: its tiles side by side at their scales, against the left end of the
 * row (or the right, `atEnd`), with each gap the smaller of its neighbours' scales, and the lane as tall as its
 * tallest tile.
 */
function packed(sp: BeltSpec, sc: number[], atEnd: boolean): Layout {
  'worklet';
  const n = sp.slots.length;
  let used = 0;
  let h = 0;
  for (let k = 0; k < n; k++) {
    used += sc[k] * sp.slots[k].w + (k < n - 1 ? BELT_GAP * Math.min(sc[k], sc[k + 1]) : 0);
    h = Math.max(h, Math.min(1, sc[k]) * sp.slots[k].h);
  }
  const tiles: { x: number; y: number; s: number }[] = [];
  let x = atEnd ? sp.width - used : 0;
  for (let k = 0; k < n; k++) {
    tiles.push({ x, y: (h - sc[k] * sp.slots[k].h) / 2, s: sc[k] });
    x += sc[k] * sp.slots[k].w + (k < n - 1 ? BELT_GAP * Math.min(sc[k], sc[k + 1]) : 0);
  }
  return { tiles, h };
}

/**
 * Where every tile on the belt is, for the arriving tiles' spring values. The row is always exactly `width`: the
 * arriving tiles take what they've grown to (all evenly smaller, if a spring's overshoot would overfill the row),
 * and the leaving ones keep what's left, the one nearest the arriving tiles first, so the tile at the exit end
 * gives up its room first. Every tile keeps its shape (one scale for both sides), and each gap is 8 times the
 * smaller of its neighbours' scales, so a gap closes with the tile going.
 */
function belt(sp: BeltSpec | null, springs: number[]): Layout | null {
  'worklet';
  if (!sp) return null;
  const n = sp.slots.length;
  // Nothing arriving (a lane going away): it rides out like a lane whose arriving tiles take no room. The room left
  // shrinks on the spring, the tile at the exit end gives up its room first, the rest slide after it, and the lane
  // is as tall as its tallest tile, so it closes as the last one goes.
  if (!sp.slots.some((slot) => slot.arriving >= 0)) {
    const p = Math.min(1, Math.max(0, springs[0]));
    const sc: number[] = [];
    for (let k = 0; k < n; k++) sc.push(0);
    let room = sp.width * (1 - p);
    let beside = 0;
    for (let i = 0; i < n; i++) {
      const k = sp.forward ? n - 1 - i : i;
      const w = sp.slots[k].w;
      const wide = (room - BELT_GAP * beside) / w;
      const s = wide >= beside ? Math.min(1, wide) : Math.min(1, Math.max(0, room / (w + BELT_GAP)));
      sc[k] = s;
      room -= s * w + BELT_GAP * Math.min(s, beside);
      beside = s;
    }
    return packed(sp, sc, !sp.forward);
  }
  const sc: number[] = [];
  for (let k = 0; k < MAX_TILES; k++) sc.push(0);
  let grown = 0;
  let full = 0;
  let arrivingGaps = 0;
  let first = -1;
  let lastA = -1;
  for (let k = 0; k < n; k++) {
    const slot = sp.slots[k];
    if (slot.arriving < 0) continue;
    const s = Math.max(0, springs[slot.arriving] ?? 1);
    sc[k] = s;
    grown += s * slot.w;
    full += slot.w;
    if (first < 0) first = k;
    if (lastA >= 0) arrivingGaps += BELT_GAP * Math.min(sc[lastA], s);
    lastA = k;
  }
  if (grown + arrivingGaps > sp.width) {
    const f = sp.width / (grown + arrivingGaps);
    for (let k = first; k <= lastA; k++) sc[k] *= f;
    grown *= f;
    arrivingGaps *= f;
  }
  // Only arriving tiles (a lane coming in): they come in at their end of the belt, pushing the ones ahead of them
  // along, and the lane is as tall as its tallest tile. Nothing is spread into the gaps.
  if (first === 0 && lastA === n - 1) return packed(sp, sc, sp.forward);
  // The leaving tiles, from the one beside the arriving tiles out to the exit end.
  let room = sp.width - grown - arrivingGaps;
  let beside = sp.forward ? sc[first] : sc[lastA];
  const start = sp.forward ? first - 1 : lastA + 1;
  const step = sp.forward ? -1 : 1;
  for (let k = start; k >= 0 && k < n; k += step) {
    const w = sp.slots[k].w;
    const wide = (room - BELT_GAP * beside) / w;
    const s = wide >= beside ? Math.min(1, wide) : Math.min(1, Math.max(0, room / (w + BELT_GAP)));
    sc[k] = s;
    room -= s * w + BELT_GAP * Math.min(s, beside);
    beside = s;
  }
  // A leaving tile taller than the lane is becoming (a full row's tile in a detail lane) shrinks with it, so it never
  // spills over the heading or the lane below.
  const share0 = full > 0 ? Math.min(1, Math.max(0, grown / full)) : 1;
  const hNow = sp.hFrom + (sp.hTo - sp.hFrom) * share0;
  for (let k = 0; k < n; k++) if (sp.slots[k].arriving < 0) sc[k] = Math.min(sc[k], hNow / sp.slots[k].h);
  // Lay them out left to right; what rounding leaves over is shared by the gaps.
  let used = 0;
  for (let k = 0; k < n; k++) used += sc[k] * sp.slots[k].w + (k < n - 1 ? BELT_GAP * Math.min(sc[k], sc[k + 1]) : 0);
  const spare = n > 1 ? (sp.width - used) / (n - 1) : 0;
  const share = full > 0 ? Math.min(1, Math.max(0, grown / full)) : 1;
  const h = sp.hFrom + (sp.hTo - sp.hFrom) * share;
  const tiles: { x: number; y: number; s: number }[] = [];
  let x = 0;
  for (let k = 0; k < n; k++) {
    const s = sc[k];
    tiles.push({ x, y: (h - s * sp.slots[k].h) / 2, s });
    x += s * sp.slots[k].w + (k < n - 1 ? BELT_GAP * Math.min(s, sc[k + 1]) + spare : 0);
  }
  return { tiles, h };
}
