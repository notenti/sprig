// Adding what was missed to a day in History. A + in the corner unfolds into Sleep, Feed, Bottle and Diaper: carry
// one onto the list and the rows part where it would land, with the time it would get there. Let go and it glides
// into the gap, and stays in the list as a card, not yet saved, unfolded to what it needs (`DraftCard.tsx`). A tap on
// a chip puts its card in at now (noon on a past day), which is also the way in without dragging.
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, View, type LayoutRectangle } from 'react-native';
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { time } from '../../data/format';
import { entries } from '../../data/log';
import { addDays } from '../../data/queries';
import * as Units from '../../data/units';
import * as Tracker from '../../data/tracker';
import type { Glyph } from '../../ui/glyphs';
import { haptic } from '../../ui/haptics';
import { pressedSolid, tint } from '../../ui/palette';
import { SPRINGS } from '../../ui/physics';
import { Press } from '../../ui/press';
import { Icon, solid, Text, TILE, usePalette, useReduceMotion } from '../../ui/theme';
import { Roll, Unfold } from '../../ui/unfold';
import { place, SHORTEST_SLEEP, startAt, type AddKind, type Draft, type Spot } from './adding';

const MIN = 60_000;
const HOUR = 60 * MIN;
/** A dropped sleep's first length, until its ends are set. */
const FIRST_SLEEP = HOUR;
/** How close to the list's top or bottom edge a carried item scrolls it; deeper in, faster, up to `EDGE_SPEED`. */
const EDGE = 64;
const EDGE_SPEED = 12;
/** The gap a carried chip opens in the list (`CarrySlot`, with its margins). */
const GAP = 60;
/** How long a dropped chip glides into its gap before it becomes what was dropped. */
const GLIDE_MS = 200;
/** Where the carried chip floats, from the finger: up and to the left, so the finger doesn't cover it. */
const LIFT = { x: 56, y: 64 };

export type { AddKind, Draft };
const KINDS: { kind: AddKind; title: string; glyph: Glyph }[] = [
  { kind: 'sleep', title: 'Sleep', glyph: 'sleep' },
  { kind: 'feed', title: 'Feed', glyph: 'nursing' },
  { kind: 'bottle', title: 'Bottle', glyph: 'bottle' },
  { kind: 'diaper', title: 'Diaper', glyph: 'diaper' },
];
export const kindTitle = (k: AddKind) => KINDS.find((x) => x.kind === k)!.title;

type Carry = { kind: AddKind };
/** A dropped feed's first length: 12 minutes a side, as the feed sheet starts. */
const FIRST_SIDE = 12;
/** How long before now a dropped one must start, so all of it fits before now. */
const KEEP: Record<AddKind, number> = { sleep: SHORTEST_SLEEP, feed: 2 * FIRST_SIDE * MIN, bottle: 0, diaper: 0 };

/** What's put in at `at` before anything is set: a sleep an hour long, a feed 12 minutes a side starting on the side
 *  due next, a bottle like the last one, a pee. */
function newDraft(kind: AddKind, when: number, now: number): Draft {
  // On the minute, like every time the card sets.
  const at = Math.floor(Math.min(when, now) / MIN) * MIN;
  switch (kind) {
    case 'sleep':
      return { kind, start: at, end: Math.max(at + SHORTEST_SLEEP, Math.min(now, at + FIRST_SLEEP)) };
    case 'feed':
      return startAt({ kind, start: at, first: Tracker.suggested(), left: FIRST_SIDE, right: FIRST_SIDE }, at, now);
    case 'bottle': {
      const last = entries().find((e) => e.kind === 'bottle');
      const ml = last?.kind === 'bottle' && last.amountML ? last.amountML : Units.usesMetric() ? 60 : Units.ml(2);
      return { kind, start: at, ml, contents: (last?.kind === 'bottle' && last.contents) || 'breastMilk' };
    }
    case 'diaper':
      return { kind, start: at, type: 'pee' };
  }
}

/** Saves what the card was set to, as the sheets would. */
function saveDraft(d: Draft) {
  switch (d.kind) {
    case 'sleep':
      return Tracker.logPastSleep(d.start, d.end);
    case 'feed':
      return Tracker.saveFeed(null, d.start, d.first, d.left * 60, d.right * 60, '');
    case 'bottle':
      return Tracker.saveEvent({ ...Tracker.blankEvent('bottle', d.start), amountML: d.ml, contents: d.contents });
    case 'diaper':
      return Tracker.saveDiaper(null, {
        type: d.type,
        at: d.start,
        note: '',
        peeAmount: null,
        poopAmount: null,
        poopColor: null,
        poopConsistency: null,
      });
  }
}

