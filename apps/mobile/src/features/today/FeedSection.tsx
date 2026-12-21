// Feeding: nursing on either side, or a bottle.
// Idle, it offers the side to start on. While nursing, each side
// keeps its own clock in a tile: tap a side to switch to it, the running one to pause.
// Starting and finishing a feed move the block from one row of tiles to the other on the belt (FeedBlock).
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { PixelRatio, Pressable, View } from 'react-native';
import Reanimated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { contentsTitle } from '../../data/describe';
import { clock, duration, time } from '../../data/format';
import { bottleUseBy } from '../../data/milk';
import { elapsed, lastSide, leftOffSide, other, runningSide, sideName, sideSeconds } from '../../data/model';
import type { Feeding } from '../../data/settings';
import { volume } from '../../data/units';
import type { EventEntry, FeedEntry, Side } from '../../data/schema';
import { useTip } from '../../data/tips';
import * as Tracker from '../../data/tracker';
import { BELT_GAP, type BeltSpec, beltWidths, edge, Moving, useBelt } from '../../ui/belt';
import { SectionHead, TrashButton, useNow, HeadButton } from '../../ui/components';
import { CountdownRing, UNDO_MS } from '../../ui/countdown';
import { haptic } from '../../ui/haptics';
import { over, tint } from '../../ui/palette';
import {
  Icon,
  sideColor,
  SIZES,
  solid,
  Text,
  TILE,
  TILE_H,
  usePalette,
  useReduceMotion,
  type Glyph,
  SPACE,
} from '../../ui/theme';
import type { Palette } from '../../ui/palette';
import { feedSince } from './Sections';
import { TimerFace } from './TimerFace';
import { EarlierPanel, StartedRuler, type Pick } from './Unfolds';
import { Box, FoldGlyph, JoinedTo, Roll, UnderPanel, useHold, useLinger, type Surface } from '../../ui/unfold';
import { confirm } from '../../ui/confirm';

type Props = {
  feed: FeedEntry | undefined;
  lastFeed: FeedEntry | undefined;
  lastBottle: EventEntry | undefined;
  runningBottle: EventEntry | undefined;
  /** When the next feed is due, while this phone's feed reminder is on. */
  dueAt: number | null;
  /** How the baby has been fed lately (recentFeeding): bottles only makes Bottle the big tap. */
  feeding: Feeding;
};

/** The Feed heading (while nursing: Discard, then the time so far) over the feed block (Left, Right, Done). */
export function FeedSection(p: Props) {
  // Once, after a feed's start was moved back in the editor: how holding does it.
  const tip = useTip('feed');
  // Each second while nursing, for the time in all under the heading.
  const now = useNow(p.feed ? 1000 : 30_000);
  const since = feedSince({
    lastFeed: p.lastFeed,
    lastBottle: p.lastBottle,
    running: p.feed ?? p.runningBottle,
    dueAt: p.dueAt,
    now,
  });
  // The feed just finished here with Done: for a few seconds the row stays, its Done tile turned to Keep feeding.
  const [picking, setPicking] = useState<string | null>(null);
  if (picking && (p.feed || p.lastFeed?.id !== picking)) setPicking(null);
  const keepLeft = useSharedValue(1);
  const reduce = useReduceMotion();
  useEffect(() => {
    if (!picking) return;
    keepLeft.set(1);
    if (!reduce) keepLeft.set(withTiming(0, { duration: KEEP_MS, easing: Easing.linear }));
    const t = setTimeout(() => setPicking(null), KEEP_MS);
    return () => clearTimeout(t);
    // oxlint-disable-next-line react/exhaustive-deps
  }, [picking]);
  if (!p.feed && p.runningBottle) {
    const bottle = p.runningBottle;
    const discardBottle = () =>
      confirm({
        title: 'Discard this bottle?',
        message: 'It won’t be saved.',
        action: 'Discard bottle',
        onConfirm: () => Tracker.discardBottle(),
      });
    return (
      <View>
        <SectionHead title="Feeding" sub={since.line} since={null} mark={since.mark} inline>
          <RunningActions
            onDone={() => router.push({ pathname: '/event', params: { id: bottle.id } })}
            doneHint="Stops the timer and asks how much was fed"
            onDiscard={discardBottle}
            discardLabel="Discard bottle"
          />
        </SectionHead>
        <BottleTile bottle={bottle} />
      </View>
    );
  }
  // How long since the last feed, and when and what it was; while one runs, how long it has gone so far.
  const discard = () =>
    confirm({
      title: 'Discard this feed?',
      message: 'It won’t be saved.',
      action: 'Discard feed',
      onConfirm: () => Tracker.discardActiveFeed(),
    });
  return (
    <View>
      {/* A feed just finished, here or on the other phone: the check lands in front of "Last fed at". */}
      <SectionHead
        title={p.feed ? 'Feeding' : 'Feed'}
        mark={since.mark}
        sub={tip.line ?? since.line}
        since={tip.line ? null : since.since}
        saved={p.feed ? null : (p.lastFeed?.id ?? null)}
        inline
        beside={p.feed && <TrashButton onPress={discard} label="Discard feed" />}
      />
      <FeedBlock
        feed={p.feed}
        lastFeed={p.lastFeed}
        lastBottle={p.lastBottle}
        feeding={p.feeding}
        onHeld={tip.hide}
        onDone={() => {
          const id = p.feed?.id ?? null;
          Tracker.finish();
          haptic.logged();
          setPicking(id);
        }}
        onDiscard={discard}
        keep={!p.feed && picking !== null && p.lastFeed?.id === picking ? p.lastFeed : null}
        keepLeft={keepLeft}
      />
    </View>
  );
}

