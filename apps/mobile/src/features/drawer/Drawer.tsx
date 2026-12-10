// The menu drawer: slides in from the left over Today, from the menu button at its top left.
// It lists the places beyond Today, with Settings at the foot. Tap the shade, swipe it left or
// press Back to close it.
import { router, type Href } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, BackHandler, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useValue } from 'tinybase/ui-react';
import { VALUES } from '../../data/schema';
import { store } from '../../data/store';
import { Hairline } from '../../ui/components';
import { tint } from '../../ui/palette';
import { Icon, Text, usePalette, useReduceMotion, type Glyph } from '../../ui/theme';

const DrawerContext = createContext<{ open: () => void }>({ open: () => undefined });

/** Opens the menu drawer. */
export const useDrawer = () => useContext(DrawerContext);

const PLACES: { title: string; glyph: Glyph; href: Href }[] = [
  { title: 'History', glyph: 'history', href: '/history' },
  { title: 'Insights', glyph: 'insights', href: '/insights' },
  { title: 'Rhythm', glyph: 'rhythm', href: '/rhythm' },
  { title: 'Growth', glyph: 'growth', href: '/growth' },
];

export function DrawerProvider({ children }: { children: ReactNode }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { width: screen } = useWindowDimensions();
  const width = Math.min(320, Math.round(screen * 0.82));
  const reduceMotion = useReduceMotion();
  const [shown, setShown] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));

  const animate = useCallback(
    (to: 0 | 1, done?: () => void) => {
      Animated.timing(progress, { toValue: to, duration: reduceMotion ? 0 : to ? 240 : 200, useNativeDriver: true }).start(({ finished }) => {
        if (finished) done?.();
      });
    },
    [progress, reduceMotion],
  );
  const open = useCallback(() => {
    setShown(true);
    animate(1);
  }, [animate]);
  const close = useCallback(() => animate(0, () => setShown(false)), [animate]);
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

  // Drag left to close: the drawer follows the finger and snaps either way on release.
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dx < -8 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderMove: (_, g) => progress.setValue(Math.min(1, Math.max(0, 1 + g.dx / width))),
        onPanResponderRelease: (_, g) => (g.dx < -width / 3 || g.vx < -0.5 ? close() : animate(1)),
        onPanResponderTerminate: () => animate(1),
      }),
    [progress, width, close, animate],
  );

  const name = ((useValue(VALUES.babyName, store) as string | undefined) ?? '').trim();
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] });

  return (
    <DrawerContext.Provider value={{ open }}>
      <View style={{ flex: 1 }}>
        {children}
        {shown && (
          <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim, opacity: progress }]}>
              <Pressable style={{ flex: 1 }} onPress={close} accessibilityRole="button" accessibilityLabel="Close menu" />
            </Animated.View>
            <Animated.View
              accessibilityViewIsModal
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: 0,
                width,
                backgroundColor: c.paper,
                paddingTop: insets.top + 16,
                paddingBottom: insets.bottom + 8,
                transform: [{ translateX }],
              }}
            >
              <Text variant="title2" weight={700} accessibilityRole="header" numberOfLines={1} style={{ paddingHorizontal: 24, marginBottom: 16 }}>
                {name || 'Sprig'}
              </Text>
              <Place title="Today" glyph="today" selected onPress={close} />
              {PLACES.map((p) => (
                <Place key={p.title} title={p.title} glyph={p.glyph} onPress={() => go(p.href)} />
              ))}
              <View style={{ flex: 1 }} />
              <Hairline />
              <View style={{ paddingTop: 8 }}>
                <Place title="Settings" glyph="gear" onPress={() => go('/settings')} />
              </View>
            </Animated.View>
          </View>
        )}
      </View>
    </DrawerContext.Provider>
  );
}

function Place({ title, glyph, selected, onPress }: { title: string; glyph: Glyph; selected?: boolean; onPress: () => void }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        height: 52,
        marginHorizontal: 12,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: selected ? tint(c.moss) : pressed ? c.wash : 'transparent',
      })}
    >
      <Icon name={glyph} size={20} color={selected ? c.moss : c.ink} filled={selected} />
      <Text variant="body" weight={selected ? 600 : 500} color={selected ? c.moss : c.ink}>
        {title}
      </Text>
    </Pressable>
  );
}