/** One line of the day's list, in the order drawn: an entry's row, or one of the lines this adds. */
export type LineSpot = { key: string; at: number; row: boolean };

/** What the day's list draws for this: where a carried chip would land (the real-row slot, 0 before the first row). */
export type Lines = {
  carry: { slot: number; kind: AddKind; at: number } | null;
};

/** What the list needs from this: the lines to draw, a ref for each line, and what's being added. */
export type Adding = {
  lines: Lines;
  draft: Draft | null;
  setDraft: (d: Draft) => void;
  save: () => void;
  discard: () => void;
  /** Something in the list is held (a card's ruler): the list holds still. */
  hold: (held: boolean) => void;
  setOrder: (order: LineSpot[]) => void;
  refFor: (key: string) => (v: Box | null) => void;
  begin: (d: Draft) => void;
  busy: boolean;
};

type Box = ComponentRef<typeof View>;
const measure = (v: Box | ComponentRef<typeof ScrollView>) =>
  new Promise<LayoutRectangle>((done) =>
    v.measureInWindow((x: number, y: number, width: number, height: number) => done({ x, y, width, height })),
  );

type Live = {
  carry: Carry | null;
  draft: Draft | null;
  hover: Hover | null;
  day: number;
  now: number;
  reduce: boolean;
};
type Hover = { slot: number; at: number };
type Sets = {
  carry: (c: Carry | null) => void;
  hover: (h: Hover | null) => void;
  draft: (d: Draft | null) => void;
  open: (o: boolean) => void;
};
/** The floating chip: `to` moves it (at once when `snap`, into the list's gap when `glide`), `lift` raises it or sets it down. */
type GhostMover = {
  to: (x: number, y: number, how?: 'snap' | 'glide') => void;
  lift: (up: boolean) => void;
};

/**
 * The carrying, outside React (as Shortcuts' tiles keep their touch): the list's scroll view, where things sit on
 * screen, each line's view, the spots taken as a carry starts (each row's middle in the list's own points, so
 * scrolling doesn't move them), the finger, and the edge scrolling. It reports to React only through `sets`.
 */
