// Which baby Today shows, under its title, once a household has more than one. A system menu, so picking one is a
// tap and a tap; the choice is this phone's own (each parent can be looking at a different baby).
import { MenuView } from '@react-native-menu/menu';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useBabies, type Baby } from '../../data/babies';
import { Icon, Text, usePalette, SPACE } from '../../ui/theme';
import { switchBaby } from './switchBaby';

export const babyTitle = (b: Baby, i: number) => b.name || (i === 0 ? 'First baby' : `Baby ${i + 1}`);

export function BabySwitcher() {
  const c = usePalette();
  const { babies, current } = useBabies();
  if (babies.length < 2) return null;
  const index = babies.findIndex((b) => b.id === current.id);
  return (
    <MenuView
      actions={[
        ...babies.map((b, i) => ({
          id: b.id ?? 'first',
          title: babyTitle(b, i),
          state: b.id === current.id ? ('on' as const) : ('off' as const),
        })),
        { id: 'manage', title: 'Babies…', image: 'person.2' },
      ]}
      onPressAction={({ nativeEvent }) => {
        const id = nativeEvent.event;
        if (id === 'manage') router.push('/babies');
        else switchBaby(id === 'first' ? null : id);
      }}
    >
      {/* A plain view (the menu takes the touch itself): 44 pt tall to tap, a 32 pt pill to see. */}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Showing ${babyTitle(current, index)}`}
        accessibilityHint="Choose which baby to show and log for"
        style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.near,
            height: 32,
            paddingHorizontal: SPACE.inset,
            borderRadius: 16,
            backgroundColor: c.wash,
          }}
        >
          <Text variant="subheadline" weight={600} numberOfLines={1}>
            {babyTitle(current, index)}
          </Text>
          <View style={{ transform: [{ rotate: '90deg' }] }}>
            <Icon name="chevron" text="footnote" color={c.ink} />
          </View>
        </View>
      </View>
    </MenuView>
  );
}
