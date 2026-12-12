// Today's since strip and Diaper buttons.
import { router } from 'expo-router';
import { Label } from './Upcoming';
import { useEffect } from 'react';
import { View } from 'react-native';
import Reanimated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { clock, since, time } from '../../data/format';
import { diaperShortTitle, diaperTitle, elapsed, runningSide, sideName, totalSeconds, type DiaperKind } from '../../data/model';
import type { EventEntry, FeedEntry } from '../../data/schema';
import type { NapGuess } from '../../data/sleep';
import { DiaperGlyph, Hairline, LineButton, SectionHead, useNow } from '../../ui/components';
import { Icon, sideColor, solid, Text, TILE, usePalette, useReduceMotion } from '../../ui/theme';

/** Time since the last feed, pee and poop, under one quiet label. While feeding, the first column is the feed's clock.
 * When sleep is being logged and the baby is up, a Sleep column says how long since they woke, with the likely nap
 * (from their own wake windows) under it. No glyphs: the Diaper buttons right below carry pee and poop's colors. */
export function SinceStrip(p: {
  lastFeed: FeedEntry | undefined;
  lastBottle: EventEntry | undefined;
  runningBottle: EventEntry | undefined;
  activeFeed: FeedEntry | undefined;
  lastPee: number | undefined;
  lastPoop: number | undefined;
  /** When the next feed is due, while this phone's feed reminder is on. */
  dueAt: number | null;
  /** When the baby last woke, while they're up and sleep is being logged; else no Sleep column. */
  woke: number | null;
  nap: NapGuess | null;
}) {
  const c = usePalette();
  const feeding = !!(p.activeFeed || p.runningBottle);
  const now = useNow(feeding ? 1000 : 30_000);
  // A bottle counts as a feed for "since", but doesn't change which breast is next.
  const bottleIsLatest = !p.activeFeed && !!p.lastBottle && p.lastBottle.at > (p.lastFeed?.at ?? 0);
  const lastFedAt = bottleIsLatest ? p.lastBottle!.at : p.lastFeed?.at;
  const value = p.activeFeed
    ? clock(totalSeconds(p.activeFeed, now))
    : p.runningBottle
      ? clock(elapsed(p.runningBottle, now))
      : since(lastFedAt, now);
  // While feeding, the caption says so after the Suckle mark in its own color (pine left, amber right,
  // heather bottle), and the side goes on a line of its own: "Feeding · Right" didn't fit beside a Sleep
  // column. A paused feed has no mark.
  const side = p.activeFeed ? runningSide(p.activeFeed) : null;
  const live = side ? sideColor(c, side) : p.runningBottle ? c.heather : null;
  const label = p.activeFeed
    ? 'Feeding'
    : p.runningBottle || bottleIsLatest
      ? 'Bottle'
      : 'Feed';
  return (
    <View>
      <Label title="Since last" />
      <View style={{ flexDirection: 'row' }}>
        <Column
          value={value}
          label={label}
          live={live}
          wide
          note={p.activeFeed ? (side ? sideName(side) : 'Paused') : !feeding && p.dueAt ? `${p.dueAt > now ? 'Due by' : 'Was due'} ${time(p.dueAt)}` : null}
        />
        <Hairline vertical />
        <Column value={since(p.lastPee, now)} label="Pee" />
        <Hairline vertical />
        <Column value={since(p.lastPoop, now)} label="Poop" />
        {p.woke !== null && (
          <>
            <Hairline vertical />
            <Column value={since(p.woke, now)} label="Sleep" note={p.nap ? napNote(p.nap, now) : null} />
          </>
        )}
      </View>
    </View>
  );
}

/** The likely nap, short enough for a column: before the window, in it, or past it. */
const napNote = (nap: NapGuess, now: number) => (now < nap.from ? `Nap ${time(nap.from)}` : now <= nap.to ? 'Nap time' : 'Past nap time');

function Column({ value, label, live, wide, note }: { value: string; label: string; live?: string | null; wide?: boolean; note?: string | null }) {
  return (
    <View
      style={{ flex: wide ? 1.35 : 1, gap: 2, paddingLeft: wide ? 0 : 14 }}
      accessible
      accessibilityLabel={value === '—' ? `No ${label.toLowerCase()} yet` : `${label}, ${value}${note ? `. ${note}` : ''}`}
    >
      <Text size={26} weight={600} figures numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {live && <Suckle color={live} />}
        <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
          {label}
        </Text>
      </View>
      {note && (
        <Text variant="footnote" tone="secondary" figures numberOfLines={1} adjustsFontSizeToFit>
          {note}
        </Text>
      )}
    </View>
  );
}

