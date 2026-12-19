// The + sheet: everything Today doesn't show, as the same tiles as Shortcuts, two to a row, one tap each. Sleep and
// tummy time start their timer now (or open it, while it runs); the rest open their editor at now. "From earlier"
// adds anything, feeds and diapers too, at a past time. Holding a tile puts it on Today's Shortcuts (or takes it off
// again): its line says so for a moment, and a pin marks the ones that are there.
//
// It's drawn by Today, not as a native form sheet, and stays mounted, hidden, so + opens it at once and a quick tap
// can't land on Today underneath.
import { ForBaby } from '../babies/ForBaby';
import { MenuView } from '@react-native-menu/menu';
import { haptic } from '../../ui/haptics';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Press } from '../../ui/press';
import Reanimated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SPRINGS } from '../../ui/physics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { KIND_TITLES } from '../../data/describe';
import { clock } from '../../data/format';
import { KIND_ORDER } from '../../data/groups';
import { useEntries } from '../../data/log';
import { elapsed } from '../../data/model';
import { otherNames, runningEvent } from '../../data/queries';
import { inFreezer, useMilkBags } from '../../data/milkBags';
import * as Units from '../../data/units';
import type { Entry, EventKind } from '../../data/schema';
import {
  addShortcut,
  isTimerKind,
  logNow,
  removeShortcut,
  shortcutTitle,
  type ShortcutKind,
} from '../../data/shortcuts';
import { HOLD_MS, SHORTCUTS_TITLE, sheetKinds, TILE_HEIGHT, TileFace } from '../today/Shortcuts';
import { Hairline, useNow } from '../../ui/components';
import { CORNER, Icon, Text, TILE, usePalette, SPACE } from '../../ui/theme';
import { badge } from '../../ui/palette';

const SLIDE_IN = SPRINGS.sheet;
/** How long a tile's line says it was added to (or taken off) Shortcuts. */
const SAID_MS = 1600;

