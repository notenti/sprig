// The + sheet: everything Today doesn't show, one tap each. Sleep and tummy time are big tiles that start their
// timer now; the rest are rows that open their editor at now. "From earlier" adds anything, feeds and diapers too, at a past time.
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
import { Hairline, tap, useNow } from '../ui/components';
import { CORNER, Icon, kindColor, Text, TILE, usePalette } from '../ui/theme';

/** Timers start at once, so they're the big tiles; everything else opens its editor, as rows. Bottles start from Today's Feed tiles. */
const TIMERS: ('tummyTime' | 'sleep')[] = ['tummyTime', 'sleep'];
const OTHERS: EventKind[] = ['pump', 'bath', 'solids', 'potty', 'medicine', 'temperature', 'growth'];

export default function Add() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  return (
    // An iOS form sheet with a scroll view holds exactly the header and the scroll view (see Form.tsx).
    <>
      <View collapsable={false} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4, backgroundColor: c.paper }}>
        <Text variant="title2" weight={700} accessibilityRole="header" style={{ flex: 1 }}>
          Log now
        </Text>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.wash, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" role="solo" color={c.ink} />
        </Pressable>
      </View>
      <ScrollView style={{ backgroundColor: c.paper }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 24 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {TIMERS.map((kind) => (
            <TimerTile key={kind} kind={kind} />
          ))}
        </View>
        <View style={{ height: 12 }} />
        {OTHERS.map((kind) => (
          <View key={kind}>
            <Hairline />
            <KindRow kind={kind} />
          </View>
        ))}
        <Hairline />
        <View style={{ height: 16 }} />
        <FromEarlier />
      </ScrollView>
    </>
  );
}

/** Sleep or tummy time: starts now, in one tap. While one runs, its tile is outlined (live) and opens it. */
function TimerTile({ kind }: { kind: 'tummyTime' | 'sleep' }) {
  const c = usePalette();
  const log = useEntries();
  const now = useNow(1000);
  const running = runningEvent(log, kind);
  const title = KIND_TITLES[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={running ? `${title}, running ${clock(elapsed(running, now))}` : `Start ${title.toLowerCase()}`}
      accessibilityHint={running ? 'Opens the timer' : 'Starts the timer now'}
      onPress={() => {
        if (running) return router.replace({ pathname: '/event', params: { id: running.id } });
        Tracker.startTimer(kind);
        tap();
        router.back();
      }}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 96,
        padding: 14,
        borderRadius: TILE,
        backgroundColor: pressed ? c.hairline : c.wash,
        borderWidth: running ? 2 : 0,
        borderColor: c.ink,
        justifyContent: 'space-between',
        gap: 8,
      })}
    >
      <Icon name={kind} role="solo" text="title3" color={c.ink} />
      <View style={{ gap: 2 }}>
        <Text variant="title3" weight={600} numberOfLines={1} adjustsFontSizeToFit>
          {title}
        </Text>
        <Text variant="footnote" weight={running ? 600 : 400} tone={running ? 'ink' : 'secondary'} figures numberOfLines={1}>
          {running ? `Running ${clock(elapsed(running, now))}` : 'Starts now'}
        </Text>
      </View>
    </Pressable>
  );
}

/** Any other kind: opens its editor at now. The detail says when it was last logged. */
function KindRow({ kind }: { kind: EventKind }) {
  const c = usePalette();
  const log = useEntries();
  const now = useNow(60_000);
  const title = KIND_TITLES[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Log ${title.toLowerCase()}`}
      onPress={() => router.replace({ pathname: '/event', params: { kind } })}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: 6, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.wash, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={kind} role="lead" text="subheadline" color={kindColor(c, kind)} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="subheadline" weight={600}>
          {title}
        </Text>
        <Text variant="footnote" tone="secondary" figures numberOfLines={1}>
          {lastCaption(lastEvent(log, kind), now)}
        </Text>
      </View>
      <Icon name="plus" text="body" color={c.tertiary} />
    </Pressable>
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
  const width = useWindowDimensions().width - 40;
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
