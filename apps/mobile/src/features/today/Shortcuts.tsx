// Shortcuts: the kinds this phone keeps on Today (data/shortcuts.ts), two to a row under Diaper. A tap logs one.
// Edit, or holding anywhere on the section, opens it for editing: the tiles can be dragged into another order and
// each gets a remove button, and what isn't here yet unfolds under them, one tap each to add. With none yet, a
// dashed "Add a shortcut" tile opens the same thing.
import { haptic } from '../../ui/haptics';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, type PanResponderInstance, Pressable, View } from 'react-native';
import Reanimated, {
  FadeOut,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { MS, SPRINGS } from '../../ui/physics';
import { clock } from '../../data/format';
import { elapsed } from '../../data/model';
import { otherNames, runningEvent } from '../../data/queries';
import type { Entry, EventEntry } from '../../data/schema';
import {
  addShortcut,
  entryKindOf,
  isTimerKind,
  logNow,
  logQuick,
  namedKind,
  quickWay,
  removeShortcut,
  ROW_KINDS,
  TIMER_KINDS,
  shortcutTitle,
  tapShortcut,
  setShortcutOrder,
  type ShortcutKind,
} from '../../data/shortcuts';
import { Hairline, PillButton, SectionHead, useNow } from '../../ui/components';
import { Icon, kindColor, solid, Text, TILE, usePalette, useReduceMotion, SPACE } from '../../ui/theme';
import { badge } from '../../ui/palette';
import { shortcutCaption } from './Upcoming';
import { Press } from '../../ui/press';
import { Unfold, useLinger } from '../../ui/unfold';
import { QuickPanel } from './QuickPanel';
import { isInUse, useMedicines } from '../../data/medicines';
import * as Tracker from '../../data/tracker';
import { CountdownRing, UNDO_MS, useCountdown } from '../../ui/countdown';

export const SHORTCUTS_TITLE = 'Shortcuts';
export const TILE_HEIGHT = 64;
export const GAP = 8;
/** How long a hold takes, here and in the + sheet. */
export const HOLD_MS = MS.hold;
/** Room the Undo pill takes at a tile's right, so the line beside it ends before it. */
const UNDO_ROOM = 96;

const slotOf = (i: number, tileW: number) => ({
  x: (i % 2) * (tileW + GAP),
  y: Math.floor(i / 2) * (TILE_HEIGHT + GAP),
});
const gridHeight = (slots: number) => {
  if (slots === 0) return 0;
  const rows = Math.ceil(slots / 2);
  return rows * TILE_HEIGHT + (rows - 1) * GAP;
};

/**
 * What a shortcut tile shows: its glyph, its name, and when it was last logged (or its clock, while it runs). `say`
 * takes the place of the last time (the + sheet's "Starts now", or what a hold just did).
 */
export function TileFace({
  kind,
  log,
  editing,
  say,
  room,
}: {
  kind: ShortcutKind;
  log: Entry[];
  editing?: boolean;
  say?: string;
  /** Room to keep clear at the right, for something laid over the tile there. */
  room?: number;
}) {
  const c = usePalette();
  const running = isTimerKind(kind) ? runningEvent(log, kind) : undefined;
  // A running clock ticks by the second; otherwise "12m ago" only needs the minute.
  const now = useNow(running ? 1000 : 60_000);
  const detail = editing
    ? 'Drag to move'
    : say !== undefined
      ? say
      : running
        ? `Running ${clock(elapsed(running, now))}`
        : shortcutCaption(log, kind, now);
  return (
    <View
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.near,
        paddingLeft: SPACE.inset,
        paddingRight: editing ? SPACE.apart : (room ?? SPACE.inset),
      }}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: kindColor(c, entryKindOf(kind)) ? badge(c, kindColor(c, entryKindOf(kind))!) : c.paper,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={entryKindOf(kind)} role="lead" text="footnote" color={c.ink} />
      </View>
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="subheadline" weight={600} numberOfLines={1}>
          {shortcutTitle(kind)}
        </Text>
        <Text
          variant="footnote"
          tone={running && !editing ? 'ink' : 'secondary'}
          weight={running && !editing ? 600 : 400}
          figures
          numberOfLines={1}
        >
          {detail}
        </Text>
      </View>
    </View>
  );
}

