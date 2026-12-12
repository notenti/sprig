// The top of the Log. A range: Today's sections (Feed, Diaper, Sleep, and Care and Health when there are
// any) as count tiles, a day's average over the days so far, and the figures that need a longer look
// (gaps between feeds, the longest without poop, bottle and pumped volume), with small charts by day (by
// week past 60 days); tap a day's bar to open that day. Everything is here: there's no separate charts
// page for a range. Health lists its entries behind See all. A day: `DayStrip`.
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Reanimated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { duration } from '../../data/format';
import { inGroup, type Group } from '../../data/groups';
import type { Entry } from '../../data/schema';
import { addDays } from '../../data/queries';
import { mixed, useSharedTween, useTweenText } from '../../ui/motion';
import { volume } from '../../data/units';
import { Hairline, SectionHead } from '../../ui/components';
import { Icon, Text, usePalette } from '../../ui/theme';
import { Stat } from '../today/Upcoming';
import { lighter, number } from './charts';
import * as S from './stats';
import type { Trends } from './Topics';
import { USUAL_DAYS, usualDay } from './usual';

export function Summary({ log, trends, onOpen, openDay, openRange }: { log: readonly Entry[]; trends: Trends; onOpen: (group: Group) => void; openDay: (day: number) => void; openRange: (start: number, end: number) => void }) {
  const p = usePalette();
  const c = trends.compare;
  const s = c.current.summary, ps = c.previous.summary;
  const per = (v: number) => v / c.div;
  // A range says once, in each heading, that its figures are a day's average.
  const status = (delta: string | null) => ['A day, on average', delta].filter(Boolean).join(' · ');

  const sleep = trends.sleep.current, psleep = trends.sleep.previous;
  const slept = sleep.totalSec > 0;
  const care = c.current.care, pcare = c.previous.care;
  const health = log.filter((e) => inGroup(e, 'health') && S.contains(trends.interval, e.at));
  const days = S.days(trends.interval, trends.data);
  const careDays = S.careDays(trends.interval, trends.data);
  const vols = S.volumeDays(trends.interval, trends.data);
  const now = trends.data.now;
  // Past 60 days a bar a day is too thin to read: a bar a week, a day's average over its days so far.
  const weekly = days.length > WEEKLY_AFTER;
  const v = c.current.volumes;
  const so = c.current.solids;
  const po = c.current.potty;
  const nap = lighter(p.ink, 0.55, p.paper);
  const mini = (title: string, fmt: (v: number) => string, bars: Bars) => (
    <MiniBars
      title={`${title} by ${weekly ? 'week, a day on average' : 'day'}`}
      fmt={fmt}
      bars={weekly ? byWeek(bars, now) : bars.map((b) => ({ ...b, days: 1 }))}
      now={now}
      open={(b) => (b.days === 1 ? openDay(b.day) : openRange(b.day, addDays(b.day, b.days)))}
    />
  );
  const mins = (m: number) => duration(m * 60);

  return (
    <View>
      <Head title="Feed" sub={status(c.perDayDelta(s.feeds, ps.feeds, ps.feeds > 0))} />
      <Tiles>
        <Count value={number(per(s.feeds))} label="Feeds" />
        <Count value={s.leftSec > 0 ? duration(per(s.leftSec)) : '–'} label="Left" color={p.pine} wide />
        <Count value={s.rightSec > 0 ? duration(per(s.rightSec)) : '–'} label="Right" color={p.amber} wide />
      </Tiles>
      {(s.avgIntervalSec !== null || s.longestStretchSec !== null) && (
        <Tiles>
          <Count value={s.avgIntervalSec !== null ? duration(s.avgIntervalSec) : '–'} label="Between feeds" wide />
          <Count value={s.longestStretchSec !== null ? duration(s.longestStretchSec) : '–'} label="Longest stretch" wide />
        </Tiles>
      )}
      {mini('Nursing time', mins, days.map((d) => ({ day: d.day, stacks: [{ value: d.leftMin, color: p.pine }, { value: d.rightMin, color: p.amber }] })))}
      {s.bottles + v.pumps > 0 && (
        <Tiles>
          {s.bottles > 0 && <Count value={number(per(s.bottles))} label="Bottles" color={p.heather} />}
          {v.bottleML > 0 && <Count value={volume(per(v.bottleML))} label="In bottles" color={p.heather} />}
          {v.pumps > 0 && <Count value={volume(per(v.pumpedML))} label="Pumped" />}
        </Tiles>
      )}
      {v.bottleML > 0 && mini('Bottle volume', volume, vols.map((d) => ({ day: d.day, stacks: [{ value: d.breastMilkML + d.formulaML, color: p.heather }] })))}
      {v.pumpedML > 0 && mini('Pumped', volume, vols.map((d) => ({ day: d.day, stacks: [{ value: d.pumpedML, color: nap }] })))}
      {so.meals > 0 && (
        <Tiles>
          <Count value={number(per(so.meals))} label="Solids" wide />
          <Count value={String(so.foods)} label="Foods in all" wide />
        </Tiles>
      )}

      <Head title="Diaper" sub={status(c.perDayDelta(s.diapers, ps.diapers, ps.diapers > 0))} />
      <Tiles>
        <Count value={number(per(s.pee))} label="Pee" color={p.rain} />
        <Count value={number(per(s.poop))} label="Poop" color={p.bark} />
        <Count value={number(per(s.diapers))} label="Diapers" />
      </Tiles>
      {s.longestPoopGapSec !== null && (
        <Tiles>
          <Count value={duration(s.longestPoopGapSec)} label="Longest without poop" wide />
        </Tiles>
      )}
      {po.tries > 0 && (
        <Tiles>
          <Count value={number(per(po.inPotty))} label="In the potty" wide />
          <Count value={number(per(po.accidents))} label="Accidents" wide />
        </Tiles>
      )}
      {mini('Pee and poop', (n) => String(Math.round(n)), days.map((d) => ({ day: d.day, stacks: [{ value: d.pee, color: p.rain }, { value: d.poop, color: p.bark }] })))}

      <Head title="Sleep" sub={status(slept ? c.durationDelta(per(sleep.totalSec), psleep.totalSec / c.pdiv, psleep.sleeps > 0) : 'Not logged')} />
      <Tiles>
        <Count value={slept ? duration(per(sleep.totalSec)) : '–'} label="Asleep" wide />
        <Count value={slept ? number(per(sleep.naps)) : '–'} label="Naps" />
        <Count value={slept ? duration(sleep.longestSec) : '–'} label="Longest" wide />
      </Tiles>
      {slept && mini('Night sleep and naps', duration, trends.sleep.days.map((d) => ({ day: d.day, stacks: [{ value: d.nightSec, color: p.ink }, { value: d.napSec, color: nap }] })))}

      {care.tummySessions + care.baths + pcare.tummySessions + pcare.baths > 0 && (
        <>
          <Head title="Care" sub={status(null)} />
          <Tiles>
            <Count value={care.tummySec > 0 ? duration(per(care.tummySec)) : '–'} label="Tummy time" wide />
            {/* A count for the whole range: "0.3 baths a day" reads oddly. */}
            <Count value={String(care.baths)} label="Baths in all" wide />
          </Tiles>
          {care.tummySec > 0 && mini('Tummy time', duration, careDays.map((d) => ({ day: d.day, stacks: [{ value: d.tummySec, color: nap }] })))}
        </>
      )}

      {health.length > 0 && <Head title="Health" sub={healthLine(health)} action="See all" onPress={() => onOpen('health')} />}
    </View>
  );
}

