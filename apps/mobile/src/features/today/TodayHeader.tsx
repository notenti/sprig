// Today's header: menu, title and +, pinned above the scrolling page so they never leave the screen.
//
// PROTOTYPE: three ways for it to move, picked by long-pressing the title. Keep one, delete the rest
// (and the picker) once it's chosen.
//   still   the bar stays as it is; a hairline fades in once the page slides under it
//   shrink  the title shrinks with the scroll, and the scroll snaps so it never rests half-shrunk
//   settle  the title eases small once you scroll, on its own time; the page's sections settle in on open
import { router } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';
import Reanimated, { Extrapolation, interpolate, type SharedValue, useAnimatedStyle, useDerivedValue, withSpring, withTiming } from 'react-native-reanimated';
import { BabySwitcher } from '../babies/BabySwitcher';
import { HeaderIcon } from '../timeline/Clock';
import { Icon, Text, usePalette } from '../../ui/theme';

export type HeaderMotion = 'still' | 'shrink' | 'settle';
export const HEADER_MOTIONS: { id: HeaderMotion; title: string }[] = [
  { id: 'still', title: 'Still' },
  { id: 'shrink', title: 'Shrink with scroll' },
  { id: 'settle', title: 'Settle' },
];

/** How far the page scrolls before the header is fully compact. */
export const SHRINK_DISTANCE = 56;
const SMALL = 0.68; // 34 pt large title → about 23 pt

export function TodayHeader({ y, motion, onOpenMenu, onPickMotion }: { y: SharedValue<number>; motion: HeaderMotion; onOpenMenu: () => void; onPickMotion: (m: HeaderMotion) => void }) {
  const c = usePalette();

  // 0 = page at the top, 1 = page scrolled under the header.
  const under = useDerivedValue(() => {
    if (motion === 'shrink') return interpolate(y.value, [0, SHRINK_DISTANCE], [0, 1], Extrapolation.CLAMP);
    const target = y.value > 12 ? 1 : 0;
    return motion === 'settle' ? withSpring(target, { damping: 22, stiffness: 220, mass: 0.8 }) : withTiming(target, { duration: 180 });
  });

  const hairline = useAnimatedStyle(() => ({ opacity: under.value }));
  const title = useAnimatedStyle(() =>
    motion === 'still' ? {} : { transform: [{ scale: interpolate(under.value, [0, 1], [1, SMALL]) }] },
  );
  const switcher = useAnimatedStyle(() =>
    motion === 'still' ? {} : { opacity: interpolate(under.value, [0, 0.5], [1, 0], Extrapolation.CLAMP) },
  );

  const pick = () =>
    Alert.alert('Header motion', 'Prototype: try each, then keep one.', [
      ...HEADER_MOTIONS.map((m) => ({ text: (m.id === motion ? '✓ ' : '') + m.title, onPress: () => onPickMotion(m.id) })),
    ]);

  return (
    <View style={{ backgroundColor: c.paper, zIndex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10 }}>
        <HeaderIcon glyph="menu" label="Menu" onPress={onOpenMenu} />
        <View style={{ flex: 1 }}>
          <Pressable onLongPress={pick} delayLongPress={600} accessible={false}>
            <Reanimated.View style={[{ transformOrigin: 'left center' }, title]}>
              <Text variant="largeTitle" weight={700} accessibilityRole="header" numberOfLines={1}>
                Today
              </Text>
            </Reanimated.View>
          </Pressable>
          <Reanimated.View style={switcher}>
            <BabySwitcher />
          </Reanimated.View>
        </View>
        <Pressable
          onPress={() => router.push('/add')}
          accessibilityRole="button"
          accessibilityLabel="Log something else"
          accessibilityHint="Tummy time, sleep, pumping, bath, medicine and more"
          style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: pressed ? c.hairline : c.wash, alignItems: 'center', justifyContent: 'center' })}
        >
          <Icon name="plus" role="solo" color={c.moss} />
        </Pressable>
      </View>
      <Reanimated.View style={[{ height: 1, backgroundColor: c.hairline }, hairline]} />
    </View>
  );
}
