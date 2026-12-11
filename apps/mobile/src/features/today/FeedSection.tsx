// Feeding: nursing on either side, or a bottle.
// Idle, it offers the side to start on. While nursing, each side
// keeps its own clock in a tile: tap a side to switch to it, the running one to pause.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Animated, Easing, Pressable, View } from 'react-native';
import { contentsTitle } from '../../data/describe';
import { clock, duration, time } from '../../data/format';
import { elapsed, lastSide, other, runningSide, sideName, sideSeconds } from '../../data/model';
import type { EventEntry, FeedEntry, Side } from '../../data/schema';
import * as Tracker from '../../data/tracker';
import { ButtonLabel, LineButton, SideHeart, tap, useNow } from '../../ui/components';
import { tint } from '../../ui/palette';
import { Icon, sideColor, solid, Text, TILE, usePalette, useReduceMotion } from '../../ui/theme';

type Props = {
  feed: FeedEntry | undefined;
  lastFeed: FeedEntry | undefined;
  lastBottle: EventEntry | undefined;
  runningBottle: EventEntry | undefined;
};

export function FeedSection(p: Props) {
  if (p.feed) return <Active feed={p.feed} />;
  if (p.runningBottle) return <BottleRunning bottle={p.runningBottle} />;
  return <Idle {...p} />;
}

function start(side: Side) {
  Tracker.tap(side);
  tap();
}

// MARK: Idle

function Idle({ lastFeed }: Props) {
  const c = usePalette();
  const next = Tracker.suggested();
  const leftOff = !!lastFeed && lastSide(lastFeed) === next;

  const startOther = () => {
    if (!lastFeed) return start(other(next));
    // Starting off the suggested side is allowed, but asked about, since the sides take turns leading.
    Alert.alert(`Start on ${sideName(other(next))}?`, `The last feed finished on ${sideName(next)}, so ${sideName(next)} is up next.`, [
      { text: `Start ${sideName(other(next))}`, onPress: () => start(other(next)) },
      { text: `Start ${sideName(next)}`, onPress: () => start(next) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  // No heading: the since strip says how long ago, and the Start tile which side was last.
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'stretch' }}>
        <LineButton
          look={{ kind: 'solid', color: sideColor(c, next) }}
          style={{ flex: 2.2, minHeight: 76, borderRadius: TILE, paddingHorizontal: 16 }}
          onPress={() => start(next)}
          accessibilityLabel={`Start ${sideName(next).toLowerCase()} side`}
          accessibilityHint={
            !lastFeed ? 'First feed' : leftOff ? 'Suggested: the last feed finished on this side' : 'Suggested: the last feed used only the other side'
          }
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name="play" role="lead" color={solid(c, sideColor(c, next)).ink} />
            <View style={{ flexShrink: 1 }}>
              <Text size={19} weight={600} color={solid(c, sideColor(c, next)).ink} numberOfLines={1}>
                Start {sideName(next)}
              </Text>
              <Text variant="footnote" color={c.night ? c.ink : c.paper} style={{ opacity: c.night ? 1 : 0.8 }} numberOfLines={1}>
                {!lastFeed ? 'First feed' : leftOff ? 'Where you left off' : `Only ${sideName(other(next)).toLowerCase()} last time`}
              </Text>
            </View>
          </View>
        </LineButton>

        <SmallAction
          glyph="play"
          color={sideColor(c, other(next))}
          title={sideName(other(next))}
          onPress={startOther}
          label={`Start ${sideName(other(next)).toLowerCase()} side instead`}
          hint={lastFeed ? `Asks first, since ${sideName(next).toLowerCase()} is up next` : undefined}
        />
        <SmallAction
          glyph="bottle"
          color={c.heather}
          title="Bottle"
          onPress={() => router.push({ pathname: '/event', params: { kind: 'bottle' } })}
          label="Log a bottle"
          hint="Opens a sheet to pick the contents and amount"
        />
      </View>
    </View>
  );
}

function SmallAction(p: { glyph: 'play' | 'bottle'; color: string; title: string; onPress: () => void; label: string; hint?: string }) {
  return (
    <LineButton
      look={{ kind: 'tinted', colors: [p.color] }}
      style={{ flex: 1, minHeight: 76, borderRadius: TILE, alignItems: 'center', paddingHorizontal: 4 }}
      onPress={p.onPress}
      accessibilityLabel={p.label}
      accessibilityHint={p.hint}
    >
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Icon name={p.glyph} role="solo" text="subheadline" color={p.color} />
        <Text variant="subheadline">
          {p.title}
        </Text>
      </View>
    </LineButton>
  );
}

// MARK: Active

function Active({ feed }: { feed: FeedEntry }) {
  const c = usePalette();
  const now = useNow(1000);
  const discard = () =>
    Alert.alert('Discard this feed?', undefined, [
      { text: 'Discard feed', style: 'destructive', onPress: () => Tracker.discardActiveFeed() },
      { text: 'Cancel', style: 'cancel' },
    ]);
  // The side tiles are the timer; Done and Discard sit under them.
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <SideTile side="left" feed={feed} now={now} />
        <SideTile side="right" feed={feed} now={now} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <LineButton
          look={{ kind: 'solid', color: c.moss }}
          style={{ flex: 1.4, minHeight: 52, borderRadius: 14 }}
          onPress={() => {
            Tracker.finish();
            tap();
          }}
          accessibilityHint={`Saves the feed, started ${time(feed.at)}`}
        >
          <ButtonLabel title="Done" glyph="check" color={solid(c, c.moss).ink} center />
        </LineButton>
        <LineButton style={{ flex: 1, minHeight: 52, borderRadius: 14 }} onPress={discard} accessibilityLabel="Discard feed">
          <ButtonLabel title="Discard" center />
        </LineButton>
      </View>
    </View>
  );
}