/** Done and Discard, on the Feed heading's row while a bottle is timed (nursing has Done in its row). */
function RunningActions(p: { onDone: () => void; doneHint: string; onDiscard: () => void; discardLabel: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: SPACE.near }}>
      <HeadButton title="Done" glyph="check" solid onPress={p.onDone} hint={p.doneHint} />
      <TrashButton onPress={p.onDiscard} label={p.discardLabel} />
    </View>
  );
}

/** How long the row stays after Done, its Done tile turned to Keep feeding: as long as any Undo. */
const KEEP_MS = UNDO_MS;

function start(side: Side) {
  Tracker.tap(side);
  haptic.act();
}

// MARK: The feed block
//
// Idle, the block is three tiles: Start (the side up next, big and solid), the other side and Bottle. Nursing, it is
// a tile per side, each with its own clock; the running one is solid. Starting and finishing a feed ride the belt
// (src/ui/belt.tsx), like Diaper's row: the side tiles come in from the left and go back out to the left, the idle
// tiles go out to the right and come back from the right. Switching sides or pausing just moves the solid fill to
// the tile now running.

// Idle and nursing are one height, the big tap tiles', so starting or finishing a feed never moves anything under it.
const SIDES: Side[] = ['left', 'right'];

type Mode = 'idle' | 'active';
type FeedTile =
  /** first: no timed feed yet, so the tile says what it does (Start nursing) and which side it begins on. */
  | { key: string; kind: 'start'; side: Side; line: string; first?: boolean }
  | { key: string; kind: 'other'; side: Side }
  | { key: string; kind: 'bottle'; big?: boolean; line?: string }
  | { key: string; kind: 'nurse'; side: Side }
  | { key: string; kind: 'side'; side: Side; running: boolean; seconds: number }
  /** The third tile while nursing, as on the Lock Screen: Done, then for a few seconds after it Keep feeding. */
  | { key: string; kind: 'done'; kept: boolean; left?: SharedValue<number> };

const heightOf = (_m: Mode) => TILE_H;

/**
 * The idle row: each side keeps its place, Left's tile left of Right's, so Start Right sits right of the small Left.
 * How the baby has been fed lately (recentFeeding) shapes it: only bottles make Bottle the big tap, with the last
 * bottle under it and a small Nurse that starts the side up next; nursing only (as the parent said) drops Bottle.
 */
function idleTiles(next: Side, line: string, feeding: Feeding, bottleLine: string, first = false): FeedTile[] {
  if (feeding === 'bottles')
    return [
      { key: 'bottle', kind: 'bottle', big: true, line: bottleLine },
      { key: `nurse-${next}`, kind: 'nurse', side: next },
    ];
  const sides: FeedTile[] = SIDES.map((s) =>
    s === next
      ? { key: `start-${s}`, kind: 'start', side: s, line, first }
      : { key: `other-${s}`, kind: 'other', side: s },
  );
  return feeding === 'nursing' ? sides : [...sides, { key: 'bottle', kind: 'bottle' }];
}
const activeTiles = (feed: FeedEntry, now: number, kept = false, left?: SharedValue<number>): FeedTile[] => {
  const running = runningSide(feed);
  return [
    ...SIDES.map((s): FeedTile => ({
      key: `side-${s}`,
      kind: 'side',
      side: s,
      running: running === s,
      seconds: sideSeconds(feed, s, now),
    })),
    { key: 'done', kind: 'done', kept, left },
  ];
};
// Done is a little narrower than the sides, which keep room for a clock past ten minutes ("12:34").
const weightOf = (t: FeedTile) =>
  t.kind === 'start' || (t.kind === 'bottle' && t.big) ? 2.2 : t.kind === 'done' ? 0.9 : 1;