export function Shortcuts(p: {
  kinds: ShortcutKind[];
  log: Entry[];
  now: number;
  editing: boolean;
  setEditing: (on: boolean) => void;
  setScrollEnabled: (on: boolean) => void;
}) {
  const c = usePalette();
  const { editing, setEditing } = p;
  const [tileW, setTileW] = useState(0);
  const [dragging, setDragging] = useState<ShortcutKind | null>(null);
  // While a tile is dragged the order is the drag's; otherwise it's the saved one.
  const [dragOrder, setDragOrder] = useState<ShortcutKind[]>([]);
  const order = dragging ? dragOrder : p.kinds;
  const orderRef = useRef(order);
  useLayoutEffect(() => {
    orderRef.current = order;
  });
  const slots = order.length;
  const height = useSharedValue(gridHeight(slots));
  useEffect(() => {
    height.set(withSpring(gridHeight(slots), SPRINGS.row));
  }, [slots, height]);
  const gridStyle = useAnimatedStyle(() => ({ height: height.value }));
  // What could be added: everything in the + sheet that isn't here yet, in its order.
  const names = useMemo(() => otherNames(p.log), [p.log]);
  const addable = useMemo(() => sheetKinds(names).filter((k) => !p.kinds.includes(k)), [names, p.kinds]);

  // A tile that needs a value or two has them open under the tiles; one just logged offers Undo for a moment.
  const inUse = useMedicines().filter((m) => isInUse(m)).length;
  const [quick, setQuick] = useState<ShortcutKind | null>(null);
  const shownQuick = useLinger(editing ? null : quick);
  const [just, setJust] = useState<{ kind: ShortcutKind; id: string } | null>(null);
  const justTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(justTimer.current), []);
  const logged = (kind: ShortcutKind, id: string) => {
    haptic.logged();
    setQuick(null);
    setJust({ kind, id });
    clearTimeout(justTimer.current);
    justTimer.current = setTimeout(() => setJust(null), UNDO_MS);
  };
  const undo = () => {
    if (!just) return;
    Tracker.remove(just.id);
    haptic.undo();
    clearTimeout(justTimer.current);
    setJust(null);
  };
  const tap = (kind: ShortcutKind, running?: EventEntry) => {
    if (isTimerKind(kind)) return tapShortcut(kind, running);
    // Pumping on its timer: the tap finishes it, in its sheet.
    const pumping = kind === 'pump' ? runningEvent(p.log, 'pump') : undefined;
    if (pumping) return logNow(kind, pumping);
    const way = quickWay(kind, inUse);
    if (way === 'now') return logged(kind, logQuick(kind));
    if (way === 'panel') {
      haptic.act();
      setQuick((q) => (q === kind ? null : kind));
      return;
    }
    setQuick(null);
    logNow(kind);
  };

  const edit = () => {
    if (editing) return;
    setQuick(null);
    haptic.hold();
    setEditing(true);
  };
  const dragTo = (kind: ShortcutKind, cx: number, cy: number) => {
    const list = orderRef.current;
    const rows = Math.max(1, Math.ceil(list.length / 2));
    const col = cx < tileW + GAP / 2 ? 0 : 1;
    const row = Math.max(0, Math.min(rows - 1, Math.floor((cy + GAP / 2) / (TILE_HEIGHT + GAP))));
    const to = Math.max(0, Math.min(list.length - 1, row * 2 + col));
    const next = list.filter((k) => k !== kind);
    next.splice(to, 0, kind);
    if (next.join() !== list.join()) {
      haptic.select();
      orderRef.current = next;
      setDragOrder(next);
    }
  };
  const drop = () => {
    setShortcutOrder(orderRef.current);
    setDragging(null);
  };
  const move = (kind: ShortcutKind, by: number) => {
    const list = [...orderRef.current];
    const i = list.indexOf(kind);
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setShortcutOrder(list);
  };

  return (
    <View style={{ paddingBottom: SPACE.section }}>
      <Hairline />
      <View style={{ height: SPACE.section }} />
      {/* Holding anywhere on the section (its heading, a tile, the space between) opens it for editing. */}
      <Pressable onLongPress={edit} delayLongPress={HOLD_MS} accessible={false}>
        <SectionHead title={SHORTCUTS_TITLE}>
          {(order.length > 0 || editing) && (
            <PillButton
              title={editing ? 'Done' : 'Edit'}
              selected={editing}
              onPress={() => setEditing(!editing)}
              label={editing ? 'Done editing shortcuts' : 'Edit shortcuts'}
              hint={editing ? undefined : 'Add, move or remove them'}
            />
          )}
        </SectionHead>
        {order.length === 0 && !editing && (
          <Press
            give="scale"
            onPress={edit}
            accessibilityRole="button"
            accessibilityLabel="Add a shortcut"
            accessibilityHint="Pick what to keep on Today"
            style={{
              height: TILE_HEIGHT,
              borderRadius: TILE,
              borderWidth: 2,
              borderStyle: 'dashed',
              borderColor: c.stone,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: SPACE.near,
            }}
          >
            <Icon name="plus" text="subheadline" color={c.secondary} />
            <Text variant="subheadline" weight={600} tone="secondary">
              Add shortcut
            </Text>
          </Press>
        )}
        <Reanimated.View style={gridStyle} onLayout={(e) => setTileW((e.nativeEvent.layout.width - GAP) / 2)}>
          {tileW > 0 &&
            order.map((kind, i) => (
              <Tile
                key={kind}
                kind={kind}
                index={i}
                slot={i}
                count={order.length}
                tileW={tileW}
                log={p.log}
                now={p.now}
                editing={editing}
                dragging={dragging === kind}
                open={quick === kind && !editing}
                just={just?.kind === kind && !editing}
                onUndo={undo}
                onTap={(running) => tap(kind, running)}
                onEnterEdit={() => setEditing(true)}
                onDragStart={() => {
                  setDragOrder(orderRef.current);
                  setDragging(kind);
                }}
                onDrag={(cx, cy) => dragTo(kind, cx, cy)}
                onDrop={drop}
                onRemove={() => {
                  haptic.undo();
                  removeShortcut(kind);
                }}
                onMove={(by) => move(kind, by)}
                setScrollEnabled={p.setScrollEnabled}
              />
            ))}
        </Reanimated.View>
      </Pressable>
      <Unfold open={!!quick && !editing}>
        {shownQuick && <QuickPanel kind={shownQuick} log={p.log} onLogged={(id) => logged(shownQuick, id)} />}
      </Unfold>
      <Unfold open={editing}>
        <AddTray kinds={addable} hasSome={order.length > 0} />
      </Unfold>
    </View>
  );
}