/** A side's cup and name over its time, and what a tap does: switch to it, or pause it. */
function SideTile({ side, feed, now }: { side: Side; feed: FeedEntry; now: number }) {
  const c = usePalette();
  const running = runningSide(feed) === side;
  const seconds = sideSeconds(feed, side, now);
  const color = sideColor(c, side);
  const ink = running ? solid(c, color).ink : color;
  return (
    <Pressable
      onPress={() => start(side)}
      accessibilityRole="button"
      accessibilityLabel={`${sideName(side)} side`}
      accessibilityValue={{ text: running ? `Running, ${duration(seconds)}` : duration(seconds) }}
      accessibilityHint={running ? 'Pauses the timer' : 'Switches to this side'}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 12,
        minHeight: 96,
        borderRadius: TILE,
        backgroundColor: running ? solid(c, color).fill : tint(color, pressed),
        // At Midnight both sides are tints, so the running one also gets an outline.
        borderWidth: c.night ? 1.5 : 0,
        borderColor: running ? color : 'transparent',
        opacity: pressed && running ? 0.85 : 1,
      })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <SideHeart side={side} role="lead" text="subheadline" tintColor={running ? solid(c, color).ink : undefined} />
          <Text variant="subheadline" weight={600} color={ink}>
            {sideName(side)}
          </Text>
        </View>
        <Text size={32} weight={600} figures color={ink} numberOfLines={1} adjustsFontSizeToFit>
          {clock(seconds)}
        </Text>
      </View>
      <View style={{ opacity: 0.8 }}>
        <Icon name={running ? 'pause' : 'play'} role="solo" text="footnote" color={ink} />
      </View>
    </Pressable>
  );
}

// MARK: Bottle being timed

function BottleRunning({ bottle }: { bottle: EventEntry }) {
  const c = usePalette();
  const now = useNow(1000);
  const discard = () =>
    Alert.alert('Discard this bottle?', undefined, [
      { text: 'Discard bottle', style: 'destructive', onPress: () => Tracker.discardBottle() },
      { text: 'Cancel', style: 'cancel' },
    ]);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ flex: 1, gap: 2 }} accessible>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.berry }} />
            <Text variant="subheadline" weight={600} color={c.heather}>
              Bottle{bottle.contents ? ` of ${contentsTitle(bottle.contents).toLowerCase()}` : ''}
            </Text>
          </View>
          <Text size={44} weight={500} figures>
            {clock(elapsed(bottle, now))}
          </Text>
        </View>
        <TippingBottle />
      </View>
      <Text variant="footnote" tone="secondary">
        Started {time(bottle.at)}
      </Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <LineButton
          style={{ flex: 1 }}
          look={{ kind: 'solid', color: c.heather }}
          onPress={() => router.push({ pathname: '/event', params: { id: bottle.id } })}
          accessibilityHint="Stops the timer and asks how much was fed"
        >
          <ButtonLabel title="Done" glyph="check" color={solid(c, c.heather).ink} center />
        </LineButton>
        <LineButton onPress={discard} accessibilityLabel="Discard bottle">
          <Icon name="trash" role="solo" text="subheadline" color={c.secondary} />
        </LineButton>
      </View>
    </View>
  );
}

/** The bottle tips back and forth while it's being fed. Still with Reduce Motion, and at Midnight. */
function TippingBottle() {
  const c = usePalette();
  const reduce = useReduceMotion() || c.night;
  const [angle] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) {
      angle.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(angle, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(angle, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, angle]);
  const rotate = angle.interpolate({ inputRange: [0, 1], outputRange: reduce ? ['0deg', '0deg'] : ['-24deg', '-8deg'] });
  return (
    <Animated.View style={{ marginBottom: 8, transform: [{ rotate }], transformOrigin: 'bottom' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Icon name="bottle" size={34} color={c.heather} />
    </Animated.View>
  );
}