type Move = { spec: BeltSpec; tiles: FeedTile[]; to: Mode };

function FeedBlock({
  feed,
  lastFeed,
  lastBottle,
  feeding,
  onHeld,
  onDone,
  onDiscard,
  keep,
  keepLeft,
}: {
  feed: FeedEntry | undefined;
  lastFeed: FeedEntry | undefined;
  lastBottle: EventEntry | undefined;
  feeding: Feeding;
  onHeld: () => void;
  onDone: () => void;
  onDiscard: () => void;
  /** The feed just finished here: for a few seconds the row stays, with Keep feeding where Done was. */
  keep: FeedEntry | null;
  keepLeft: SharedValue<number>;
}) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const now = useNow(1000);
  const mode: Mode = feed || keep ? 'active' : 'idle';
  // When Keep feeding goes, Bottle slides in under the same thumb: a late tap on it does nothing for a moment.
  const keptUntil = useRef(0);
  useEffect(() => {
    if (keep) return () => void (keptUntil.current = Date.now() + 1500);
  }, [keep]);
  // Under the big Bottle: what the last one was, which its sheet starts from.
  const bottleLine = lastBottleLine(lastBottle);
  // The idle row, held while a feed runs: the block leaves from it and comes back to it.
  const suggested = Tracker.suggested();
  const [next, setNext] = useState(suggested);
  if (!feed && next !== suggested) setNext(suggested);
  const leftOff = !!lastFeed && lastSide(lastFeed) === next;
  // Picked after the last feed, against where it left off.
  const picked = !!lastFeed?.nextSide && lastFeed.nextSide !== leftOffSide(lastFeed);
  // No timed feed yet (none at all, or Welcome's last feed, logged with when alone): sides mean nothing so far.
  const first = !lastFeed || !lastFeed.segments.length;
  const line = first
    ? `${sideName(next)} side to begin`
    : picked
      ? 'Picked after last feed'
      : leftOff
        ? 'Where you left off'
        : `Only ${sideName(other(next)).toLowerCase()} last time`;

  const [width, setWidth] = useState(0);
  // The tile that's been held open, with its half unfolded under the row. Starting or finishing a feed folds it.
  // The half held open, and when it opened (an earlier half's ruler counts back from then).
  const [opened, setOpened] = useState<{
    key: string;
    side: Side;
    mode: Mode;
    end: number;
  } | null>(null);
  const [back, setBack] = useState(5);
  if (opened && opened.mode !== mode) setOpened(null);
  // A touch that may become a hold: which tile, and how far it has grown its half under the finger.
  const [pressing, setPressing] = useState<string | null>(null);
  const growth = useSharedValue(0);
  const [shown, setShown] = useState<Mode>(mode);
  const [move, setMove] = useState<Move | null>(null);
  const { layout, heightStyle, run } = useBelt(!!move);
  // The feed on the tiles, kept so they can still show it while they go out after Done or Discard.
  const showing = feed ?? keep ?? undefined;
  const kept = !feed && !!keep;
  const [held, setHeld] = useState<{ feed: FeedEntry; now: number; kept: boolean } | null>(
    showing ? { feed: showing, now, kept } : null,
  );
  if (showing && (held?.feed !== showing || held.now !== now || held.kept !== kept))
    setHeld({ feed: showing, now, kept });

  // Nothing to move yet, or Reduce Motion: the block just changes.
  if (mode !== shown && !move && (reduce || !width)) setShown(mode);

  useEffect(() => {
    if (mode === shown || move || reduce || !width || !held) return;
    const from =
      shown === 'idle'
        ? idleTiles(next, line, feeding, bottleLine, first)
        : activeTiles(held.feed, held.now, held.kept, keepLeft);
    const into =
      mode === 'idle'
        ? idleTiles(next, line, feeding, bottleLine, first)
        : activeTiles(held.feed, held.now, held.kept, keepLeft);
    const wFrom = beltWidths(from.map(weightOf), width);
    const wTo = beltWidths(into.map(weightOf), width);
    const leaving = from.map((t, i) => ({
      t: { ...t, key: `out-${t.key}` },
      w: wFrom[i],
      h: heightOf(shown),
      arriving: -1,
    }));
    const arriving = into.map((t, i) => ({
      t: { ...t, key: `in-${t.key}` },
      w: wTo[i],
      h: heightOf(mode),
      arriving: i,
    }));
    // Starting runs the belt right (the sides come in from the left); finishing runs it left.
    const forward = mode === 'idle';
    const order = forward ? [...leaving, ...arriving] : [...arriving, ...leaving];
    const spec: BeltSpec = {
      width,
      forward,
      slots: order.map((o) => ({ w: o.w, h: o.h, arriving: o.arriving })),
      hFrom: heightOf(shown),
      hTo: heightOf(mode),
    };
    const to = mode;
    // oxlint-disable-next-line react/set-state-in-effect -- the move starts when the feed starts or stops, wherever that came from
    setMove({ spec, tiles: order.map((o) => o.t), to });
    run(spec, () => {
      setShown(to);
      setMove(null);
    });
    // The belt's functions keep their identity across renders, and the tiles are read as they are when it starts.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [mode, shown, move, reduce, width]);

  const startOther = () => {
    if (first) return start(other(next));
    // Starting off the suggested side is allowed, but asked about, since the sides take turns leading.
    confirm({
      title: `Start on ${sideName(other(next))}?`,
      message: picked
        ? `${sideName(next)} was picked after the last feed.`
        : `The last feed finished on ${sideName(next)}, so ${sideName(next)} is up next.`,
      other: { text: `Start ${sideName(next)}`, onPress: () => start(next) },
      action: `Start ${sideName(other(next))}`,
      destructive: false,
      onConfirm: () => start(other(next)),
    });
  };

  // At rest, the row the block is showing; until the belt picks up a change, that's still the row before it.
  const shownFeed = showing ? { feed: showing, now, kept } : held;
  const tiles =
    !move && width
      ? shown === 'active' && shownFeed
        ? activeTiles(shownFeed.feed, shownFeed.now, shownFeed.kept, keepLeft)
        : idleTiles(next, line, feeding, bottleLine, first)
      : [];
  const ws = beltWidths(tiles.map(weightOf), width);
  const h = heightOf(shown);

  const press = (t: FeedTile) => {
    // With a half open, any tap on the row only folds it: the half's own button is what does anything.
    if (opened) return setOpened(null);
    if (t.kind === 'done') {
      if (!t.kept) return onDone();
      if (keep) Tracker.keepFeeding(keep.id);
      return haptic.undo();
    }
    if (t.kind === 'bottle' && Date.now() < keptUntil.current) return;
    if (t.kind === 'start') start(t.side);
    else if (t.kind === 'other') startOther();
    else if (t.kind === 'side' || t.kind === 'nurse') start(t.side);
    else router.push({ pathname: '/event', params: { kind: 'bottle' } });
  };
  const a11y = (t: FeedTile) => {
    if (t.kind === 'done')
      return t.kept
        ? { accessibilityLabel: 'Keep feeding', accessibilityHint: 'Done was a mistake: the feed keeps going' }
        : {
            accessibilityLabel: 'Done',
            accessibilityHint: `Saves the feed${feed ? `, started ${time(feed.at)}` : ''}. Touch and hold to discard it`,
          };
    if (t.kind === 'start')
      return {
        accessibilityLabel: t.first
          ? `Start nursing, ${sideName(t.side).toLowerCase()} side`
          : `Start ${sideName(t.side).toLowerCase()} side`,
        accessibilityHint: first
          ? 'Either side is fine to begin'
          : leftOff
            ? 'Suggested: the last feed finished on this side'
            : 'Suggested: the last feed used only the other side',
      };
    if (t.kind === 'other')
      return {
        accessibilityLabel: `Start ${sideName(t.side).toLowerCase()} side instead`,
        accessibilityHint: !first ? `Asks first, since ${sideName(next).toLowerCase()} is up next` : undefined,
      };
    if (t.kind === 'nurse')
      return {
        accessibilityLabel: `Nurse, starting ${sideName(t.side).toLowerCase()}`,
        accessibilityHint: !first ? `${sideName(t.side)} is up next` : undefined,
      };
    if (t.kind === 'side')
      return {
        accessibilityLabel: `${sideName(t.side)} side`,
        accessibilityValue: {
          text: t.running ? `Running, ${duration(t.seconds)}` : duration(t.seconds),
        },
        accessibilityHint: t.running ? 'Pauses the timer' : 'Switches to this side',
      };
    return {
      accessibilityLabel: 'Log a bottle',
      accessibilityHint: 'Opens a sheet to pick the contents and amount',
    };
  };

  // What's joined to its half, kept while the half folds away.
  const joined = useLinger(opened);
  const heldIndex = tiles.findIndex((t) => t.key === (joined?.key ?? pressing));
  const heldTile = heldIndex < 0 ? null : tiles[heldIndex];
  const look = heldTile ? tileLook(c, heldTile) : { fill: c.wash, ink: c.ink };
  const leftOf = (i: number) => ws.slice(0, i).reduce((n, w) => n + w + BELT_GAP, 0);
  return (
    <View>
      <Reanimated.View style={[{ height: h }, heightStyle]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {tiles.map((t, i) => (
          <HeldTile
            key={t.key}
            tile={t}
            open={opened?.key === t.key}
            growth={t.key === (joined?.key ?? pressing) ? growth : null}
            charging={!opened && !move && !kept}
            onPressing={(on) => setPressing(on ? t.key : null)}
            a11y={a11y(t)}
            onPress={() => press(t)}
            onHold={() => {
              if (t.kind === 'done') {
                if (!t.kept) onDiscard();
                return;
              }
              if (t.kind === 'bottle' || kept) return;
              onHeld();
              setBack(5);
              setOpened((o) => (o?.key === t.key ? null : { key: t.key, side: t.side, mode, end: Date.now() }));
            }}
            left={leftOf(i)}
            width={ws[i]}
            last={i === ws.length - 1}
            height={h}
          />
        ))}
        {move?.tiles.map((t, i) => (
          <Moving key={t.key} index={i} layout={layout} spec={move.spec}>
            <FeedFace tile={t} height={move.spec.slots[i].h} night={c.night} />
          </Moving>
        ))}
      </Reanimated.View>
      <UnderPanel
        open={!!opened && !move}
        pressed={!!pressing && !opened}
        growth={growth}
        fill={look.fill}
        left={heldIndex < 0 ? 0 : leftOf(heldIndex)}
        width={heldIndex < 0 ? 0 : ws[heldIndex]}
        row={width}
      >
        {heldTile &&
          joined?.mode === mode &&
          (feed ? (
            <SideHalf feed={feed} side={joined.side} surface={look} pick={{ end: joined.end, back, setBack }} />
          ) : (
            <EarlierPanel
              surface={look}
              label="Started earlier"
              button={(at) => `Start ${sideName(joined.side).toLowerCase()} at ${at}`}
              run={(at) => Tracker.start(joined.side, at)}
              pick={{ end: joined.end, back, setBack }}
            />
          ))}
      </UnderPanel>
    </View>
  );
}

/** The last bottle, as the big Bottle tile says it: "Last 120 mL of formula". */
function lastBottleLine(b: EventEntry | undefined) {
  if (!b || b.amountML === null) return '';
  return `Last ${volume(b.amountML)}${b.contents ? ` of ${contentsTitle(b.contents).toLowerCase()}` : ''}`;
}

/** How many minutes back a side's start (or a switch to it) can go from `from`: at least one; no limit for the first. */
function mostBack(feed: FeedEntry, side: Side, from: number) {
  const floor = Tracker.earliestFor(feed, side);
  return floor === null ? undefined : Math.max(1, Math.floor((from - floor) / 60_000));
}

/**
 * A side's half while feeding, about that side's own start. A side that has had a turn: when its latest turn started,
 * on the ruler (the feed's first turn is the feed's start; a later one is when it was switched to, and the turn before
 * gives up or gets back those minutes). A side that hasn't: switch to it a little earlier.
 */
function SideHalf({ feed, side, surface, pick }: { feed: FeedEntry; side: Side; surface: Surface; pick: Pick }) {
  const t = Tracker.turnOf(feed, side);
  const max = mostBack(feed, side, t ? t.turn.start : pick.end);
  if (t)
    return (
      <StartedRuler
        key={`${side}-${t.i}`}
        at={t.turn.start}
        earlier={t.i === 0 ? 'Started earlier' : `Switched to ${sideName(side).toLowerCase()} earlier`}
        max={max}
        onMove={(at) => Tracker.moveSideStart(side, at)}
        surface={surface}
      />
    );
  return (
    <EarlierPanel
      surface={surface}
      label="Switched earlier"
      max={max}
      button={(at) => `Switch to ${sideName(side).toLowerCase()} at ${at}`}
      run={(at) => Tracker.switchAt(side, at)}
      pick={pick}
    />
  );
}

/** A side tile's fill and the ink on it: solid for Start and the running side, otherwise its tint. */
function tileLook(c: Palette, t: FeedTile): Surface {
  if (t.kind === 'bottle') return t.big ? solid(c, c.heather) : { fill: tint(c.heather), ink: c.heather };
  if (t.kind === 'nurse') return { fill: tint(sideColor(c, t.side)), ink: sideColor(c, t.side) };
  if (t.kind === 'done') return solid(c, c.ink);
  const color = sideColor(c, t.side);
  return t.kind === 'start' || (t.kind === 'side' && t.running) ? solid(c, color) : { fill: tint(color), ink: color };
}

/**
 * A tile of the feed row. Held, it settles under the finger and opens its half under the row (the block decides), and
 * its play or pause glyph rolls to a fold chevron: tapping it (or any tile) now folds the half away.
 */
function HeldTile(p: {
  tile: FeedTile;
  open: boolean;
  growth: SharedValue<number> | null;
  charging: boolean;
  onPressing: (on: boolean) => void;
  a11y: object;
  onPress: () => void;
  onHold: () => void;
  left: number;
  width: number;
  /** The row's last tile: held to the row's right edge. */
  last?: boolean;
  height: number;
}) {
  const c = usePalette();
  // Done's hold is Discard, asked in an alert: no half unfolds under it.
  const holdable = p.tile.kind !== 'bottle' && p.tile.kind !== 'done';
  const discardable = p.tile.kind === 'done' && !p.tile.kept;
  const hold = useHold(p.onHold, {
    charging: holdable && p.charging,
    onPressIn: () => p.onPressing(true),
    onPressOut: () => p.onPressing(false),
  });
  const label = p.tile.kind === 'side' ? 'Change when it started' : 'Start it earlier';
  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        left: PixelRatio.roundToNearestPixel(p.left),
        height: p.height,
        ...edge(p),
      }}
    >
      <Pressable
        accessibilityRole="button"
        {...p.a11y}
        {...(holdable ? hold : {})}
        {...(p.open
          ? {
              accessibilityHint: 'Done: does what the button below says, or folds it away once saved',
            }
          : {})}
        accessibilityState={holdable ? { expanded: p.open } : undefined}
        accessibilityActions={holdable ? [{ name: 'longpress', label: p.open ? 'Fold it away' : label }] : undefined}
        onAccessibilityAction={holdable ? p.onHold : undefined}
        onPress={p.onPress}
        // Only a Done tile sets its own long press (Discard): an explicit undefined here would wipe out the hold's.
        {...(discardable
          ? {
              onLongPress: p.onHold,
              accessibilityActions: [{ name: 'longpress', label: 'Discard feed' }],
              onAccessibilityAction: p.onHold,
            }
          : {})}
        style={{ flex: 1 }}
      >
        <JoinedTo growth={p.growth}>
          <FeedFace tile={p.tile} height={p.height} night={c.night} open={p.open} />
        </JoinedTo>
      </Pressable>
    </View>
  );
}

