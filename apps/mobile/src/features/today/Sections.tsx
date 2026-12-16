// Today's since strip.
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Reanimated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { duration, since, sinceFigure, time } from '../../data/format';
import {
  elapsed,
  feedingLabel,
  nextStartSide,
  runningSide,
  sideName,
  totalSeconds,
  type DiaperKind,
} from '../../data/model';
import type { DiaperEntry, EventEntry, FeedEntry } from '../../data/schema';
import { DiaperGlyph, Hairline, useNow } from '../../ui/components';
import { Icon, sideColor, Text, usePalette, useReduceMotion, SPACE } from '../../ui/theme';
import { Rolling } from '../../ui/rolling';
import { entryTime } from '../../data/zone';

/** Two columns that read as sentences: "3h 26m / since feed / At 2:26 PM · left next", and the same for the
 * diaper (pee and poop as one: the Diaper buttons right below tell them apart). While feeding, the first column
 * is how long the feed has run, in whole minutes: the side's tile right below is the clock that ticks seconds, and
 * two of them ticking side by side pull the eye. Its note is how long after the last feed it began. Sleep isn't here: it's logged as it happens or not at all, so a "since sleep" figure is
 * often wrong, and a running sleep already has its timer at the top of Today. No glyphs. */
export function SinceStrip(p: {
  lastFeed: FeedEntry | undefined;
  lastBottle: EventEntry | undefined;
  runningBottle: EventEntry | undefined;
  activeFeed: FeedEntry | undefined;
  lastPee: number | undefined;
  lastPoop: number | undefined;
  /** The latest diaper's time as written ("11:10 AM EST" when it's from another clock: data/zone.ts). */
  diaperAt?: string;
  /** While potty training, the second column is "since pee" (when to try the potty next), not "since diaper". */
  potty: { lastPee: EventEntry | DiaperEntry | undefined } | null;
  /** When the next feed is due, while this phone's feed reminder is on. */
  dueAt: number | null;
}) {
  const c = usePalette();
  const feeding = !!(p.activeFeed || p.runningBottle);
  // Every second through a feed's first minute (it counts seconds then), then every few.
  const [fast, setFast] = useState(true);
  const now = useNow(!feeding ? 30_000 : fast ? 1000 : 5000);
  const running = p.activeFeed ? totalSeconds(p.activeFeed, now) : p.runningBottle ? elapsed(p.runningBottle, now) : 0;
  if (fast !== running < 60) setFast(running < 60);
  // The feed or bottle before this one (a running bottle is also the latest bottle, so not that one).
  const bottle = p.lastBottle && p.lastBottle.id !== p.runningBottle?.id ? p.lastBottle.at : 0;
  const prev = Math.max(p.lastFeed?.at ?? 0, bottle);
  const after = (at: number) =>
    prev > 0 && prev < at ? `${since(prev, at)} after the last feed` : `Started ${time(at)}`;
  return (
    <View style={{ flexDirection: 'row' }}>
      {p.activeFeed ? (
        // A paused feed has no mark.
        <Column
          value={minutes(totalSeconds(p.activeFeed, now))}
          n={totalSeconds(p.activeFeed, now)}
          ticking
          line={feedingLabel(p.activeFeed)}
          live={activeColor(c, p.activeFeed)}
          note={after(p.activeFeed.at)}
        />
      ) : p.runningBottle ? (
        <Column
          value={minutes(elapsed(p.runningBottle, now))}
          n={elapsed(p.runningBottle, now)}
          ticking
          line="Bottle"
          live={c.heather}
          note={after(p.runningBottle.at)}
        />
      ) : (
        <FeedColumn {...p} now={now} />
      )}
      <Hairline vertical />
      {p.potty ? (
        <PeeColumn last={p.potty.lastPee} now={now} />
      ) : (
        <DiaperColumn pee={p.lastPee} poop={p.lastPoop} at={p.diaperAt} now={now} />
      )}
    </View>
  );
}

/** "12s" through the first minute, so a feed just started is seen to be running (the tile beside it reads the same
 * then), then "1m", "12m", "1h 5m": from there only the tile ticks seconds. */
// A feed that has just started reads "0s", never "0m": it counts seconds through its first minute.
const minutes = (seconds: number) => (seconds < 60 ? `${Math.max(0, Math.floor(seconds))}s` : duration(seconds));

const activeColor = (c: ReturnType<typeof usePalette>, f: FeedEntry) => {
  const side = runningSide(f);
  return side ? sideColor(c, side) : null;
};