function carrier(sets: Sets) {
  let live: Live = {
    carry: null,
    draft: null,
    hover: null,
    day: 0,
    now: 0,
    reduce: false,
  };
  let scroll: ComponentRef<typeof ScrollView> | null = null;
  let box: Box | null = null;
  let scrollY = 0;
  const sizes = { content: 0, frame: 0 };
  let viewport = { top: 0, bottom: 0 };
  let origin = { x: 0, y: 0 };
  const views = new Map<string, Box>();
  let order: LineSpot[] = [];
  let spots: (Spot & { key: string })[] | null = null;
  let finger = { x: 0, y: 0 };
  let frame: number | null = null;
  let dropping = false;
  let ghost: GhostMover = { to: () => {}, lift: () => {} };

  const setHover = (h: Hover | null) => {
    live.hover = h;
    sets.hover(h);
  };

  /** Where the finger is now, in the list: the slot it opens and the time it would get. */
  function aim() {
    const { carry: c, day: d, now: n, hover: was } = live;
    if (!c || !spots || dropping) return;
    if (finger.y < viewport.top || finger.y > viewport.bottom) {
      if (was) setHover(null);
      return;
    }
    const y = finger.y - viewport.top + scrollY;
    const hi = Math.min(n, addDays(d, 1));
    const keep = KEEP[c.kind];
    const { slot, at } = place(spots, y, {
      was: was?.slot,
      gap: GAP,
      lo: d - 12 * HOUR,
      hi: Math.max(d - 12 * HOUR, hi - keep),
    });
    if (!was || was.slot !== slot || was.at !== at) {
      if (!was || was.slot !== slot) haptic.select();
      setHover({ slot, at });
    }
  }

  // Held near the list's top or bottom edge, the list scrolls under what's carried: faster the deeper the finger goes.
  function tick() {
    let dy = 0;
    const below = finger.y - (viewport.bottom - EDGE);
    const above = viewport.top + EDGE - finger.y;
    if (below > 0 && finger.y < viewport.bottom + 120) dy = Math.min(EDGE_SPEED, below * 0.2);
    else if (above > 0 && finger.y > viewport.top - 40) dy = -Math.min(EDGE_SPEED, above * 0.2);
    const next = Math.max(0, Math.min(Math.max(0, sizes.content - sizes.frame), scrollY + dy));
    if (dy && spots && next !== scrollY) {
      scrollY = next;
      scroll?.scrollTo({ y: next, animated: false });
      aim();
    }
    frame = requestAnimationFrame(tick);
  }
  const stop = () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  };

  async function start(c: Carry, pageX: number, pageY: number) {
    finger = { x: pageX, y: pageY };
    spots = null;
    dropping = false;
    live.carry = c;
    live.hover = null;
    sets.carry(c);
    haptic.act();
    const [b, sv] = await Promise.all([box ? measure(box) : null, scroll ? measure(scroll) : null]);
    if (b) origin = { x: b.x, y: b.y };
    if (sv) viewport = { top: sv.y, bottom: sv.y + sv.height };
    // It comes off the chip where the finger is, then lifts up beside it.
    ghost.to(finger.x - origin.x, finger.y - origin.y, 'snap');
    ghost.lift(true);
    // Each row's middle in the list.
    const top = viewport.top - scrollY;
    const measured = await Promise.all(
      order
        .filter((l) => l.row)
        .map(async (l) => {
          const v = views.get(l.key);
          const r = v ? await measure(v) : null;
          return {
            key: l.key,
            at: l.at,
            mid: r ? r.y - top + r.height / 2 : 0,
          };
        }),
    );
    if (live.carry !== c) return;
    spots = measured;
    aim();
    stop();
    frame = requestAnimationFrame(tick);
  }

  function follow(pageX: number, pageY: number) {
    if (dropping) return;
    finger = { x: pageX, y: pageY };
    ghost.to(pageX - origin.x, pageY - origin.y);
    aim();
  }

  function end() {
    live.carry = null;
    spots = null;
    dropping = false;
    sets.carry(null);
    setHover(null);
  }

  async function finish(dropped: boolean) {
    stop();
    const { carry: c, hover: h, now: n } = live;
    if (!c || !dropped || !h) {
      ghost.lift(false);
      return end();
    }
    // Let go over the list: it glides into its gap, then becomes what was dropped.
    dropping = true;
    const slot = views.get('carry');
    const r = slot && !live.reduce ? await measure(slot) : null;
    if (r) {
      ghost.lift(false);
      ghost.to(r.x - origin.x, r.y - origin.y + r.height / 2, 'glide');
      await new Promise((done) => setTimeout(done, GLIDE_MS));
    }
    end();
    sets.open(false);
    haptic.act();
    sets.draft(newDraft(c.kind, h.at, n));
    reveal();
  }

  /** After a card moves to its new place (or first appears), the list follows it if it's out of sight. */
  function reveal() {
    setTimeout(async () => {
      const v = views.get('draft');
      if (!v || !scroll) return;
      const [r, sv] = await Promise.all([measure(v), measure(scroll)]);
      const by =
        r.y + r.height > sv.y + sv.height
          ? Math.min(r.y + r.height - (sv.y + sv.height) + 12, r.y - sv.y - 8)
          : r.y < sv.y
            ? r.y - sv.y - 8
            : 0;
      if (by)
        scroll.scrollTo({
          y: Math.max(0, scrollY + by),
          animated: !live.reduce,
        });
    }, 320);
  }

  return {
    sync: (l: Omit<Live, 'hover'>) => {
      live = { ...l, hover: live.hover };
    },
    start,
    follow,
    finish,
    stop,
    setOrder: (o: LineSpot[]) => {
      order = o;
    },
    refFor: (key: string) => (v: Box | null) => {
      if (v) views.set(key, v);
      else views.delete(key);
    },
    save: () => {
      const d = live.draft;
      if (!d) return;
      saveDraft(d);
      haptic.logged();
      sets.draft(null);
    },
    reveal,
    setScroll: (v: ComponentRef<typeof ScrollView> | null) => {
      scroll = v;
    },
    setBox: (v: Box | null) => {
      box = v;
    },
    onScroll: (y: number) => {
      scrollY = y;
    },
    onContent: (h: number) => {
      sizes.content = h;
    },
    onFrame: (h: number) => {
      sizes.frame = h;
    },
    setGhost: (g: GhostMover) => {
      ghost = g;
    },
  };
}

