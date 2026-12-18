// Today's header: menu (the baby's face), title and +, pinned above the scrolling page so they never leave the screen. The title says
// hello at each new part of the day, with its sky in front (Greeting.tsx), and on a day worth a word a line under it;
// a note about clocks (a new time zone, the baby on another clock) takes that line while it's there (ZoneNote.tsx).
// Once the page scrolls under it, the title eases small, the line and the baby switcher under it fold away (no empty
// band where they were) and a hairline fades in.
import { useRef } from 'react';
import { View } from 'react-native';
import { Press } from '../../ui/press';
import Reanimated, {
  interpolate,
  Extrapolation,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SPRINGS } from '../../ui/physics';
import { BabySwitcher } from '../babies/BabySwitcher';
import { BabyFace, type BabyFaceHandle } from '../babies/BabyFace';
import { Icon, Text, usePalette, SPACE } from '../../ui/theme';
import { useBabies } from '../../data/babies';
import { useZoneNote } from '../../data/zone';
import { ZoneLine } from './ZoneNote';
import { DayLine, GreetingTitle, TITLE_LINE, useGreeting } from './Greeting';

/** The menu button: the baby's face, with a small menu badge on it so it still reads as the way to the menu. */
function MenuFace({ onPress, asleep }: { onPress: () => void; asleep: boolean }) {
  const c = usePalette();
  const { current } = useBabies();
  const face = useRef<BabyFaceHandle>(null);
  return (
    <Press
      onPress={onPress}
      onPressIn={(e) => face.current?.lookAt(e.nativeEvent.locationX, e.nativeEvent.locationY)}
      onPressOut={() => face.current?.smile()}
      accessibilityRole="button"
      accessibilityLabel="Menu"
      hitSlop={4}
      style={{ width: 44, height: 44 }}
    >
      <BabyFace ref={face} face={current.face} size={44} live asleep={asleep} />
      <View
        style={{
          position: 'absolute',
          right: -SPACE.part,
          bottom: -SPACE.part,
          width: 22,
          height: 22,
          borderRadius: 11,
          backgroundColor: c.wash,
          borderWidth: 2,
          borderColor: c.paper,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="menu" text={11} color={c.ink} />
      </View>
    </Press>
  );
}

const SMALL = 0.8; // the 28 pt title → about 22 pt

export function TodayHeader({
  y,
  onOpenMenu,
  onAdd,
  asleep,
}: {
  y: SharedValue<number>;
  onOpenMenu: () => void;
  onAdd: () => void;
  /** A sleep is running: the face in the menu button has its eyes closed. */
  asleep: boolean;
}) {
  const c = usePalette();
  const g = useGreeting();
  const { current: baby } = useBabies();
  // A note about clocks takes the line under the title while it's there (data/zone.ts).
  const zone = useZoneNote(baby?.name || null);

  // 0 = page at the top, 1 = page scrolled under the header. A spring, so it settles rather than snaps
  // (Reanimated skips it under Reduce Motion).
  const under = useDerivedValue(() => withSpring(y.value > 12 ? 1 : 0, SPRINGS.arrive));

  const hairline = useAnimatedStyle(() => ({ opacity: under.value }));
  const title = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(under.value, [0, 1], [1, SMALL]) }],
  }));
  // The line and switcher's own height, measured where the fold can't squeeze it (they're laid out on their own, over
  // it), so they fold to nothing rather than leave a blank band, and open back to their full height.
  const below = useSharedValue(0);
  const switcher = useAnimatedStyle(() => ({
    opacity: interpolate(under.value, [0, 0.5], [1, 0], Extrapolation.CLAMP),
    height: interpolate(under.value, [0, 1], [below.value, 0], Extrapolation.CLAMP),
  }));

  return (
    <View style={{ backgroundColor: c.paper, zIndex: 1 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: SPACE.inset,
          paddingHorizontal: SPACE.screen,
          paddingTop: SPACE.near,
          paddingBottom: SPACE.inset,
        }}
      >
        <MenuFace onPress={onOpenMenu} asleep={asleep} />
        <View style={{ flex: 1 }}>
          <Reanimated.View
            style={[{ transformOrigin: 'left center' }, title]}
            accessible
            accessibilityRole="header"
            accessibilityLabel="Today"
          >
            {g.on ? (
              <GreetingTitle
                part={g.part}
                moment={g.moment}
                name={g.name}
                birthday={!!g.day?.birthday}
                focused={g.focused}
              />
            ) : (
              <Text variant="title" weight={700} numberOfLines={1} style={{ lineHeight: TITLE_LINE }}>
                Today
              </Text>
            )}
          </Reanimated.View>
          <Reanimated.View style={[{ overflow: 'hidden' }, switcher]}>
            <View
              style={{ position: 'absolute', top: 0, left: 0, right: 0 }}
              onLayout={(e) => (below.value = e.nativeEvent.layout.height)}
            >
              {zone ? <ZoneLine note={zone} /> : g.day && <DayLine line={g.day.line} />}
              <BabySwitcher />
            </View>
          </Reanimated.View>
        </View>
        <Press
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel="Log now"
          accessibilityHint="Tummy time, sleep, pumping, bath, medicine and more"
          fill={{ rest: c.wash, pressed: c.hairline }}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="plus" role="solo" color={c.ink} />
        </Press>
      </View>
      <Reanimated.View style={[{ height: 1, backgroundColor: c.hairline }, hairline]} />
    </View>
  );
}