/** Everything in the + sheet, in its order: the timers, then the rows (each name given to something else just
 *  before Something else). */
export const sheetKinds = (names: string[]): ShortcutKind[] => [
  ...TIMER_KINDS,
  ...ROW_KINDS.flatMap((k) => (k === 'other' ? [...names.map(namedKind), k] : [k])),
];

/** Edit mode's lower half: what isn't on Today yet, one tap each to add it. */
function AddTray({ kinds, hasSome }: { kinds: ShortcutKind[]; hasSome: boolean }) {
  const c = usePalette();
  return (
    <View style={{ paddingTop: hasSome ? SPACE.inset : 0 }}>
      <View style={{ backgroundColor: c.wash, borderRadius: TILE, padding: SPACE.inset, gap: SPACE.near }}>
        <Text variant="footnote" weight={600} tone="secondary" style={{ marginHorizontal: SPACE.part }}>
          {kinds.length ? `Add to ${SHORTCUTS_TITLE}` : `Everything is on ${SHORTCUTS_TITLE}`}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.near }}>
          {kinds.map((kind) => (
            <AddChip key={kind} kind={kind} />
          ))}
        </View>
      </View>
    </View>
  );
}

function AddChip({ kind }: { kind: ShortcutKind }) {
  const c = usePalette();
  const color = kindColor(c, entryKindOf(kind));
  const title = shortcutTitle(kind);
  return (
    <Press
      give="scale"
      onPress={() => {
        haptic.select();
        addShortcut(kind);
      }}
      accessibilityRole="button"
      accessibilityLabel={`Add ${title} to ${SHORTCUTS_TITLE}`}
      style={{
        minHeight: 44,
        borderRadius: 22,
        backgroundColor: c.paper,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.near,
        paddingLeft: SPACE.near,
        paddingRight: SPACE.inset,
      }}
    >
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: 14,
          backgroundColor: color ? badge(c, color) : c.wash,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={entryKindOf(kind)} role="lead" text="caption" color={c.ink} />
      </View>
      <Text variant="subheadline" weight={600} numberOfLines={1}>
        {title}
      </Text>
      <Icon name="plus" text="footnote" color={c.secondary} />
    </Press>
  );
}