/** A tile's face, the same at rest and on the belt. */
function FeedFace({
  tile: t,
  height,
  night,
  open = false,
}: {
  tile: FeedTile;
  height: number;
  night: boolean;
  open?: boolean;
}) {
  const c = usePalette();
  const box = {
    flex: 1,
    height,
    borderRadius: TILE,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: SPACE.part,
  };
  if (t.kind === 'done') {
    // Solid ink, the main tap's look for an action (Midnight's solid() keeps it from lighting a dark room).
    const { fill, ink } = solid(c, c.ink);
    return (
      <Box style={[box, { backgroundColor: fill }]}>
        {t.kept && t.left ? (
          <CountdownRing left={t.left} ink={ink} track={over(ink, 0.3, fill)} />
        ) : (
          <Icon name="check" role="solo" text="subheadline" color={ink} />
        )}
        <Text
          variant="subheadline"
          weight={600}
          color={ink}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          {t.kept ? 'Keep feeding' : 'Done'}
        </Text>
      </Box>
    );
  }
  if (t.kind === 'bottle' && t.big) {
    const { fill, ink } = solid(c, c.heather);
    return (
      <Box
        style={[
          box,
          { backgroundColor: fill, borderWidth: night ? 1.5 : 0, borderColor: c.heather },
          { flexDirection: 'row', justifyContent: 'flex-start', gap: SPACE.near, paddingHorizontal: SPACE.group },
        ]}
      >
        <Icon name="bottle" role="lead" color={ink} />
        <View style={{ flexShrink: 1 }}>
          <Text variant="title3" weight={600} color={ink} numberOfLines={1}>
            Bottle
          </Text>
          {!!t.line && (
            <Text
              variant="footnote"
              color={night ? c.ink : c.paper}
              style={{ opacity: night ? 1 : 0.8 }}
              numberOfLines={1}
            >
              {t.line}
            </Text>
          )}
        </View>
      </Box>
    );
  }
  if (t.kind === 'bottle')
    return (
      <Box style={[box, { backgroundColor: tint(c.heather) }]}>
        <Icon name="bottle" role="solo" text="subheadline" color={c.heather} />
        <Text variant="subheadline">Bottle</Text>
      </Box>
    );
  const color = sideColor(c, t.side);
  const { fill, ink } = solid(c, color);
  if (t.kind === 'nurse')
    return (
      <Box style={[box, { backgroundColor: tint(color) }]}>
        <Glyphs names={['play', 'fold']} index={open ? 1 : 0} role="solo" text="subheadline" color={color} />
        <Text variant="subheadline">Nurse</Text>
      </Box>
    );
  // At Midnight both sides are tints, so the solid one also gets an outline.
  const solidBox = { backgroundColor: fill, borderWidth: night ? 1.5 : 0, borderColor: color };
  if (t.kind === 'other')
    return (
      <Box style={[box, { backgroundColor: tint(color) }]}>
        <Glyphs names={['play', 'fold']} index={open ? 1 : 0} role="solo" text="subheadline" color={color} />
        <Text variant="subheadline">{sideName(t.side)}</Text>
      </Box>
    );
  if (t.kind === 'start')
    return (
      <Box
        style={[
          box,
          solidBox,
          {
            flexDirection: 'row',
            justifyContent: 'flex-start',
            gap: SPACE.near,
            paddingHorizontal: SPACE.group,
          },
        ]}
      >
        <Glyphs names={['play', 'fold']} index={open ? 1 : 0} role="lead" color={ink} />
        <View style={{ flexShrink: 1 }}>
          <Text variant="title3" weight={600} color={ink} numberOfLines={1}>
            {t.first ? 'Start nursing' : `Start ${sideName(t.side)}`}
          </Text>
          {!!t.line && (
            <Text
              variant="footnote"
              color={night ? c.ink : c.paper}
              style={{ opacity: night ? 1 : 0.8 }}
              numberOfLines={1}
            >
              {t.line}
            </Text>
          )}
        </View>
      </Box>
    );
  return (
    <Box style={[box, t.running ? solidBox : { backgroundColor: tint(color) }, { alignItems: 'stretch' }]}>
      <TileFace
        side={t.side}
        seconds={t.seconds}
        ink={t.running ? ink : color}
        glyph={t.running ? 'pause' : 'play'}
        open={open}
      />
    </Box>
  );
}

