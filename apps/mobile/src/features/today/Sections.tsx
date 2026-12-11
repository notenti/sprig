// Today's since strip and Diaper buttons.
import { router } from 'expo-router';
import { Label } from './Upcoming';
import { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import { clock, since } from '../../data/format';
import { DIAPER_KINDS, diaperShortTitle, diaperTitle, elapsed, runningSide, sideName, totalSeconds, type DiaperKind } from '../../data/model';
import type { EventEntry, FeedEntry } from '../../data/schema';
import { DiaperGlyph, Hairline, LineButton, useNow } from '../../ui/components';
import { sideColor, Text, TILE, usePalette, useReduceMotion } from '../../ui/theme';

/** Time since the last feed, pee and poop, under one quiet label. While feeding, the first column is the feed's clock.
 * No glyphs: the Diaper buttons right below carry pee and poop's colors. */
export function SinceStrip(p: {
  lastFeed: FeedEntry | undefined;
  lastBottle: EventEntry | undefined;
  runningBottle: EventEntry | undefined;
  activeFeed: FeedEntry | undefined;
  lastPee: number | undefined;
  lastPoop: number | undefined;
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
  // While feeding, the caption names what's running, after a breathing dot in its own color (pine left,
  // amber right, heather bottle). A paused feed has no dot.
  const side = p.activeFeed ? runningSide(p.activeFeed) : null;
  const live = side ? sideColor(c, side) : p.runningBottle ? c.heather : null;
  const label = p.activeFeed
    ? side
      ? `${sideName(side)} side`
      : 'Paused'
    : p.runningBottle || bottleIsLatest
      ? 'Bottle'
      : 'Feed';
  return (
    <View>
      <Label title="Since last" />
      <View style={{ flexDirection: 'row' }}>
        <Column value={value} label={label} live={live} wide />
        <Hairline vertical />
        <Column value={since(p.lastPee, now)} label="Pee" />
        <Hairline vertical />
        <Column value={since(p.lastPoop, now)} label="Poop" />
      </View>
    </View>
  );
}

function Column({ value, label, live, wide }: { value: string; label: string; live?: string | null; wide?: boolean }) {
  return (
    <View
      style={{ flex: wide ? 1.35 : 1, gap: 2, paddingLeft: wide ? 0 : 14 }}
      accessible
      accessibilityLabel={value === '—' ? `No ${label.toLowerCase()} yet` : `${label}, ${value}`}
    >
      <Text size={26} weight={600} figures numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {live && <LiveDot color={live} />}
        <Text variant="footnote" tone="secondary">
          {label}
        </Text>
      </View>
    </View>
  );
}

/** A small dot that breathes while something runs; still under Reduce Motion. */
function LiveDot({ color }: { color: string }) {
  const reduce = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduce) {
      opacity.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.3, duration: 900, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, opacity]);
  return <Animated.View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, opacity }} />;
}

/** Pee, poop or both. No heading: the since strip already says how long since each. */
export function DiaperSection() {
  const c = usePalette();
  const looks: Record<DiaperKind, string[]> = { pee: [c.rain], poop: [c.bark], both: [c.rain, c.bark] };
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {DIAPER_KINDS.map((k) => (
        <LineButton
          key={k}
          look={{ kind: 'tinted', colors: looks[k] }}
          style={{ flex: 1, minHeight: 76, borderRadius: TILE, alignItems: 'center' }}
          onPress={() => router.push({ pathname: '/diaper', params: { type: k } })}
          accessibilityLabel={`Log ${diaperTitle(k).toLowerCase()}`}
          accessibilityHint="Opens a sheet to set the time and amount"
        >
          <View style={{ alignItems: 'center', gap: 6 }}>
            <DiaperGlyph kind={k} role="solo" text="subheadline" />
            <Text variant="subheadline" weight={500}>
              {diaperShortTitle(k)}
            </Text>
          </View>
        </LineButton>
      ))}
    </View>
  );
}
