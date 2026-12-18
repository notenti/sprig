// The menu drawer: slides in from the left over Today, from the menu button at its top left. At its top, the baby's
// face and name (a tap opens their details).
// It lists the places beyond Today in three groups split by hairlines (the baby's record; the care you keep up with,
// Freezer only once the household has a bag; Bedside), with Settings at the foot. Tap the shade, swipe it left or
// press Back to close it.
import { router, type Href } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BackHandler, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SPRINGS } from '../../ui/physics';
import { Press } from '../../ui/press';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBabies } from '../../data/babies';
import { BabyFace } from '../babies/BabyFace';
import { useMilkBags } from '../../data/milkBags';
import { Hairline } from '../../ui/components';
import { tint } from '../../ui/palette';
import { CORNER, Icon, Text, usePalette, useReduceMotion, type Glyph, SPACE } from '../../ui/theme';

const DrawerContext = createContext<{ open: () => void }>({ open: () => undefined });

/** Opens the menu drawer. */
export const useDrawer = () => useContext(DrawerContext);

type Dest = { title: string; glyph: Glyph; href: Href };

const RECORD: Dest[] = [
  { title: 'History', glyph: 'history', href: '/log' },
  { title: 'Baby', glyph: 'growth', href: '/baby' },
];
const CARE: Dest[] = [
  { title: 'Medicines', glyph: 'medicine', href: '/medicines' },
  { title: 'Doctor', glyph: 'doctor', href: '/doctor' },
  { title: 'Reminders', glyph: 'bell', href: '/reminders' },
];
const FREEZER: Dest = { title: 'Freezer', glyph: 'freezer', href: '/freezer' };
const BEDSIDE: Dest = { title: 'Bedside', glyph: 'appearanceMidnight', href: '/bedside' };

export function DrawerProvider({ children }: { children: ReactNode }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { width: screen } = useWindowDimensions();
  const width = Math.min(320, Math.round(screen * 0.82));
  const reduceMotion = useReduceMotion();
  const [shown, setShown] = useState(false);
  // 0 shut, 1 open. It slides on the `slide` spring, carried on from the finger's speed when let go.
  const progress = useSharedValue(0);

  const animate = useCallback(
    (to: 0 | 1, done?: () => void, velocity = 0) => {
      if (reduceMotion) {
        progress.set(to);
        done?.();
        return;
      }
      progress.set(
        withSpring(to, { ...SPRINGS.slide, velocity }, (finished) => {
          if (finished && done) scheduleOnRN(done);
        }),
      );
    },
    [progress, reduceMotion],
  );
  const open = useCallback(() => {
    setShown(true);
    animate(1);
  }, [animate]);
  const hide = useCallback(() => setShown(false), []);
  const close = useCallback((velocity = 0) => animate(0, hide, velocity), [animate, hide]);
  const go = (href: Href) => {
    close();
    router.push(href);
  };

  useEffect(() => {
    if (!shown) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [shown, close]);

  // Drag left to close: the drawer follows the finger, and on release a flick or a drag past a third closes it, at the
  // speed it was thrown; otherwise it springs back open.
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dx < -8 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderMove: (_, g) => progress.set(Math.min(1, Math.max(0, 1 + g.dx / width))),
        // vx is points per millisecond; the spring wants progress per second.
        onPanResponderRelease: (_, g) =>
          g.dx < -width / 3 || g.vx < -0.5
            ? close((g.vx * 1000) / width)
            : animate(1, undefined, (g.vx * 1000) / width),
        onPanResponderTerminate: () => animate(1),
      }),
    [progress, width, close, animate],
  );
  const shade = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, progress.value)) }));
  const sheet = useAnimatedStyle(() => ({
    transform: [{ translateX: -width * (1 - Math.min(1, progress.value)) }],
  }));

  const { name, face } = useBabies().current;
  // Freezer is a place only for a household that freezes milk: it shows once there's a bag, used or not.
  const care = useMilkBags().length > 0 ? [...CARE, FREEZER] : CARE;
  const places = (list: Dest[]) =>
    list.map((p) => <Place key={p.title} title={p.title} glyph={p.glyph} onPress={() => go(p.href)} />);

  return (
    <DrawerContext.Provider value={{ open }}>
      <View style={{ flex: 1 }}>
        {children}
        {shown && (
          <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
            <Reanimated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, shade]}>
              <Pressable
                style={{ flex: 1 }}
                onPress={() => close()}
                accessibilityRole="button"
                accessibilityLabel="Close menu"
              />
            </Reanimated.View>
            <Reanimated.View
              accessibilityViewIsModal
              style={[
                {
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: 0,
                  width,
                  backgroundColor: c.paper,
                  paddingTop: insets.top + SPACE.group,
                  paddingBottom: insets.bottom + SPACE.near,
                },
                sheet,
              ]}
            >
              {/* The baby, face and name; a tap opens their details, where the face can change. */}
              <Press
                give="none"
                onPress={() => go('/babies')}
                accessibilityRole="button"
                accessibilityLabel={name || 'Your baby'}
                accessibilityHint="Opens your baby’s details"
                fill={{ rest: `${c.wash}00`, pressed: c.wash }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: SPACE.inset,
                  marginHorizontal: SPACE.inset,
                  paddingHorizontal: SPACE.inset,
                  paddingVertical: SPACE.near,
                  marginBottom: SPACE.inset,
                  borderRadius: CORNER,
                }}
              >
                <BabyFace face={face} size={48} live />
                <Text variant="title2" weight={700} accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
                  {name || 'Sprig'}
                </Text>
              </Press>
              <Place title="Today" glyph="today" selected onPress={() => close()} />
              {places(RECORD)}
              <View style={{ paddingVertical: SPACE.near, paddingHorizontal: SPACE.apart }}>
                <Hairline />
              </View>
              {places(care)}
              <View style={{ paddingVertical: SPACE.near, paddingHorizontal: SPACE.apart }}>
                <Hairline />
              </View>
              {places([BEDSIDE])}
              <View style={{ flex: 1 }} />
              <Hairline />
              <View style={{ paddingTop: SPACE.near }}>
                <Place title="Settings" glyph="gear" onPress={() => go('/settings')} />
              </View>
            </Reanimated.View>
          </View>
        )}
      </View>
    </DrawerContext.Provider>
  );
}

function Place({
  title,
  glyph,
  selected,
  onPress,
}: {
  title: string;
  glyph: Glyph;
  selected?: boolean;
  onPress: () => void;
}) {
  const c = usePalette();
  return (
    <Press
      give="none"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      fill={selected ? undefined : { rest: `${c.wash}00`, pressed: c.wash }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.group,
        height: 52,
        marginHorizontal: SPACE.inset,
        paddingHorizontal: SPACE.inset,
        borderRadius: CORNER,
        backgroundColor: selected ? tint(c.ink) : 'transparent',
      }}
    >
      <Icon name={glyph} role="lead" color={c.ink} filled={selected} />
      <Text variant="body" weight={selected ? 600 : 500} color={c.ink}>
        {title}
      </Text>
    </Press>
  );
}