/** Between feeds: since the last feed or bottle (a bottle counts as a feed but doesn't change which breast is
 * next), when it was or when the next is due, and the side to start on. */
function FeedColumn(p: {
  lastFeed: FeedEntry | undefined;
  lastBottle: EventEntry | undefined;
  dueAt: number | null;
  now: number;
}) {
  const c = usePalette();
  const bottleIsLatest = !!p.lastBottle && p.lastBottle.at > (p.lastFeed?.at ?? 0);
  const at = bottleIsLatest ? p.lastBottle!.at : p.lastFeed?.at;
  const latest = bottleIsLatest ? p.lastBottle : p.lastFeed;
  if (at === undefined) return <Column value="—" line="since feed" note="No feed yet" />;
  const glyph = bottleIsLatest ? (
    <Icon name="bottle" role="lead" text="subheadline" />
  ) : (
    <Icon name="nursing" role="lead" text="subheadline" />
  );
  const next = nextStartSide(p.lastFeed);
  const when = p.dueAt
    ? `${p.dueAt > p.now ? 'Due by' : 'Was due'} ${time(p.dueAt)}`
    : `${bottleIsLatest ? 'Bottle at' : 'At'} ${latest ? entryTime(latest) : time(at)}`;
  return (
    <Column
      value={sinceFigure(at, p.now)}
      n={p.now - at}
      ticking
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
function DiaperColumn({
  pee,
  poop,
  at,
  now,
}: {
  pee: number | undefined;
  poop: number | undefined;
  at?: string;
  now: number;
}) {
  if (pee === undefined && poop === undefined)
    return <Column value="—" line="since diaper" note="No diaper yet" divided />;
  const latest = Math.max(pee ?? 0, poop ?? 0);
  const kind: DiaperKind = pee === poop ? 'both' : latest === pee ? 'pee' : 'poop';
  const note =
    pee === poop
      ? `At ${at ?? time(latest)} · pee and poop`
      : pee === undefined || poop === undefined
        ? `At ${at ?? time(latest)} · ${pee === undefined ? 'poop' : 'pee'}`
        : pee > poop
          ? `Pee · poop ${since(poop, now)}`
          : `Poop · pee ${since(pee, now)}`;
  return (
    <Column
      value={sinceFigure(latest, now)}
      n={now - latest}
      ticking
      line="since diaper"
      glyph={<DiaperGlyph kind={kind} role="lead" text="subheadline" />}
      note={note}
      divided
    />
  );
}

/** While potty training: since the last pee, in the potty, an accident or a diaper, which is when to offer the
 * potty next. "At 3:10 PM · in the potty". */
function PeeColumn({ last, now }: { last: EventEntry | DiaperEntry | undefined; now: number }) {
  if (!last) return <Column value="—" line="since pee" note="No pee yet" divided />;
  const where = last.kind === 'diaper' ? 'diaper' : last.outcome === 'accident' ? 'accident' : 'in the potty';
  return (
    <Column
      value={sinceFigure(last.at, now)}
      n={now - last.at}
      ticking
      line="since pee"
      glyph={<Icon name="pee" role="lead" text="subheadline" />}
      note={`At ${entryTime(last)} · ${where}`}
      divided
    />
  );
}

/** The figure, then what it is after a small glyph of the last one (nursing or bottle; pee, poop or both), or a
 * running feed's name after its Suckle mark, then one secondary line. Fixed
 * sizes: nothing shrinks to fit, so both columns always match. */
function Column({
  value,
  n,
  ticking,
  line,
  live,
  glyph,
  note,
  spoken,
  divided,
}: {
  value: string;
  n?: number;
  ticking?: boolean;
  line: string;
  live?: string | null;
  glyph?: ReactNode;
  note: ReactNode;
  spoken?: string;
  divided?: boolean;
}) {
  return (
    <View
      style={{ flex: 1, minWidth: 0, gap: SPACE.part, paddingLeft: divided ? SPACE.group : 0 }}
      accessible
      accessibilityLabel={`${value === '—' ? 'Nothing' : value} ${line}. ${spoken ?? (typeof note === 'string' ? note : '')}`}
    >
      {/* The figure rolls to its new value: back to 0m the moment something is logged, up a minute as time passes. */}
      <Rolling value={value} n={n} ticking={ticking} size={34} weight={600} figures fit />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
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
    <View
      style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2.5, height: 13 /* drawn: a little bar chart */ }}
    >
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
  return (
    <Reanimated.View
      style={[
        {
          width: 3,
          height,
          borderRadius: 1.5,
          backgroundColor: color,
          transformOrigin: 'bottom',
        },
        style,
      ]}
    />
  );
}
