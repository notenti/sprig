// Which baby Today shows, under its title, once a household has more than one. A system menu, so picking one is a
// tap and a tap; the choice is this phone's own (each parent can be looking at a different baby). Twins (babies born
// the same day) have one more choice, first: both together ("Ava & Ben"), which Today shows unless one is picked.
import { MenuView } from '@react-native-menu/menu';
import { router } from 'expo-router';
import { View } from 'react-native';
import { chooseTogether, useBabies, type Baby } from '../../data/babies';
import { BabyMark } from './BabyMark';
import { Icon, Text, usePalette, SPACE } from '../../ui/theme';
import { switchBaby } from './switchBaby';

export const babyTitle = (b: Baby, i: number) => b.name || (i === 0 ? 'First baby' : `Baby ${i + 1}`);

export function BabySwitcher() {
  const c = usePalette();
  const { babies, current, together, twins } = useBabies();
  if (babies.length < 2) return null;
  const index = babies.findIndex((b) => b.id === current.id);
  const titleOf = (b: Baby) => babyTitle(b, babies.indexOf(b));
  const both = twins.map(titleOf).join(' & ');
  const showing = together.length > 1 ? together : [current];
  const label = together.length > 1 ? both : babyTitle(current, index);
  return (
    <MenuView
      actions={[
        ...(twins.length > 1
          ? [{ id: 'together', title: both, state: together.length > 1 ? ('on' as const) : ('off' as const) }]
          : []),
        ...babies.map((b, i) => ({
          id: b.id ?? 'first',
          title: twins.length > 1 && twins.includes(b) ? `Only ${babyTitle(b, i)}` : babyTitle(b, i),
          state: together.length < 2 && b.id === current.id ? ('on' as const) : ('off' as const),
        })),
        { id: 'manage', title: 'Babies…', image: 'person.2' },
      ]}
      onPressAction={({ nativeEvent }) => {
        const id = nativeEvent.event;
        if (id === 'manage') router.push('/babies');
        else if (id === 'together') chooseTogether();
        else switchBaby(id === 'first' ? null : id);
      }}
    >
      {/* A plain view (the menu takes the touch itself): 44 pt tall to tap, a 32 pt pill to see. */}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Showing ${label}`}
        accessibilityHint="Choose which baby to show and log for"
        style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.near,
            height: 32,
            paddingLeft: SPACE.part,
            paddingRight: SPACE.inset,
            borderRadius: 16,
            backgroundColor: c.wash,
          }}
        >
          <View style={{ flexDirection: 'row' }}>
            {showing.map((b, i) => (
              <View
                key={b.id ?? 'first'}
                style={{ marginLeft: i ? -SPACE.near : 0, borderRadius: 14, borderWidth: 2, borderColor: c.wash }}
              >
                <BabyMark baby={b} size={24} />
              </View>
            ))}
          </View>
          <Text variant="subheadline" weight={600} numberOfLines={1}>
            {label}
          </Text>
          <View style={{ transform: [{ rotate: '90deg' }] }}>
            <Icon name="chevron" text="footnote" color={c.ink} />
          </View>
        </View>
      </View>
    </MenuView>
  );
}
