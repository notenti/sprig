// The + sheet: everything Today doesn't show, one tap each. Sleep and tummy time start their timer now; the rest
// open their editor at now. "From earlier" adds anything, feeds and diapers too, at a past time.
import { MenuView } from '@expo/ui/community/menu';
import { router } from 'expo-router';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KIND_TITLES } from '../data/describe';
import { clock } from '../data/format';
import { KIND_ORDER } from '../data/groups';
import { useEntries } from '../data/log';
import { elapsed } from '../data/model';
import { lastEvent, runningEvent } from '../data/queries';
import type { EventKind } from '../data/schema';
import * as Tracker from '../data/tracker';
import { lastCaption } from '../features/today/Upcoming';
import { tap, useNow } from '../ui/components';
import { CORNER, Icon, kindColor, Text, usePalette } from '../ui/theme';

/** In the + menu's order: timers first, then care, then health. Bottles start from Today's Feed tiles. */
const KINDS: EventKind[] = ['tummyTime', 'sleep', 'pump', 'bath', 'solids', 'potty', 'medicine', 'temperature', 'growth'];
const TIMERS = new Set<EventKind>(['tummyTime', 'sleep']);

export default function Add() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const log = useEntries();
  const now = useNow(1000);
  return (
    // An iOS form sheet with a scroll view holds exactly the header and the scroll view (see Form.tsx).
    <>
      <View collapsable={false} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8, backgroundColor: c.paper }}>
        <Text variant="title3" weight={600} accessibilityRole="header" style={{ flex: 1 }}>
          Log now
        </Text>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={8}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.wash, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" role="solo" color={c.ink} />
        </Pressable>
      </View>
      <ScrollView style={{ backgroundColor: c.paper }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 24, gap: 16 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {KINDS.map((kind) => {
            const running = TIMERS.has(kind) ? runningEvent(log, kind) : undefined;
            const title = KIND_TITLES[kind];
            const caption = running ? `Running ${clock(elapsed(running, now))}` : TIMERS.has(kind) ? 'Starts now' : lastCaption(lastEvent(log, kind), now);
            const label = running ? `Edit the ${title.toLowerCase()} timer` : TIMERS.has(kind) ? `Start ${title.toLowerCase()}` : `Log ${title.toLowerCase()}`;
            return (
              <Pressable
                key={kind}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => {
                  if (running) return router.replace({ pathname: '/event', params: { id: running.id } });
                  if (TIMERS.has(kind)) {
                    Tracker.startTimer(kind as 'tummyTime' | 'sleep');
                    tap();
                    return router.back();
                  }
                  router.replace({ pathname: '/event', params: { kind } });
                }}
                style={({ pressed }) => ({
                  flexBasis: '31%',
                  flexGrow: 1,
                  minHeight: 96,
                  padding: 12,
                  borderRadius: CORNER,
                  backgroundColor: pressed ? c.hairline : c.wash,
                  justifyContent: 'space-between',
                  gap: 8,
                })}
              >
                <Icon name={kind} role="lead" text="title3" color={running ? c.berry : kindColor(c, kind)} />
                <View style={{ gap: 2 }}>
                  <Text variant="subheadline" weight={600} numberOfLines={1} adjustsFontSizeToFit>
                    {title}
                  </Text>
                  <Text variant="footnote" color={running ? c.berry : c.secondary} figures numberOfLines={1}>
                    {caption}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        <FromEarlier />
      </ScrollView>
    </>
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
} as const satisfies Record<'feed' | 'diaper' | EventKind, string>;

/** Anything from earlier: a past feed, a diaper, or any other kind, in group order. */
function FromEarlier() {
  const c = usePalette();
  // The native menu sizes itself to what it holds, so its button takes the sheet's width outright.
  const width = useWindowDimensions().width - 32;
  const actions = KIND_ORDER.map((k) => ({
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
        if (id === 'feed') router.replace('/feed');
        else if (id === 'diaper') router.replace({ pathname: '/diaper', params: { type: 'pee' } });
        else router.replace({ pathname: '/event', params: { kind: id as EventKind } });
      }}
    >
      {/* A plain view: the menu takes the touch itself, so a Pressable here would swallow it. */}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel="Add something from earlier"
        accessibilityHint="Pick a kind, then its time"
        style={{ width, minHeight: 52, borderRadius: CORNER, backgroundColor: c.wash, paddingHorizontal: 14, justifyContent: 'center' }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="history" text="body" color={c.moss} />
          <Text variant="body" weight={500} style={{ flex: 1 }}>
            Add something from earlier
          </Text>
          <Icon name="chevron" text="footnote" color={c.tertiary} />
        </View>
      </View>
    </MenuView>
  );
}
