// Today's since strip and Diaper buttons.
import { router } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Reanimated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { clock, since, time } from '../../data/format';
import { diaperShortTitle, diaperTitle, elapsed, feedingLabel, nextStartSide, runningSide, sideName, totalSeconds, type DiaperKind } from '../../data/model';
import type { EventEntry, FeedEntry } from '../../data/schema';
import { DiaperGlyph, Hairline, LineButton, SectionHead, useNow } from '../../ui/components';
import { Icon, sideColor, solid, Text, TILE, usePalette, useReduceMotion } from '../../ui/theme';

/** Two columns that read as sentences: "3h 26m / since feed / At 2:26 PM · left next", and the same for the
 * diaper (pee and poop as one: the Diaper buttons right below tell them apart). While feeding, the first column
 * is the feed's clock. Sleep isn't here: it's logged as it happens or not at all, so a "since sleep" figure is
 * often wrong, and a running sleep already has its timer at the top of Today. No glyphs. */
export function SinceStrip(p: {
  lastFeed: FeedEntry | undefined;
  lastBottle: EventEntry | undefined;
  runningBottle: EventEntry | undefined;
  activeFeed: FeedEntry | undefined;
  lastPee: number | undefined;
  lastPoop: number | undefined;
  /** When the next feed is due, while this phone's feed reminder is on. */
  dueAt: number | null;
}) {
  const c = usePalette();
  const feeding = !!(p.activeFeed || p.runningBottle);
  const now = useNow(feeding ? 1000 : 30_000);
  return (
    <View style={{ flexDirection: 'row' }}>
      {p.activeFeed ? (
        // A paused feed has no mark.
        <Column value={clock(totalSeconds(p.activeFeed, now))} line={feedingLabel(p.activeFeed)} live={activeColor(c, p.activeFeed)} note={`Started ${time(p.activeFeed.at)}`} />
      ) : p.runningBottle ? (
        <Column value={clock(elapsed(p.runningBottle, now))} line="Bottle" live={c.heather} note={`Started ${time(p.runningBottle.at)}`} />
      ) : (
        <FeedColumn {...p} now={now} />
      )}
      <Hairline vertical />
      <DiaperColumn pee={p.lastPee} poop={p.lastPoop} now={now} />
    </View>
  );
}

/** A since figure that reads before "since feed": "0m" for the first minute, not "just now". */
const figure = (at: number, now: number) => (now - at < 60_000 ? '0m' : since(at, now));

const activeColor = (c: ReturnType<typeof usePalette>, f: FeedEntry) => {
  const side = runningSide(f);
  return side ? sideColor(c, side) : null;
};

/** Between feeds: since the last feed or bottle (a bottle counts as a feed but doesn't change which breast is
 * next), when it was or when the next is due, and the side to start on. */
function FeedColumn(p: { lastFeed: FeedEntry | undefined; lastBottle: EventEntry | undefined; dueAt: number | null; now: number }) {
  const c = usePalette();
  const bottleIsLatest = !!p.lastBottle && p.lastBottle.at > (p.lastFeed?.at ?? 0);
  const at = bottleIsLatest ? p.lastBottle!.at : p.lastFeed?.at;
  if (at === undefined) return <Column value="—" line="since feed" note="No feed yet" />;
  const glyph = bottleIsLatest ? <Icon name="bottle" role="lead" text="subheadline" color={c.heather} /> : <Icon name="nursing" role="lead" text="subheadline" />;
  const next = nextStartSide(p.lastFeed);
  const when = p.dueAt ? `${p.dueAt > p.now ? 'Due by' : 'Was due'} ${time(p.dueAt)}` : `${bottleIsLatest ? 'Bottle at' : 'At'} ${time(at)}`;
  return (
    <Column
      value={figure(at, p.now)}
      line="since feed"
      glyph={glyph}
      note={
        <>
          {when} ·{' '}
          <Text variant="footnote" weight={600} color={sideColor(c, next)}>
            {sideName(next).toLowerCase()} next
          </Text>
        </>
      }
      spoken={`${when}, ${sideName(next).toLowerCase()} next`}
    />
  );
}

/** Since the last change, pee or poop: "At 3:10 PM · pee and poop", or the latest kind and how long since the other. */
function DiaperColumn({ pee, poop, now }: { pee: number | undefined; poop: number | undefined; now: number }) {
  if (pee === undefined && poop === undefined) return <Column value="—" line="since diaper" note="No diaper yet" divided />;
  const latest = Math.max(pee ?? 0, poop ?? 0);
  const kind: DiaperKind = pee === poop ? 'both' : latest === pee ? 'pee' : 'poop';
  const note =
    pee === poop
      ? `At ${time(latest)} · pee and poop`
      : pee === undefined || poop === undefined
        ? `At ${time(latest)} · ${pee === undefined ? 'poop' : 'pee'}`
        : pee > poop
          ? `Pee · poop ${since(poop, now)}`
          : `Poop · pee ${since(pee, now)}`;
  return <Column value={figure(latest, now)} line="since diaper" glyph={<DiaperGlyph kind={kind} role="lead" text="subheadline" />} note={note} divided />;
}

/** The figure, then what it is after a small glyph of the last one (nursing or bottle; pee, poop or both), or a
 * running feed's name after its Suckle mark, then one secondary line. Fixed
 * sizes: nothing shrinks to fit, so both columns always match. */
function Column({ value, line, live, glyph, note, spoken, divided }: { value: string; line: string; live?: string | null; glyph?: ReactNode; note: ReactNode; spoken?: string; divided?: boolean }) {
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 2, paddingLeft: divided ? 16 : 0 }} accessible accessibilityLabel={`${value === '—' ? 'Nothing' : value} ${line}. ${spoken ?? note}`}>
      <Text size={34} weight={600} figures numberOfLines={1}>
        {value}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {live ? <Suckle color={live} /> : glyph}
        <Text variant="subheadline" weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
          {line}
        </Text>
      </View>
      <Text variant="footnote" tone="secondary" figures numberOfLines={2}>
        {note}
      </Text>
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