function TileFace({
  side,
  seconds,
  ink,
  glyph,
  open,
}: {
  side: Side;
  seconds: number;
  ink: string;
  glyph: 'play' | 'pause';
  open: boolean;
}) {
  return (
    <View
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: SPACE.group,
        paddingVertical: SPACE.near,
      }}
    >
      <TimerFace glyph="nursing" title={sideName(side)} seconds={seconds} ink={ink} size={SIZES.title} />
      <View style={{ opacity: open ? 1 : 0.8 }}>
        <Glyphs names={[glyph, 'fold']} index={open ? 1 : 0} role="solo" text="footnote" color={ink} />
      </View>
    </View>
  );
}

/** A tile's glyph that rolls to another (its play or pause to the fold chevron while its half is open). */
function Glyphs({
  names,
  index,
  ...icon
}: { names: (Glyph | 'fold')[]; index: number } & Omit<ComponentProps<typeof Icon>, 'name'>) {
  return (
    <Roll
      index={index}
      items={names.map((n) => (n === 'fold' ? <FoldGlyph key={n} {...icon} /> : <Icon key={n} name={n} {...icon} />))}
    />
  );
}

// MARK: Bottle being timed

/** A running bottle as one wide tile, drawn like a running side's: heather, solid (the live state), the clock in the
 * middle and the tipping bottle where a side shows pause. Tapping it opens the bottle, as Done does. Held, its half
 * unfolds under it (when it started) and the bottle rolls to the fold chevron: a tap then folds it away. */
