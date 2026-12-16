// Shortcuts: the kinds this phone keeps on Today (data/shortcuts.ts), two to a row under Diaper. Holding one in the
// + sheet folds the sheet down into the next slot here (LogNowSheet). A tap logs it. Edit, or holding a tile, lets
// the tiles be dragged into another order, and each gets a remove button.
import { haptic } from '../../ui/haptics';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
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
import { runningEvent } from '../../data/queries';
import type { Entry, EventEntry } from '../../data/schema';
import {
  entryKindOf,
  isTimerKind,
  removeShortcut,
  shortcutTitle,
  tapShortcut,
  setShortcutOrder,
  type ShortcutKind,
} from '../../data/shortcuts';
import { Hairline, PillButton, SectionHead, useNow } from '../../ui/components';
import { Icon, kindColor, solid, Text, TILE, usePalette, SPACE } from '../../ui/theme';
import { badge } from '../../ui/palette';
import { shortcutCaption } from './Upcoming';

export const SHORTCUTS_TITLE = 'Shortcuts';
export const TILE_HEIGHT = 64;
export const GAP = 8;
/** How long a hold takes, here and in the + sheet. */
export const HOLD_MS = MS.hold;

const slotOf = (i: number, tileW: number) => ({
  x: (i % 2) * (tileW + GAP),
  y: Math.floor(i / 2) * (TILE_HEIGHT + GAP),
});
const gridHeight = (slots: number) => {
  const rows = Math.max(1, Math.ceil(slots / 2));
  return rows * TILE_HEIGHT + (rows - 1) * GAP;
};

/** What a shortcut tile shows: its glyph, its name, and when it was last logged (or its clock, while it runs). */
export function TileFace({ kind, log, editing }: { kind: ShortcutKind; log: Entry[]; editing?: boolean }) {
  const c = usePalette();
  const running = isTimerKind(kind) ? runningEvent(log, kind) : undefined;
  // A running clock ticks by the second; otherwise "12m ago" only needs the minute.
  const now = useNow(running ? 1000 : 60_000);
  const detail = editing
    ? 'Drag to move'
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
        paddingRight: editing ? SPACE.apart : SPACE.inset,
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
  /** A kind on its way from the + sheet: the next slot shows dashed until it lands. */
  landing: ShortcutKind | null;
  editing: boolean;
  setEditing: (on: boolean) => void;
  /** Where among the tiles the dashed slot opens (the held item can be carried to another place); the end if null. */
  landingAt: number | null;
  /** The grid, measured by Today to work out which place the carried item is over. */
  gridRef: RefObject<ComponentRef<typeof View> | null>;
  /** The dashed slot, measured by Today to aim the sheet's fold. */
  socketRef: RefObject<ComponentRef<typeof View> | null>;
  onSocketLayout: () => void;
  setScrollEnabled: (on: boolean) => void;
}) {
  const c = usePalette();
  const { editing, setEditing, socketRef, gridRef, onSocketLayout } = p;
  const [tileW, setTileW] = useState(0);
  const [dragging, setDragging] = useState<ShortcutKind | null>(null);
  // While a tile is dragged the order is the drag's; otherwise it's the saved one.
  const [dragOrder, setDragOrder] = useState<ShortcutKind[]>([]);
  const order = dragging ? dragOrder : p.kinds;
  const orderRef = useRef(order);
  useLayoutEffect(() => {
    orderRef.current = order;
  });
  // The dashed slot shows until the kind is in the list (the list and the slot change in separate renders).
  const socket = p.landing && !order.includes(p.landing);
  const slots = order.length + (socket ? 1 : 0);
  // The slot's place; tiles from there on move one along to make room.
  const at = socket ? Math.min(order.length, p.landingAt ?? order.length) : order.length;
  const height = useSharedValue(gridHeight(slots));
  useEffect(() => {
    height.set(withSpring(gridHeight(slots), SPRINGS.row));
  }, [slots, height]);
  const gridStyle = useAnimatedStyle(() => ({ height: height.value }));

  // With nothing in it the section isn't there; in edit mode it stays until Done, so the last removal doesn't jump.
  if (order.length === 0 && !socket && !editing) return null;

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
      <SectionHead title={SHORTCUTS_TITLE}>
        {(order.length > 0 || editing) && (
          <PillButton
            title={editing ? 'Done' : 'Edit'}
            selected={editing}
            onPress={() => setEditing(!editing)}
            label={editing ? 'Done editing shortcuts' : 'Edit shortcuts'}
            hint={editing ? undefined : 'Move or remove them'}
          />
        )}
      </SectionHead>
      <Reanimated.View
        ref={gridRef}
        style={gridStyle}
        onLayout={(e) => setTileW((e.nativeEvent.layout.width - GAP) / 2)}
      >
        {tileW > 0 && (
          <>
            {socket && (
              <View
                ref={socketRef}
                onLayout={onSocketLayout}
                style={{
                  position: 'absolute',
                  left: slotOf(at, tileW).x,
                  top: slotOf(at, tileW).y,
                  width: tileW,
                  height: TILE_HEIGHT,
                  borderRadius: TILE,
                  borderWidth: 2,
                  borderStyle: 'dashed',
                  borderColor: c.stone,
                }}
              />
            )}
            {editing && order.length === 0 && (
              <View
                style={{
                  height: TILE_HEIGHT,
                  borderRadius: TILE,
                  borderWidth: 2,
                  borderStyle: 'dashed',
                  borderColor: c.hairline,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text variant="subheadline" tone="secondary">
                  Hold anything in + to add it here
                </Text>
              </View>
            )}
            {order.map((kind, i) => (
              <Tile
                key={kind}
                kind={kind}
                index={i}
                slot={socket && i >= at ? i + 1 : i}
                count={order.length}
                tileW={tileW}
                log={p.log}
                now={p.now}
                editing={editing}
                dragging={dragging === kind}
                onTap={(running) => tapShortcut(kind, running)}
                onEnterEdit={() => setEditing(true)}
                onDragStart={() => {
                  setDragOrder(orderRef.current);
                  setDragging(kind);
                }}
                onDrag={(cx, cy) => dragTo(kind, cx, cy)}
                onDrop={drop}
                onRemove={() => removeShortcut(kind)}
                onMove={(by) => move(kind, by)}
                setScrollEnabled={p.setScrollEnabled}
              />
            ))}
          </>
        )}
      </Reanimated.View>
    </View>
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
          // A running timer is live state: outlined.
          borderWidth: running ? 2 : 0,
          borderColor: c.ink,
          overflow: 'hidden',
        }}
      >
        <TileFace kind={kind} log={p.log} editing={p.editing} />
      </View>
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