export function LogNowSheet(props: {
  open: boolean;
  shortcuts: ShortcutKind[];
  /** Closed by the user, or left for another sheet: Today hides it. */
  onClose: () => void;
}) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const log = useEntries();
  // Each name given to something else is a tile of its own, just before Something else, so it can go on Today.
  const names = useMemo(() => otherNames(log), [log]);
  const kinds = useMemo(() => sheetKinds(names), [names]);
  const shown = props.open;
  // Ticks by the second only while the sheet is up (a running timer's clock).
  const now = useNow(shown ? 1000 : 60_000);
  const [contentH, setContentH] = useState(0);
  const [rootH, setRootH] = useState(0);
  // A tile just held: its line says what happened, for a moment.
  const [said, setSaid] = useState<{ kind: ShortcutKind; text: string } | null>(null);
  const saidTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(saidTimer.current), []);
  const closing = useSharedValue(false);
  const open = useSharedValue(0);
  const drag = useSharedValue(0);

  useEffect(() => {
    if (!shown) return;
    closing.set(false);
    drag.set(0);
    open.set(0);
    open.set(withSpring(1, SLIDE_IN));
    // oxlint-disable-next-line react/exhaustive-deps
  }, [shown]);

  const close = () => {
    if (closing.get()) return;
    closing.set(true);
    open.set(
      withTiming(0, { duration: 240, easing: Easing.in(Easing.quad) }, (finished) => {
        if (finished) scheduleOnRN(props.onClose);
      }),
    );
  };
  // Leaves for another sheet (an editor, a timer) at once, so two sheets never show together.
  const leave = (go: () => void) => {
    props.onClose();
    go();
  };

  useEffect(() => {
    if (!shown) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  });

  // Held: on Today's Shortcuts, or off again.
  const toggle = (kind: ShortcutKind) => {
    const on = props.shortcuts.includes(kind);
    if (on) {
      removeShortcut(kind);
      haptic.undo();
    } else {
      addShortcut(kind);
      haptic.logged();
    }
    clearTimeout(saidTimer.current);
    setSaid({ kind, text: on ? `Off ${SHORTCUTS_TITLE}` : `On ${SHORTCUTS_TITLE}` });
    saidTimer.current = setTimeout(() => setSaid(null), SAID_MS);
  };

  // Drag the top of the sheet down to close it.
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => {
          drag.set(Math.max(0, g.dy));
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 110 || g.vy > 0.8) close();
          else drag.set(withSpring(0, SLIDE_IN));
        },
        onPanResponderTerminate: () => {
          drag.set(withSpring(0, SLIDE_IN));
        },
      }),
    // oxlint-disable-next-line react/exhaustive-deps
    [],
  );

  const ready = contentH > 0 && rootH > 0;
  const scrim = useAnimatedStyle(() => ({ opacity: open.value }));
  const sheet = useAnimatedStyle(() => ({
    opacity: ready ? 1 : 0,
    transform: [{ translateY: interpolate(open.value, [0, 1], [contentH + 40, 0]) + drag.value }],
  }));

  const rows: ShortcutKind[][] = [];
  for (let i = 0; i < kinds.length; i += 2) rows.push(kinds.slice(i, i + 2));
  const maxScroll = Math.max(240, rootH - insets.top - 24 - 76);
  return (
    <View
      style={[StyleSheet.absoluteFill, { zIndex: 10, opacity: shown ? 1 : 0 }]}
      onLayout={(e) => setRootH(e.nativeEvent.layout.height)}
      pointerEvents={shown ? 'box-none' : 'none'}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
    >
      <Reanimated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, scrim]}>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityRole="button" accessibilityLabel="Close" />
      </Reanimated.View>
      <Reanimated.View
        accessibilityViewIsModal
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: c.paper,
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            overflow: 'hidden',
          },
          sheet,
        ]}
        onLayout={(e) => setContentH(Math.round(e.nativeEvent.layout.height))}
      >
        <View {...pan.panHandlers}>
          <View style={{ alignItems: 'center', paddingTop: SPACE.near }}>
            <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: c.hairline }} />
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: SPACE.screen,
              paddingTop: SPACE.inset,
              paddingBottom: SPACE.part,
            }}
          >
            <Text variant="title2" weight={700} accessibilityRole="header" style={{ flex: 1 }}>
              Log now
            </Text>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: c.wash,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="close" role="solo" color={c.ink} />
            </Pressable>
          </View>
          <ForBaby style={{ paddingHorizontal: SPACE.screen, paddingTop: SPACE.near }} />
        </View>
        <ScrollView
          style={{ maxHeight: maxScroll }}
          contentContainerStyle={{
            paddingHorizontal: SPACE.screen,
            paddingTop: SPACE.inset,
            paddingBottom: insets.bottom + SPACE.section,
            gap: SPACE.near,
          }}
        >
          {rows.map((pair) => (
            <View key={pair.join()} style={{ flexDirection: 'row', gap: SPACE.near }}>
              {pair.map((kind) => (
                <SheetTile
                  key={kind}
                  kind={kind}
                  log={log}
                  now={now}
                  pinned={props.shortcuts.includes(kind)}
                  said={said?.kind === kind ? said.text : null}
                  onTap={(running) =>
                    leave(() => (running ? router.push({ pathname: '/event', params: { id: running } }) : logNow(kind)))
                  }
                  onHold={() => toggle(kind)}
                />
              ))}
              {pair.length === 1 && <View style={{ flex: 1 }} />}
            </View>
          ))}
          <View style={{ height: SPACE.near }} />
          <Hairline />
          <FreezerRow onOpen={() => leave(() => router.push('/freezer'))} />
          <Hairline />
          <View style={{ height: SPACE.near }} />
          <FromEarlier onPick={leave} />
          <Text variant="footnote" tone="secondary" style={{ textAlign: 'center', marginTop: SPACE.near }}>
            Hold a tile to put it on Today.
          </Text>
        </ScrollView>
      </Reanimated.View>
    </View>
  );
}