function BottleTile({ bottle }: { bottle: EventEntry }) {
  const c = usePalette();
  const now = useNow(1000);
  const [open, setOpen] = useState(false);
  const [width, setWidth] = useState(0);
  const growth = useSharedValue(0);
  const [pressed, setPressed] = useState(false);
  const hold = useHold(() => setOpen((o) => !o), {
    charging: !open,
    onPressIn: () => setPressed(true),
    onPressOut: () => setPressed(false),
  });
  const look = solid(c, c.heather);
  const { fill, ink } = look;
  const title = `Bottle${bottle.contents ? ` of ${contentsTitle(bottle.contents).toLowerCase()}` : ''}`;
  const seconds = elapsed(bottle, now);
  const clockText = clock(seconds);
  const useBy = useByLine(bottle, now);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <JoinedTo growth={growth}>
        <Box style={{ borderRadius: TILE, backgroundColor: fill }}>
          <Pressable
            onPress={() => {
              if (!open)
                return router.push({
                  pathname: '/event',
                  params: { id: bottle.id },
                });
              // Open, a tap only folds it: the start saved as it was changed.
              setOpen(false);
            }}
            {...hold}
            accessibilityRole="button"
            accessibilityLabel={`${title}, ${clockText}${useBy ? `. ${useBy}` : ''}`}
            accessibilityHint={
              open ? 'Done. Changes are already saved' : 'Opens the bottle. Touch and hold if it started earlier'
            }
            accessibilityState={{ expanded: open }}
            accessibilityActions={[
              {
                name: 'longpress',
                label: open ? 'Fold it away' : 'Change when it started',
              },
            ]}
            onAccessibilityAction={() => setOpen((o) => !o)}
            style={{
              minHeight: TILE_H,
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: SPACE.group,
              paddingVertical: SPACE.near,
            }}
          >
            <View style={{ flex: 1 }}>
              <TimerFace
                glyph="bottle"
                title={title}
                seconds={seconds}
                ink={ink}
                size={SIZES.title}
                aside={
                  useBy && (
                    <Text
                      variant="footnote"
                      weight={600}
                      figures
                      color={ink}
                      numberOfLines={1}
                      style={{ opacity: c.night ? 1 : 0.85 }}
                    >
                      {useBy}
                    </Text>
                  )
                }
              />
            </View>
            <Roll
              index={open ? 1 : 0}
              items={[<TippingBottle key="bottle" color={ink} />, <FoldGlyph key="fold" size={30} color={ink} />]}
            />
          </Pressable>
        </Box>
      </JoinedTo>
      <UnderPanel open={open} pressed={pressed} growth={growth} fill={fill} left={0} width={width} row={width}>
        <StartedRuler
          at={bottle.at}
          earlier="Started earlier"
          onMove={(at) => Tracker.moveStart(bottle.id, at)}
          surface={look}
        />
      </UnderPanel>
    </View>
  );
}

