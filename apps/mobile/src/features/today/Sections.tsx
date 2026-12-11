// Today's since strip and Diaper buttons.
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { clock, since } from '../../data/format';
import { DIAPER_KINDS, diaperShortTitle, diaperTitle, elapsed, totalSeconds, type DiaperKind } from '../../data/model';
import type { EventEntry, FeedEntry, Side } from '../../data/schema';
import { DiaperGlyph, Hairline, LineButton, SideHeart, useNow } from '../../ui/components';
import { Icon, Text, TILE, usePalette } from '../../ui/theme';

/** Time since the last feed, pee and poop. While feeding, the first column is the feed's clock. */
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
  const label = p.activeFeed ? 'Feeding' : p.runningBottle ? 'Bottle' : bottleIsLatest ? 'Since bottle' : 'Since feed';
  let side: Side | null = null;
  if (!bottleIsLatest && (!p.runningBottle || p.activeFeed)) {
    side = p.activeFeed
      ? (p.activeFeed.segments.find((s) => s.end === null)?.side ?? p.activeFeed.segments.at(-1)?.side ?? null)
      : (p.lastFeed?.segments.at(-1)?.side ?? null);
  }
  return (
    <View style={{ flexDirection: 'row' }}>
      <Column value={value} color={feeding ? c.berry : c.ink} wide>
        <Text variant="footnote" tone="secondary">
          {label}
        </Text>
        {side && (
          <>
            <Text variant="footnote" tone="secondary">
              ·
            </Text>
            <SideHeart side={side} text="footnote" />
          </>
        )}
      </Column>
      <Hairline vertical />
      <Column value={since(p.lastPee, now)}>
        <Icon name="pee" text="footnote" color={c.rain} />
        <Text variant="footnote" tone="secondary">
          Since pee
        </Text>
      </Column>
      <Hairline vertical />
      <Column value={since(p.lastPoop, now)}>
        <Icon name="poop" text="footnote" color={c.bark} />
        <Text variant="footnote" tone="secondary">
          Since poop
        </Text>
      </Column>
    </View>
  );
}

function Column({ value, color, wide, children }: { value: string; color?: string; wide?: boolean; children: ReactNode }) {
  return (
    <View style={{ flex: wide ? 1.35 : 1, gap: 4, paddingHorizontal: 12 }} accessible>
      <Text size={26} weight={600} figures color={color} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{children}</View>
    </View>
  );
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