/** The carrying, shared by the corner, the floating chip and the day's list. */
export function useAdding(day: number, now: number) {
  const reduce = useReduceMotion();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [carry, setCarry] = useState<Carry | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [open, setOpen] = useState(false);
  const [holding, setHolding] = useState(false);
  // A new day starts with nothing carried or half-added.
  const [forDay, setForDay] = useState(day);
  if (forDay !== day) {
    setForDay(day);
    setDraft(null);
    setCarry(null);
    setHover(null);
    setOpen(false);
  }
  const [k] = useState(() =>
    carrier({
      carry: setCarry,
      hover: setHover,
      draft: setDraft,
      open: setOpen,
    }),
  );
  useEffect(() => k.sync({ carry, draft, day, now, reduce }), [k, carry, draft, day, now, reduce]);
  useEffect(() => k.stop, [k]);

  const lines: Lines = useMemo(
    () => ({
      carry: carry && hover ? { slot: hover.slot, kind: carry.kind, at: hover.at } : null,
    }),
    [carry, hover],
  );

  const adding: Adding = useMemo(
    () => ({
      lines,
      draft,
      setDraft: (d: Draft) => {
        setDraft(d);
        k.reveal();
      },
      save: k.save,
      discard: () => {
        haptic.undo();
        setDraft(null);
      },
      hold: setHolding,
      setOrder: k.setOrder,
      refFor: k.refFor,
      begin: (d: Draft) => {
        haptic.act();
        setOpen(false);
        setDraft(d);
        k.reveal();
      },
      busy: !!carry,
    }),
    [lines, draft, k, carry],
  );

  return {
    adding,
    carry,
    hover,
    draft,
    open,
    setOpen,
    /** The list holds still: something is carried, or held in it. */
    still: !!carry || holding,
    start: k.start,
    follow: k.follow,
    finish: k.finish,
    setScroll: k.setScroll,
    setBox: k.setBox,
    onScroll: k.onScroll,
    onContent: k.onContent,
    onFrame: k.onFrame,
    setGhost: k.setGhost,
  };
}

export type AddingState = ReturnType<typeof useAdding>;

/** How far up the list's last rows need to clear the corner's +. */
export const CORNER_CLEARANCE = 88;

/**
 * The + in the day's corner. Tapped, it unfolds upward into the four chips, and rolls to a close mark. While a sleep
 * is being added (its card has Save and Discard) it steps away.
 */
export function AddCorner({ s, day, now }: { s: AddingState; day: number; now: number }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const on = solid(c, c.ink);
  if (s.draft) return null;
  // A chip tapped puts its card in: at noon on a past day, or now on today.
  const tapAt = now < addDays(day, 1) ? now : day + 12 * HOUR;
  const toggle = () => {
    haptic.select();
    s.setOpen(!s.open);
  };
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        right: 20,
        bottom: Math.max(16, insets.bottom),
        alignItems: 'flex-end',
        gap: 10,
      }}
    >
      {/* Unfold lays its content out on its own, so it's given the panel's width. */}
      <View style={{ width: 196 }}>
        <Unfold open={s.open}>
          <View
            style={{
              padding: 8,
              gap: 6,
              borderRadius: TILE,
              backgroundColor: c.paper,
              borderWidth: 1,
              borderColor: c.hairline,
              marginBottom: 2,
            }}
          >
            <Text
              variant="footnote"
              weight={600}
              tone="secondary"
              style={{
                paddingHorizontal: 6,
                paddingTop: 2,
                paddingBottom: 2,
              }}
            >
              Drag onto the day, or tap
            </Text>
            {KINDS.map((k) => (
              <Chip key={k.kind} {...k} s={s} onTap={() => s.adding.begin(newDraft(k.kind, tapAt, now))} />
            ))}
          </View>
        </Unfold>
      </View>
      <Press
        give="scale"
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={s.open ? 'Close' : 'Add something that was missed'}
        accessibilityState={{ expanded: s.open }}
        fill={{ rest: on.fill, pressed: pressedSolid(c, c.ink) }}
        style={{
          width: 56,
          height: 56,
          borderRadius: 28,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: on.fill,
          shadowOpacity: c.night ? 0 : 0.18,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
          elevation: 5,
        }}
      >
        <Roll
          index={s.open ? 1 : 0}
          items={[
            <Icon key="plus" name="plus" role="solo" text="title3" color={on.ink} />,
            <Icon key="close" name="close" role="solo" text="title3" color={on.ink} />,
          ]}
        />
      </Press>
    </View>
  );
}