/** One kind: a tap logs it (a timer starts, or opens while it runs); a hold puts it on Today or takes it off. */
function SheetTile(p: {
  kind: ShortcutKind;
  log: Entry[];
  now: number;
  pinned: boolean;
  said: string | null;
  onTap: (runningId?: string) => void;
  onHold: () => void;
}) {
  const c = usePalette();
  const { kind } = p;
  const title = shortcutTitle(kind);
  const running = isTimerKind(kind) ? runningEvent(p.log, kind) : undefined;
  return (
    <Press
      give="scale"
      onPress={() => p.onTap(running?.id)}
      onLongPress={p.onHold}
      delayLongPress={HOLD_MS}
      accessibilityRole="button"
      accessibilityLabel={
        running
          ? `${title}, running ${clock(elapsed(running, p.now))}`
          : `${isTimerKind(kind) ? 'Start' : 'Log'} ${title.toLowerCase()}`
      }
      accessibilityHint={
        p.pinned
          ? `On ${SHORTCUTS_TITLE}. Touch and hold to take it off.`
          : `Touch and hold to add it to ${SHORTCUTS_TITLE} on Today`
      }
      accessibilityActions={[
        { name: 'longpress', label: p.pinned ? `Take off ${SHORTCUTS_TITLE}` : `Add to ${SHORTCUTS_TITLE}` },
      ]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && p.onHold()}
      style={{
        flex: 1,
        height: TILE_HEIGHT,
        borderRadius: TILE,
        backgroundColor: c.wash,
        // A running timer is live state: outlined.
        borderWidth: running ? 2 : 0,
        borderColor: c.ink,
      }}
    >
      <TileFace kind={kind} log={p.log} say={p.said ?? (isTimerKind(kind) && !running ? 'Starts now' : undefined)} />
      {p.pinned && (
        <View
          style={{ position: 'absolute', right: SPACE.near, top: SPACE.near }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Icon name="pin" text="caption" color={c.secondary} />
        </View>
      )}
    </Press>
  );
}

const rowStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: SPACE.inset,
  minHeight: 56,
  paddingVertical: SPACE.near,
  borderRadius: CORNER,
} as const;
/** The freezer stash: a page of its own, not a kind to log, so it isn't held into Shortcuts. */
function FreezerRow({ onOpen }: { onOpen: () => void }) {
  const c = usePalette();
  const stash = inFreezer(useMilkBags());
  const total = stash.reduce((n, b) => n + b.amountML, 0);
  const detail = stash.length ? `${stash.length} ${stash.length === 1 ? 'bag' : 'bags'}, ${Units.volume(total)}` : '';
  return (
    <Press
      give="fade"
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel="Freezer stash"
      accessibilityValue={detail ? { text: detail } : undefined}
      accessibilityHint="Opens the bags in the freezer"
      style={rowStyle}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: badge(c, c.heather),
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="freezer" role="lead" text="subheadline" color={c.ink} />
      </View>
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="subheadline" weight={600}>
          Freezer stash
        </Text>
        {!!detail && (
          <Text variant="footnote" tone="secondary" figures numberOfLines={1}>
            {detail}
          </Text>
        )}
      </View>
      <Icon name="chevron" text="footnote" color={c.tertiary} />
    </Press>
  );
}

/**
 * The + menu is the system's own menu, which on iPhone takes only SF Symbol names (and Android's
 * draws no icons for them), so it keeps its own close matches to Sprig's glyphs.
 */
const MENU_SYMBOLS = {
  feed: 'timer',
  diaper: 'drop.fill',
  bottle: 'waterbottle',
  pump: 'drop.halffull',
  medicine: 'eyedropper',
  temperature: 'thermometer.medium',
  growth: 'ruler',
  tummyTime: 'figure.child',
  bath: 'bathtub',
  sleep: 'moon.zzz',
  solids: 'fork.knife',
  potty: 'toilet',
  vaccine: 'syringe',
  other: 'tag',
  symptom: 'facemask',
} as const satisfies Record<'feed' | 'diaper' | Exclude<EventKind, 'question'>, string>;

/** Anything from earlier: a past feed, a diaper, or any other kind, in group order. A question for the doctor has no "earlier". */
function FromEarlier({ onPick }: { onPick: (go: () => void) => void }) {
  const c = usePalette();
  const actions = KIND_ORDER.filter((k) => k !== 'question').map((k) => ({
    id: k,
    title: k === 'feed' ? 'Past feed' : k === 'diaper' ? 'Diaper' : KIND_TITLES[k],
    image: MENU_SYMBOLS[k],
  }));
  return (
    <MenuView
      title="Add from earlier"
      actions={actions}
      onPressAction={({ nativeEvent }) => {
        const id = nativeEvent.event;
        onPick(() => {
          if (id === 'feed') router.push('/feed');
          else if (id === 'diaper') router.push({ pathname: '/diaper', params: { type: 'pee' } });
          else router.push({ pathname: '/event', params: { kind: id as EventKind } });
        });
      }}
    >
      {/* A plain view: the menu takes the touch itself, so a Pressable here would swallow it. */}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel="Add something from earlier"
        accessibilityHint="Pick a kind, then its time"
        style={{
          minHeight: 52,
          borderRadius: CORNER,
          backgroundColor: c.wash,
          paddingHorizontal: SPACE.group,
          justifyContent: 'center',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
          <Icon name="history" text="body" color={c.ink} />
          <Text variant="body" weight={500} style={{ flex: 1 }}>
            Add something from earlier
          </Text>
          <Icon name="chevron" text="footnote" color={c.tertiary} />
        </View>
      </View>
    </MenuView>
  );
}