/** "2 medicine · 1 temperature": what was recorded, never charted (too few to chart honestly). */
function healthLine(entries: Entry[]) {
  const count = (kind: string) => entries.filter((e) => e.kind === kind).length;
  const parts = [
    [count('medicine'), 'medicine', 'medicine'],
    [count('temperature'), 'temperature', 'temperatures'],
    [count('growth'), 'measurement', 'measurements'],
  ] as const;
  return parts
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
    .join(' · ');
}

/** A section heading; Health's has a See all button on the right, a pill like Shortcuts' Edit so it reads as a button. */
function Head({ title, sub: target, action, onPress }: { title: string; sub?: string; action?: string; onPress?: () => void }) {
  const tweened = useTweenText(target ?? '');
  const sub = target === undefined ? undefined : tweened;
  const c = usePalette();
  return (
    <View>
      <Hairline />
      <View style={{ height: 18 }} />
      <SectionHead title={title} sub={sub}>
        {action && onPress && (
          <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`${title} ${action.toLowerCase()}`}
            hitSlop={6}
            style={({ pressed }) => ({
              minHeight: 36,
              paddingLeft: 16,
              paddingRight: 12,
              borderRadius: 18,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: pressed ? c.hairline : c.wash,
            })}
          >
            <Text variant="subheadline" weight={600} color={c.ink}>
              {action}
            </Text>
            <Icon name="chevron" text="footnote" color={c.ink} />
          </Pressable>
        )}
      </SectionHead>
    </View>
  );
}

const MINI_HEIGHT = 56;
const WEEKLY_AFTER = 60;

type Bars = { day: number; stacks: { value: number; color: string }[] }[];
type Bar = Bars[number] & { days: number };

