// Today's header: menu, title and +, pinned above the scrolling page so they never leave the screen.
// Once the page scrolls under it, the title eases small and a hairline fades in.
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import Reanimated, { interpolate, Extrapolation, type SharedValue, useAnimatedStyle, useDerivedValue, withSpring } from 'react-native-reanimated';
import { BabySwitcher } from '../babies/BabySwitcher';
import { HeaderIcon } from '../timeline/Clock';
import { Icon, Text, usePalette } from '../../ui/theme';

const SMALL = 0.68; // 34 pt large title → about 23 pt

export function TodayHeader({ y, onOpenMenu }: { y: SharedValue<number>; onOpenMenu: () => void }) {
  const c = usePalette();

  // 0 = page at the top, 1 = page scrolled under the header. A spring, so it settles rather than snaps
  // (Reanimated skips it under Reduce Motion).
  const under = useDerivedValue(() => withSpring(y.value > 12 ? 1 : 0, { damping: 22, stiffness: 220, mass: 0.8 }));

  const hairline = useAnimatedStyle(() => ({ opacity: under.value }));
  const title = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(under.value, [0, 1], [1, SMALL]) }] }));
  const switcher = useAnimatedStyle(() => ({ opacity: interpolate(under.value, [0, 0.5], [1, 0], Extrapolation.CLAMP) }));

  return (
    <View style={{ backgroundColor: c.paper, zIndex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10 }}>
        <HeaderIcon glyph="menu" label="Menu" onPress={onOpenMenu} />
        <View style={{ flex: 1 }}>
          <Reanimated.View style={[{ transformOrigin: 'left center' }, title]}>
            <Text variant="largeTitle" weight={700} accessibilityRole="header" numberOfLines={1}>
              Today
            </Text>
          </Reanimated.View>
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