/** "Use by 3:10 PM · 48m left", then "Past use by 3:10 PM" (the CDC's limit for its contents, src/data/milk.ts). */
function useByLine(bottle: EventEntry, now: number): string | null {
  const at = bottleUseBy(bottle);
  if (at === null) return null;
  return at > now
    ? `Use by ${time(at)}, ${duration(Math.ceil((at - now) / 60_000) * 60)} left`
    : `Past use by ${time(at)}`;
}

/** The bottle tips back and forth while it's being fed. Still with Reduce Motion, and at Midnight. */
function TippingBottle({ color }: { color: string }) {
  const c = usePalette();
  const reduce = useReduceMotion() || c.night;
  const angle = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      cancelAnimation(angle);
      angle.value = 0;
      return;
    }
    const swing = { duration: 1100, easing: Easing.inOut(Easing.ease) };
    angle.value = withRepeat(withSequence(withTiming(1, swing), withTiming(0, swing)), -1);
    return () => cancelAnimation(angle);
  }, [reduce, angle]);
  const tilt = useAnimatedStyle(() => ({
    transform: [{ rotate: reduce ? '0deg' : `${-24 + 16 * angle.value}deg` }],
  }));
  return (
    <Reanimated.View
      style={[{ transformOrigin: 'bottom' }, tilt]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon name="bottle" size={30} color={color} />
    </Reanimated.View>
  );
}