/** Days in sevens from the range's first day, each stack a day's average over the days of it that have begun. */
function byWeek(bars: Bars, now: number): Bar[] {
  const out: Bar[] = [];
  for (let i = 0; i < bars.length; i += 7) {
    const week = bars.slice(i, i + 7);
    const begun = week.filter((b) => b.day <= now).length || 1;
    out.push({
      day: week[0].day,
      days: week.length,
      stacks: week[0].stacks.map((x, k) => ({ color: x.color, value: week.reduce((t, b) => t + b.stacks[k].value, 0) / begun })),
    });
  }
  return out;
}
/**
 * A small chart by day (or week): one stacked bar each, scaled to the busiest, which the title row names
 * so the bars mean something. A day that has passed with nothing logged keeps a thin stub, so it reads as none
 * rather than not yet; later days stay empty. Each day's bar opens that day; a week's bar shows that week.
 */
function MiniBars({ title, fmt, bars, now, open }: { title: string; fmt: (v: number) => string; bars: Bar[]; now: number; open: (bar: Bar) => void }) {
  const c = usePalette();
  const [width, setWidth] = useState(0);
  const totals = bars.map((b) => b.stacks.reduce((t, x) => t + x.value, 0));
  const max = Math.max(0, ...totals);
  const most = useTweenText(fmt(max));
  // Two stacks a bar (the first at the bottom), eased on the UI thread: the old bars stretch over the new count and
  // grow or shrink to their heights, and the scale eases with them.
  const tw = useSharedTween(
    bars.flatMap((b) => (b.day > now ? [0, 0] : [b.stacks[0]?.value ?? 0, b.stacks[1]?.value ?? 0])),
    { stride: 2 },
  );
  const scale = useSharedTween([max]);
  const lowColor = bars[0]?.stacks[0]?.color ?? c.ink;
  const highColor = bars[0]?.stacks[1]?.color ?? c.ink;
  const gap = bars.length > 20 ? 2 : bars.length > 10 ? 4 : 6;
  const bw = (width - gap * (bars.length - 1)) / bars.length;
  const empty = bars.map((b, i) => (b.day <= now && totals[i] === 0 ? `M${i * (bw + gap)} ${MINI_HEIGHT - 2} h${bw} v2 h${-bw} Z` : '')).join(' ');
  const whole = useAnimatedProps(() => ({ d: barsPath(mixed(tw), mixed(scale)[0], width, 'whole') }), [width]);
  const low = useAnimatedProps(() => ({ d: barsPath(mixed(tw), mixed(scale)[0], width, 'low') }), [width]);
  if (max === 0) return null;
  return (
    <View style={{ paddingBottom: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: 6 }}>
        <Text variant="footnote" tone="secondary">
          {title}
        </Text>
        <Text variant="footnote" tone="secondary" figures>
          {`Most ${most}`}
        </Text>
      </View>
      <View style={{ height: MINI_HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <Svg width={width} height={MINI_HEIGHT} style={StyleSheet.absoluteFill} pointerEvents="none">
            {empty !== '' && <Path d={empty} fill={c.hairline} />}
            <AnimatedPath animatedProps={whole} fill={highColor} />
            <AnimatedPath animatedProps={low} fill={lowColor} />
          </Svg>
        )}
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row', gap }]}>
          {bars.map((b, i) => {
            const total = totals[i];
            const date = new Date(b.day).toLocaleDateString([], { weekday: b.days === 1 ? 'long' : undefined, month: 'long', day: 'numeric' });
            const label = b.days === 1 ? date : `The week from ${date}`;
            return (
              <Pressable
                key={b.day}
                disabled={b.day > now}
                onPress={() => open(b)}
                accessibilityRole="button"
                accessibilityLabel={`${label}, ${total > 0 ? fmt(total) : 'none'}`}
                accessibilityHint={b.days === 1 ? 'Opens the day' : 'Shows that week'}
                style={({ pressed }) => ({ flex: 1, backgroundColor: pressed ? c.paper : 'transparent', opacity: 0.5 })}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const AnimatedPath = Reanimated.createAnimatedComponent(Path);

/**
 * A small chart's bars as one path, from [low, high] pairs: `whole` is each bar's full height (drawn in the top
 * stack's color), `low` the bottom stack over it. Rounded like a tile's corners, at most 3 points.
 */
function barsPath(v: number[], max: number, width: number, part: 'whole' | 'low') {
  'worklet';
  const n = Math.floor(v.length / 2);
  if (n === 0 || !(max > 0)) return 'M0 0';
  const gap = n > 20 ? 2 : n > 10 ? 4 : 6;
  const w = (width - gap * (n - 1)) / n;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, v[i * 2]);
    const b = Math.max(0, v[i * 2 + 1]);
    const total = a + b;
    if (!(total > 0)) continue;
    const full = Math.max(Math.min(3, total * 1000), (total / max) * MINI_HEIGHT);
    const h = part === 'whole' ? full : (a / total) * full;
    if (h < 0.25) continue;
    const x = i * (w + gap);
    const y = MINI_HEIGHT - h;
    const r = Math.min(3, w / 2, h / 2);
    // Rounded at the top for the whole bar; the bottom stack is rounded at the bottom only when it's all there is.
    const rt = part === 'whole' || b <= 0 ? r : 0;
    d += `M${x} ${y + rt} Q${x} ${y} ${x + rt} ${y} H${x + w - rt} Q${x + w} ${y} ${x + w} ${y + rt} V${MINI_HEIGHT - r} Q${x + w} ${MINI_HEIGHT} ${x + w - r} ${MINI_HEIGHT} H${x + r} Q${x} ${MINI_HEIGHT} ${x} ${MINI_HEIGHT - r} Z `;
  }
  return d || 'M0 0';
}

/** A tile whose figure counts to its new value when the day or range changes. */
function Count(props: Parameters<typeof Stat>[0]) {
  return <Stat {...props} value={useTweenText(props.value)} />;
}

function Tiles({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 16 }}>{children}</View>;
}

/**
 * A day in the Log: one line of figures (feeds, pee, poop, asleep) like Today's since strip, each against a
 * usual day (the seven days before, up to the same time while the day is still going), so the timeline
 * under it has the room. Today's own counts are on Today; this adds how the day compares. Each figure
 * opens its topic's details.
 */
export function DayStrip({ log, trends, now, onOpen }: { log: readonly Entry[]; trends: Trends; now: number; onOpen: (group: Group) => void }) {
  const p = usePalette();
  const day = trends.interval.start;
  const s = trends.compare.current.summary;
  const sleep = trends.sleep.current.totalSec;
  const usual = useMemo(() => usualDay(log, day, now), [log, day, now]);
  const ongoing = S.contains(trends.interval, now);
  const count = (v: number, u: number | undefined) => (u === undefined ? null : Math.abs(v - u) < 0.5 ? 'Usual' : `${v > u ? '+' : '−'}${number(Math.abs(v - u))}`);
  const sleepNote = usual?.sleepSec == null ? null : Math.abs(sleep - usual.sleepSec) < 600 ? 'Usual' : `${sleep > usual.sleepSec ? '+' : '−'}${duration(Math.abs(sleep - usual.sleepSec))}`;
  return (
    <View style={{ paddingTop: 16, paddingBottom: 16 }}>
      <View style={{ flexDirection: 'row' }}>
        <Figure value={String(s.feeds)} label={s.feeds === 1 ? 'Feed' : 'Feeds'} note={count(s.feeds, usual?.feeds)} onPress={() => onOpen('feeds')} first />
        <Hairline vertical />
        <Figure value={String(s.pee)} label="Pee" color={p.rain} note={count(s.pee, usual?.pee)} onPress={() => onOpen('diapers')} />
        <Hairline vertical />
        <Figure value={String(s.poop)} label="Poop" color={p.bark} note={count(s.poop, usual?.poop)} onPress={() => onOpen('diapers')} />
        <Hairline vertical />
        <Figure value={sleep > 0 ? duration(sleep) : '–'} label="Asleep" note={sleep > 0 ? sleepNote : null} onPress={() => onOpen('sleep')} wide />
      </View>
      <Text variant="footnote" tone="tertiary" style={{ paddingTop: 10 }}>
        {usual
          ? `Against a usual day: the ${USUAL_DAYS} days before${ongoing ? ', up to this time' : ''}. Tap a figure for more.`
          : 'Not enough days logged before this one to say what’s usual. Tap a figure for more.'}
      </Text>
    </View>
  );
}

function Figure({ value: target, label, color, note: noteTarget, onPress, first, wide }: { value: string; label: string; color?: string; note: string | null; onPress: () => void; first?: boolean; wide?: boolean }) {
  const value = useTweenText(target);
  const tweenedNote = useTweenText(noteTarget ?? '');
  const note = noteTarget === null ? null : tweenedNote;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}${note ? `, ${note}` : ''}`}
      accessibilityHint={`Shows ${label.toLowerCase()} in full`}
      style={({ pressed }) => ({ flex: wide ? 1.4 : 1, gap: 2, paddingLeft: first ? 0 : 12, opacity: pressed ? 0.6 : 1 })}
    >
      <Text size={26} weight={600} figures numberOfLines={1} adjustsFontSizeToFit color={color}>
        {value}
      </Text>
      <Text variant="footnote" tone="secondary" color={color} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="footnote" tone="secondary" figures numberOfLines={1} adjustsFontSizeToFit>
        {note ?? ' '}
      </Text>
    </Pressable>
  );
}