function Tile(p: {
  kind: ShortcutKind;
  index: number;
  /** Where it shows: its index, or one along while the dashed slot is before it. */
  slot: number;
  count: number;
  tileW: number;
  log: Entry[];
  now: number;
  editing: boolean;
  dragging: boolean;
  /** Its fields are open under the tiles. */
  open: boolean;
  /** Just logged: its line says so, with Undo. */
  just: boolean;
  onUndo: () => void;
  onTap: (running?: EventEntry) => void;
  onEnterEdit: () => void;
  onDragStart: () => void;
  onDrag: (cx: number, cy: number) => void;
  onDrop: () => void;
  onRemove: () => void;
  onMove: (by: number) => void;
  setScrollEnabled: (on: boolean) => void;
}) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const undoLeft = useCountdown(UNDO_MS, p.just);
  const { kind, tileW } = p;
  const slot = slotOf(p.slot, tileW);
  const x = useSharedValue(slot.x);
  const y = useSharedValue(slot.y);
  const lift = useSharedValue(0);
  const running = isTimerKind(kind) ? runningEvent(p.log, kind) : undefined;

  // Spring to its slot when the order changes (or when it is let go of, from under the finger); while dragged, it
  // follows the finger instead.
  useEffect(() => {
    if (p.dragging) return;
    x.set(withSpring(slot.x, SPRINGS.row));
    y.set(withSpring(slot.y, SPRINGS.row));
  }, [slot.x, slot.y, p.dragging, x, y]);

  // The touch handlers are made once and read the tile's latest props.
  const live = useRef(p);
  useLayoutEffect(() => {
    live.current = p;
  });
  // tilePan reads `live` only in touch handlers, never while rendering.
  // oxlint-disable-next-line react/refs
  const [pan] = useState(() => tilePan(live, { x, y, lift }));

  const style = useAnimatedStyle(() => ({
    left: x.value,
    top: y.value,
    transform: [{ scale: 1 + 0.04 * lift.value }],
    shadowOpacity: 0.18 * lift.value,
    elevation: 8 * lift.value,
  }));

  const title = shortcutTitle(kind);
  const remove = solid(c, c.ink);
  return (
    <Reanimated.View
      exiting={FadeOut.duration(MS.fade)}
      style={[
        // The wash is on this view, with the shadow, so the shadow has a shape to follow.
        {
          position: 'absolute',
          width: tileW,
          height: TILE_HEIGHT,
          borderRadius: TILE,
          backgroundColor: c.wash,
          zIndex: p.dragging ? 2 : 1,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 8 },
        },
        style,
      ]}
    >
      <View
        {...pan.panHandlers}
        accessible
        accessibilityRole="button"
        accessibilityLabel={
          running
            ? `Stop ${title.toLowerCase()}, running ${clock(elapsed(running, p.now))}`
            : `${isTimerKind(kind) ? 'Start' : 'Log'} ${title.toLowerCase()}`
        }
        accessibilityHint={p.editing ? undefined : 'Touch and hold to move or remove shortcuts'}
        accessibilityActions={[
          { name: 'activate' },
          { name: 'remove', label: `Remove ${title} from shortcuts` },
          ...(p.index > 0 ? [{ name: 'earlier', label: 'Move earlier' }] : []),
          ...(p.index < p.count - 1 ? [{ name: 'later', label: 'Move later' }] : []),
        ]}
        onAccessibilityAction={(e) => {
          const a = e.nativeEvent.actionName;
          if (a === 'activate') p.onTap(running);
          if (a === 'remove') p.onRemove();
          if (a === 'earlier') p.onMove(-1);
          if (a === 'later') p.onMove(1);
        }}
        style={{
          flex: 1,
          borderRadius: TILE,
          // A running timer, or one open for its fields, is live state: outlined.
          // Always 2 wide, so the outline coming and going never nudges what's inside.
          borderWidth: 2,
          borderColor: running || p.open ? c.ink : 'transparent',
          overflow: 'hidden',
        }}
      >
        <TileFace
          kind={kind}
          log={p.log}
          editing={p.editing}
          say={p.just ? 'Logged' : undefined}
          room={p.just ? UNDO_ROOM : undefined}
        />
      </View>
      {p.just && (
        <Press
          give="scale"
          onPress={p.onUndo}
          accessibilityRole="button"
          accessibilityLabel={`Undo ${title.toLowerCase()}`}
          hitSlop={SPACE.near}
          style={{
            position: 'absolute',
            right: SPACE.near,
            top: (TILE_HEIGHT - 32) / 2,
            height: 32,
            paddingHorizontal: SPACE.inset,
            borderRadius: 16,
            backgroundColor: c.paper,
            justifyContent: 'center',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
            {!reduce && <CountdownRing left={undoLeft} ink={c.ink} track={c.hairline} />}
            <Text variant="footnote" weight={600}>
              Undo
            </Text>
          </View>
        </Press>
      )}
      {p.editing && (
        <Pressable
          onPress={p.onRemove}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${title} from shortcuts`}
          style={{
            position: 'absolute',
            right: -12,
            top: -12,
            width: 44,
            height: 44,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: 26,
              height: 26,
              borderRadius: 13,
              backgroundColor: remove.fill,
              borderWidth: 3,
              borderColor: c.paper,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="close" text={11} color={remove.ink} />
          </View>
        </Pressable>
      )}
    </Reanimated.View>
  );
}

type TileProps = Parameters<typeof Tile>[0];
type TileMotion = { x: SharedValue<number>; y: SharedValue<number>; lift: SharedValue<number> };

/**
 * A shortcut tile's touch: a tap logs it; holding it starts edit mode (it rises over the hold); in edit mode a
 * drag moves it, and the others make room.
 */
function tilePan(live: { current: TileProps }, m: TileMotion): PanResponderInstance {
  const t = {
    at: 0,
    moved: false,
    held: false,
    dragging: false,
    from: 0,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  };
  const finish = (released: boolean) => {
    clearTimeout(t.timer);
    m.lift.set(withSpring(0, SPRINGS.release));
    const p = live.current;
    if (t.dragging) p.onDrop();
    else if (released && !t.moved && !t.held && !p.editing && Date.now() - t.at < HOLD_MS) {
      p.onTap(isTimerKind(p.kind) ? runningEvent(p.log, p.kind) : undefined);
    }
    t.dragging = false;
    p.setScrollEnabled(true);
  };
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    // Outside edit mode a scroll can take the touch over; in edit mode the tile keeps it.
    onPanResponderTerminationRequest: () => !live.current.editing && !t.held,
    onPanResponderGrant: () => {
      Object.assign(t, {
        at: Date.now(),
        moved: false,
        held: false,
        dragging: false,
        from: live.current.index,
      });
      if (live.current.editing) {
        live.current.setScrollEnabled(false);
        m.lift.set(withTiming(1, { duration: 140 }));
        return;
      }
      m.lift.set(withTiming(1, { duration: HOLD_MS }));
      t.timer = setTimeout(() => {
        t.held = true;
        haptic.hold();
        live.current.setScrollEnabled(false);
        live.current.onEnterEdit();
      }, HOLD_MS);
    },
    onPanResponderMove: (_, g) => {
      const far = Math.hypot(g.dx, g.dy);
      const p = live.current;
      if (!t.held && !p.editing) {
        if (far > 10 && !t.moved) {
          t.moved = true;
          clearTimeout(t.timer);
          m.lift.set(withTiming(0, { duration: 160 }));
        }
        return;
      }
      if (!t.dragging) {
        if (far < 6) return;
        t.dragging = true;
        p.onDragStart();
      }
      const from = slotOf(t.from, p.tileW);
      m.x.set(from.x + g.dx);
      m.y.set(from.y + g.dy);
      p.onDrag(from.x + g.dx + p.tileW / 2, from.y + g.dy + TILE_HEIGHT / 2);
    },
    onPanResponderRelease: () => finish(true),
    onPanResponderTerminate: () => finish(false),
  });
}