function chipColor(c: ReturnType<typeof usePalette>, kind: AddKind) {
  // Only bottle and diaper have a color (the ui skill): sleep and nursing are ink on wash.
  if (kind === 'bottle') return { fill: tint(c.heather), ink: c.heather };
  if (kind === 'diaper') return { fill: tint(c.iris), ink: c.iris };
  return { fill: c.wash, ink: c.ink };
}

/** A chip: a tap puts its card in; carried more than a few points, it comes off and follows the finger. */
function Chip({
  kind,
  title,
  glyph,
  s,
  onTap,
}: {
  kind: AddKind;
  title: string;
  glyph: Glyph;
  s: AddingState;
  onTap: () => void;
}) {
  const c = usePalette();
  const col = chipColor(c, kind);
  const t = useRef({ x: 0, y: 0, carrying: false });
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minHeight: 48,
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: col.fill,
        opacity: s.carry?.kind === kind ? 0.4 : 1,
      }}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`Add ${title.toLowerCase()}`}
      accessibilityHint="Drag onto the day to put it at a time, or tap to add it"
      onAccessibilityTap={onTap}
      onStartShouldSetResponder={() => true}
      onResponderTerminationRequest={() => !t.current.carrying}
      onResponderGrant={(e) => {
        t.current = {
          x: e.nativeEvent.pageX,
          y: e.nativeEvent.pageY,
          carrying: false,
        };
      }}
      onResponderMove={(e) => {
        const { pageX, pageY } = e.nativeEvent;
        if (!t.current.carrying) {
          if (Math.hypot(pageX - t.current.x, pageY - t.current.y) < 8) return;
          t.current.carrying = true;
          void s.start({ kind }, pageX, pageY);
          return;
        }
        s.follow(pageX, pageY);
      }}
      onResponderRelease={() => {
        if (t.current.carrying) void s.finish(true);
        else {
          haptic.select();
          onTap();
        }
      }}
      onResponderTerminate={() => t.current.carrying && void s.finish(false)}
    >
      <Icon name={glyph} role="solo" text="body" color={col.ink} filled={kind === 'sleep'} />
      <Text variant="subheadline" weight={600} color={col.ink}>
        {title}
      </Text>
    </View>
  );
}

/**
 * The chip under the finger while it's carried: what it is, and once it's over the list, the time it would get. It
 * eases after the finger rather than sticking to it, lifts off as it's picked up, and glides into its gap when let go.
 */
export function Ghost({ s, day }: { s: AddingState; day: number }) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const gx = useSharedValue(0);
  const gy = useSharedValue(0);
  const lift = useSharedValue(0);
  const { setGhost } = s;
  useEffect(() => {
    setGhost({
      to: (x, y, how) => {
        // Picked up, it starts where the finger is; after that it eases after it.
        if (reduce || how === 'snap') {
          gx.set(x);
          gy.set(y);
        } else {
          gx.set(withSpring(x, SPRINGS.carry));
          gy.set(withSpring(y, how === 'glide' ? SPRINGS.row : SPRINGS.carry));
        }
      },
      lift: (up) => lift.set(reduce ? (up ? 1 : 0) : withSpring(up ? 1 : 0, up ? SPRINGS.release : SPRINGS.carry)),
    });
  }, [setGhost, gx, gy, lift, reduce]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: gx.value - LIFT.x * lift.value },
      {
        translateY: gy.value - LIFT.y * lift.value - 22 * (1 - lift.value),
      },
      { scale: 0.92 + 0.08 * lift.value },
    ],
    shadowOpacity: 0.2 * lift.value,
  }));
  if (!s.carry) return null;
  const k = KINDS.find((x) => x.kind === s.carry!.kind)!;
  const col = chipColor(c, k.kind);
  const at = s.hover?.at;
  return (
    <Reanimated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: 0,
          top: 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          minHeight: 44,
          paddingLeft: 6,
          paddingRight: 14,
          borderRadius: 22,
          backgroundColor: c.paper,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        },
        style,
      ]}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: col.fill,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={k.glyph} role="solo" text="subheadline" color={col.ink} filled={k.kind === 'sleep'} />
      </View>
      <Text variant="subheadline" weight={600} figures>
        {at !== undefined ? `${k.title} · ${time(at)}${at < day ? ' yesterday' : ''}` : k.title}
      </Text>
    </Reanimated.View>
  );
}