// The feeding mark: three bars drawn down toward their base, as if by suction, then sprung back.
// A burst of six sucks, each a little softer, then a rest, about the rhythm of a feed. The middle
// bar leads. Still under Reduce Motion.
const SUCKS = [1, 0.96, 0.92, 0.86, 0.8, 0.72];
const SUCK_MS = 800;
const CYCLE_MS = 7000;
const PULL = Easing.bezier(0.7, 0, 0.45, 1); // starts slowly, then gives: a little resistance
const SPRING = Easing.bezier(0.3, 1.6, 0.5, 1); // back up with a small bounce
const BARS = [
  { height: 10, lag: 80 },
  { height: 13, lag: 0 },
  { height: 10, lag: 80 },
];

function Suckle({ color }: { color: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2.5, height: 13 }}>
      {BARS.map((bar, i) => (
        <SuckleBar key={i} height={bar.height} lag={bar.lag} color={color} />
      ))}
    </View>
  );
}

/** One bar, on Reanimated (React Native's own Animated loops warn "onAnimatedValueUpdate with no listeners" on iOS). */
function SuckleBar({ height, lag, color }: { height: number; lag: number; color: string }) {
  const reduce = useReduceMotion();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (reduce) {
      cancelAnimation(scale);
      scale.value = 1;
      return;
    }
    const sucks = SUCKS.flatMap((amp) => [
      withTiming(1 - 0.55 * amp, { duration: SUCK_MS * 0.55, easing: PULL }),
      withTiming(1, { duration: SUCK_MS * 0.45, easing: SPRING }),
    ]);
    const rest = withDelay(CYCLE_MS - lag - SUCKS.length * SUCK_MS, withTiming(1, { duration: 0 }));
    scale.value = withRepeat(withSequence(withDelay(lag, sucks[0]), ...sucks.slice(1), rest), -1);
    return () => cancelAnimation(scale);
  }, [reduce, scale, lag]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: scale.value }] }));
  return <Reanimated.View style={[{ width: 3, height, borderRadius: 1.5, backgroundColor: color, transformOrigin: 'bottom' }, style]} />;
}

/** The Diaper heading, then pee and poop as the two big buttons (the common taps), with both as a bar under them. */
export function DiaperSection({ lastPee, lastPoop }: { lastPee: number | undefined; lastPoop: number | undefined }) {
  const c = usePalette();
  const pee = lastPee ?? 0;
  const poop = lastPoop ?? 0;
  const sub = !pee && !poop ? 'Not logged yet' : pee === poop ? `Pee and poop at ${time(pee)}` : pee > poop ? `Pee at ${time(pee)}` : `Poop at ${time(poop)}`;
  const open = (k: DiaperKind) => router.push({ pathname: '/diaper', params: { type: k } });
  const big = (k: 'pee' | 'poop', color: string) => (
    <LineButton
      look={{ kind: 'solid', color }}
      style={{ flex: 1, minHeight: 96, borderRadius: TILE, paddingHorizontal: 18 }}
      onPress={() => open(k)}
      accessibilityLabel={`Log ${diaperTitle(k).toLowerCase()}`}
      accessibilityHint="Opens a sheet to set the time and amount"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name={k} role="solo" text="title3" color={solid(c, color).ink} />
        <Text variant="title3" weight={600} color={solid(c, color).ink}>
          {diaperShortTitle(k)}
        </Text>
      </View>
    </LineButton>
  );
  return (
    <View>
      <SectionHead title="Diaper" sub={sub} />
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {big('pee', c.rain)}
          {big('poop', c.bark)}
        </View>
        <LineButton
          style={{ minHeight: 52, borderRadius: 14, alignItems: 'center' }}
          onPress={() => open('both')}
          accessibilityLabel={`Log ${diaperTitle('both').toLowerCase()}`}
          accessibilityHint="Opens a sheet to set the time and amount"
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <DiaperGlyph kind="both" role="lead" text="body" />
            <Text variant="body" weight={600}>
              {diaperShortTitle('both')}
            </Text>
          </View>
        </LineButton>
      </View>
    </View>
  );
}
