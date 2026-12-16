// Today's header: menu, title and +, pinned above the scrolling page so they never leave the screen. The title says
// hello at each new part of the day, with its sky in front (Greeting.tsx), and on a day worth a word a line under it;
// a note about clocks (a new time zone, the baby on another clock) takes that line while it's there (ZoneNote.tsx).
// Once the page scrolls under it, the title eases small and a hairline fades in.
import { View } from 'react-native';
import { Press } from '../../ui/press';
import Reanimated, {
  interpolate,
  Extrapolation,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  withSpring,
} from 'react-native-reanimated';
import { SPRINGS } from '../../ui/physics';
import { BabySwitcher } from '../babies/BabySwitcher';
import { HeaderIcon } from '../timeline/Clock';
import { Icon, Text, usePalette, SPACE } from '../../ui/theme';
import { useBabies } from '../../data/babies';
import { useZoneNote } from '../../data/zone';
import { ZoneLine } from './ZoneNote';
import { DayLine, GreetingTitle, TITLE_LINE, useGreeting } from './Greeting';

const SMALL = 0.8; // the 28 pt title → about 22 pt

export function TodayHeader({
  y,
  onOpenMenu,
  onAdd,
}: {
  y: SharedValue<number>;
  onOpenMenu: () => void;
  onAdd: () => void;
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
  const switcher = useAnimatedStyle(() => ({
    opacity: interpolate(under.value, [0, 0.5], [1, 0], Extrapolation.CLAMP),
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
        <HeaderIcon glyph="menu" label="Menu" onPress={onOpenMenu} />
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
          <Reanimated.View style={switcher}>
            {zone ? <ZoneLine note={zone} /> : g.day && <DayLine line={g.day.line} />}
            <BabySwitcher />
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
