// The Log's figures and charts for Feeds, Diapers and Care, each figure compared with the period
// before. A day shows only the figures (the timeline below them shows the rest); a week or month
// adds charts by day, and tapping a day's bar offers to open that day.
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { duration } from '../../data/format';
import { GROUPS, type Group } from '../../data/groups';
import { addDays } from '../../data/queries';
import type { Entry } from '../../data/schema';
import { sleepDays, sleepTotals, type SleepDay, type SleepTotals } from '../../data/sleep';
import { ounces, usesMetric, volume, volumeUnit } from '../../data/units';
import { Hairline, Segmented } from '../../ui/components';
import { Icon, Text, usePalette, type Glyph } from '../../ui/theme';
import { Card, countAxis, Heatmap, lighter, minutesAxis, number, shortHour, SideBalance, StackedBars, type Bar } from './charts';
import * as S from './stats';

const DAY = 86_400_000;

export type Trends = {
  interval: S.Interval;
  data: S.InsightData;
  compare: Comparison;
  /** Sleep in the period and the one it's compared with, and by day. */
  sleep: { current: SleepTotals; previous: SleepTotals; days: SleepDay[] };
};

/** The period around `anchor`, its data and the comparison with the period before. */
export function useTrends(log: readonly Entry[], period: S.Period, anchor: number, now: number): Trends {
  return useMemo(() => {
    const interval = S.periodInterval(period, anchor);
    const previous = S.periodInterval(period, S.shiftPeriod(period, anchor, -1));
    // Today so far is compared with yesterday up to the same time of day, not all of yesterday.
    const partialDay = period === 'day' && S.contains(interval, now);
    const comparison = partialDay ? { start: previous.start, end: previous.start + (now - interval.start) } : previous;
    const data = S.insightData(log, { start: previous.start - DAY, end: interval.end }, now);
    return {
      interval,
      data,
      sleep: {
        current: sleepTotals(log, interval.start, Math.min(interval.end, Math.max(now, interval.start)), now),
        previous: sleepTotals(log, comparison.start, comparison.end, now),
        days: sleepDays(log, interval.start, interval.end, now),
      },
      compare: new Comparison(partialDay ? 'this time yesterday' : S.previousName(period), period !== 'day', S.totals(interval, data), S.totals(comparison, data)),
    };
  }, [log, period, anchor, now]);
}

// MARK: Comparison

/** The current period against the previous one, phrased for the line under each figure. */
export class Comparison {
  constructor(
    readonly name: string,
    readonly perDay: boolean,
    readonly current: S.Totals,
    readonly previous: S.Totals,
  ) {}
  get div() {
    return this.perDay ? this.current.summary.days : 1;
  }
  get pdiv() {
    return this.perDay ? this.previous.summary.days : 1;
  }
  /** Counts for the whole period are only compared when both periods cover the same time. */
  get sameLength() {
    return Math.abs(this.current.summary.days - this.previous.summary.days) <= 0.01;
  }
  delta(now: number | null, before: number | null, format: (v: number) => string, minimum = 0.05, had = true) {
    if (!had || now === null || before === null) return null;
    const d = now - before;
    if (Math.abs(d) < minimum) return `Same as ${this.name}`;
    return `${d > 0 ? '+' : '−'}${format(Math.abs(d))} vs ${this.name}`;
  }
  perDayDelta(now: number, before: number, had: boolean) {
    return this.delta(now / this.div, before / this.pdiv, number, 0.05, had);
  }
  durationDelta(now: number | null, before: number | null, had = true) {
    return this.delta(now, before, duration, 60, had);
  }
  /** Less than 1 mL or 0.05 oz reads as the same. */
  volumeDelta(now: number, before: number, had: boolean) {
    return this.delta(now / this.div, before / this.pdiv, volume, usesMetric() ? 1 : 1.5, had);
  }
  title(base: string) {
    return this.perDay ? `${base} a day` : base;
  }
}

// MARK: Topics

type TopicProps = { period: S.Period; trends: Trends; openDay: (day: number) => void };

/** Feeds, Diapers, Sleep or Care for the period. */
export function Topic({ group, ...props }: TopicProps & { group: Exclude<Group, 'health'> }) {
  if (group === 'feeds') return <Feeding {...props} />;
  if (group === 'diapers') return <Diapers {...props} />;
  if (group === 'sleep') return <Sleep {...props} />;
  return <Care {...props} />;
}

function sleepStats(c: Comparison, t: Trends['sleep']): Stat[][] {
  const s = t.current, ps = t.previous;
  const had = ps.sleeps > 0;
  const none = s.sleeps === 0 && s.totalSec === 0;
  return [
    [
      { title: c.title('Sleep'), glyph: 'sleep', value: none ? '—' : duration(s.totalSec / c.div), delta: none ? null : c.durationDelta(s.totalSec / c.div, ps.totalSec / c.pdiv, had) },
      { title: c.title('Naps'), glyph: 'nap', value: none ? '—' : number(s.naps / c.div), delta: none ? null : c.perDayDelta(s.naps, ps.naps, had) },
    ],
    [
      { title: c.title('Night sleep'), glyph: 'sleep', value: none ? '—' : duration(s.nightSec / c.div), delta: none ? null : c.durationDelta(s.nightSec / c.div, ps.nightSec / c.pdiv, had) },
      { title: 'Longest sleep', glyph: 'hourglass', value: none ? '—' : duration(s.longestSec), delta: none ? null : c.durationDelta(s.longestSec, ps.longestSec, had) },
    ],
  ];
}

function Sleep({ period, trends, openDay }: TopicProps) {
  const p = usePalette();
  const t = trends.sleep;
  if (t.current.sleeps + t.previous.sleeps === 0 && t.current.totalSec === 0)
    return period === 'day' ? null : <Nothing what="sleep" period={period} />;
  const nap = lighter(p.ink, 0.55);
  return (
    <View>
      <StatGrid rows={sleepStats(trends.compare, t)} />
      {period !== 'day' && t.current.totalSec > 0 && (
        <Card title="Sleep by day" subtitle="Hours asleep: night sleep from 7 pm to 6 am, naps by day">
          <StackedBars
            open={(i) => openDay(t.days[i].day)}
            bars={t.days.map((d, i) => ({ label: dayLabel(period, d.day, i), stacks: [{ value: d.nightSec / 60, color: p.ink }, { value: d.napSec / 60, color: nap }] }))}
            axis={minutesAxis(Math.max(60, ...t.days.map((d) => (d.nightSec + d.napSec) / 60)))}
            legend={[{ color: p.ink, title: 'Night' }, { color: nap, title: 'Naps' }]}
            callout={(i) => {
              const d = t.days[i];
              return {
                title: dayTitle(d.day),
                lines: [
                  { color: p.ink, text: `${duration(d.nightSec + d.napSec)} asleep` },
                  { color: p.ink, text: `Night ${duration(d.nightSec)}` },
                  { color: nap, text: `${plural(d.naps, 'nap', 'naps')} · ${duration(d.napSec)}` },
                ],
              };
            }}
            height={200}
            accessibilityLabel="Sleep by day, night and naps"
          />
        </Card>
      )}
    </View>
  );
}

function feedingStats(c: Comparison, p: ReturnType<typeof usePalette>): Stat[][] {
  const s = c.current.summary, ps = c.previous.summary;
  const v = c.current.volumes, pv = c.previous.volumes;
  const rows: Stat[][] = [
    [
      {
        title: c.title('Feeds'),
        glyph: 'feed',
        value: number(s.feeds / c.div),
        detail: s.bottles > 0 ? `Incl. ${number(s.bottles / c.div)} bottle${s.bottles === 1 && !c.perDay ? '' : 's'}` : undefined,
        delta: c.perDayDelta(s.feeds, ps.feeds, ps.feeds > 0),
      },
      { title: c.title('Nursing'), glyph: 'clock', value: duration(S.totalSec(s) / c.div), delta: c.durationDelta(S.totalSec(s) / c.div, S.totalSec(ps) / c.pdiv, S.totalSec(ps) > 0) },
    ],
    [
      { title: 'Average nursing', glyph: 'hourglass', value: s.avgFeedSec !== null ? duration(s.avgFeedSec) : '—', delta: c.durationDelta(s.avgFeedSec, ps.avgFeedSec) },
      { title: 'Average gap', glyph: 'gap', value: s.avgIntervalSec !== null ? duration(s.avgIntervalSec) : '—', delta: c.durationDelta(s.avgIntervalSec, ps.avgIntervalSec) },
    ],
  ];
  const so = c.current.solids, pso = c.previous.solids;
  if (so.meals + pso.meals > 0)
    rows.push([
      { title: c.title('Solids'), glyph: 'solids', value: so.meals === 0 ? '—' : number(so.meals / c.div), delta: so.meals === 0 ? null : c.perDayDelta(so.meals, pso.meals, pso.meals > 0) },
      { title: 'Foods given', glyph: 'list', value: so.foods === 0 ? '—' : String(so.foods), delta: null },
    ]);
  if (v.bottles + v.pumps + pv.bottles + pv.pumps > 0)
    rows.push([
      { title: c.title('Bottle'), glyph: 'bottle', tint: p.heather, value: v.bottles === 0 ? '—' : volume(v.bottleML / c.div), delta: v.bottles === 0 ? null : c.volumeDelta(v.bottleML, pv.bottleML, pv.bottles > 0) },
      { title: c.title('Pumped'), glyph: 'pump', tint: p.clay, value: v.pumps === 0 ? '—' : volume(v.pumpedML / c.div), delta: v.pumps === 0 ? null : c.volumeDelta(v.pumpedML, pv.pumpedML, pv.pumps > 0) },
    ]);
  return rows;
}

function diaperStats(c: Comparison, p: ReturnType<typeof usePalette>): Stat[][] {
  const s = c.current.summary, ps = c.previous.summary;
  const had = ps.diapers > 0;
  const po = c.current.potty, ppo = c.previous.potty;
  const potty: Stat[][] =
    po.tries + ppo.tries > 0
      ? [
          [
            { title: c.title('In the potty'), glyph: 'potty', value: number(po.inPotty / c.div), delta: c.perDayDelta(po.inPotty, ppo.inPotty, ppo.tries > 0) },
            { title: c.title('Accidents'), glyph: 'potty', value: number(po.accidents / c.div), delta: c.perDayDelta(po.accidents, ppo.accidents, ppo.tries > 0) },
          ],
        ]
      : [];
  return [
    [
      { title: c.title('Diapers'), glyph: 'number', value: number(s.diapers / c.div), delta: c.perDayDelta(s.diapers, ps.diapers, had) },
      { title: 'Longest without poop', glyph: 'hourglass', value: s.longestPoopGapSec !== null ? duration(s.longestPoopGapSec) : '—', delta: c.durationDelta(s.longestPoopGapSec, ps.longestPoopGapSec) },
    ],
    [
      { title: c.title('Pee'), glyph: 'pee', tint: p.rain, value: number(s.pee / c.div), delta: c.perDayDelta(s.pee, ps.pee, had) },
      { title: c.title('Poop'), glyph: 'poop', tint: p.bark, value: number(s.poop / c.div), delta: c.perDayDelta(s.poop, ps.poop, had) },
    ],
    ...potty,
  ];
}

function careStats(c: Comparison): Stat[][] {
  const t = c.current.care, pt = c.previous.care;
  const had = pt.tummySessions > 0;
  const none = t.tummySessions === 0;
  return [
    [
      { title: c.title('Tummy time'), glyph: 'tummyTime', value: none ? '—' : duration(t.tummySec / c.div), delta: none ? null : c.durationDelta(t.tummySec / c.div, pt.tummySec / c.pdiv, had) },
      { title: c.title('Sessions'), glyph: 'repeat', value: none ? '—' : number(t.tummySessions / c.div), delta: none ? null : c.perDayDelta(t.tummySessions, pt.tummySessions, had) },
    ],
    [
      { title: 'Longest tummy time', glyph: 'hourglass', value: none ? '—' : duration(t.longestTummySec), delta: none ? null : c.durationDelta(t.longestTummySec, pt.longestTummySec, had) },
      // A count for the whole period ("0.3 baths a day" reads oddly).
      { title: t.baths === 1 ? 'Bath' : 'Baths', glyph: 'bath', value: String(t.baths), delta: c.sameLength ? c.delta(t.baths, pt.baths, number, 1) : null },
    ],
  ];
}

function Feeding({ period, trends: { interval, data, compare: c }, openDay }: TopicProps) {
  const p = usePalette();
  const s = c.current.summary;
  const v = c.current.volumes;
  const stats = (
    <StatGrid rows={feedingStats(c, p)} footer={s.longestStretchSec !== null ? { title: 'Longest stretch between feeds', glyph: 'sleep', value: duration(s.longestStretchSec) } : undefined} />
  );
  if (period === 'day') return stats;
  const inPeriod = data.feeds.filter((f) => S.contains(interval, f.start));
  if (s.feeds === 0 && S.totalSec(s) === 0 && v.pumps === 0)
    return (
      <View>
        {stats}
        <Nothing what="feeds" period={period} />
      </View>
    );
  return (
    <View>
      {stats}
      <DailyFeedingCard period={period} interval={interval} data={data} openDay={openDay} />
      {v.pumps > 0 && <DailyPumpingCard period={period} days={S.volumeDays(interval, data)} openDay={openDay} />}
      <HeatmapCard interval={interval} data={data} metric="nursing" period={period} />
      <HourlyCard title="A typical day" subtitle={`Average minutes nursing per hour this ${period}`} metric="nursing" buckets={S.hourProfile(interval, data)} />
      <Card title="Left and right" subtitle="Share of nursing time">
        <SideBalance
          leftSec={s.leftSec}
          rightSec={s.rightSec}
          startedLeft={inPeriod.filter((f) => f.firstSide === 'left').length}
          startedRight={inPeriod.filter((f) => f.firstSide === 'right').length}
        />
      </Card>
    </View>
  );
}

function Diapers({ period, trends: { interval, data, compare: c }, openDay }: TopicProps) {
  const p = usePalette();
  const stats = <StatGrid rows={diaperStats(c, p)} />;
  if (period === 'day') return stats;
  return (
    <View>
      {stats}
      {c.current.summary.diapers === 0 ? (
        <Nothing what="diapers" period={period} />
      ) : (
        <>
          <DailyDiaperCard period={period} days={S.days(interval, data)} openDay={openDay} />
          <HeatmapCard interval={interval} data={data} metric="diapers" period={period} />
          <HourlyCard title="A typical day" subtitle={`Average diapers per hour this ${period}`} metric="diapers" buckets={S.hourProfile(interval, data)} />
        </>
      )}
    </View>
  );
}

function Care({ period, trends: { interval, data, compare: c }, openDay }: TopicProps) {
  const t = c.current.care, pt = c.previous.care;
  // Nothing either side: no grid of dashes. A day leaves it to the timeline below.
  if (t.tummySessions + t.baths + pt.tummySessions + pt.baths === 0) return period === 'day' ? null : <Nothing what="tummy time or baths" period={period} />;
  return (
    <View>
      <StatGrid rows={careStats(c)} />
      {period !== 'day' && t.tummySessions > 0 && <DailyTummyCard period={period} days={S.careDays(interval, data)} openDay={openDay} />}
    </View>
  );
}

/** All, for a week or month: each group's headline figures under its name; tap a name to open it. */
export function Overview({ trends, onOpen }: { trends: Trends; onOpen: (group: Group) => void }) {
  const p = usePalette();
  const c = trends.compare;
  const rows: Record<Exclude<Group, 'health'>, Stat[]> = {
    feeds: feedingStats(c, p)[0],
    diapers: diaperStats(c, p)[1],
    sleep: sleepStats(c, trends.sleep)[0],
    care: careStats(c)[0],
  };
  return (
    <View>
      {GROUPS.filter((g): g is { id: Exclude<Group, 'health'>; title: string } => g.id !== 'health').map((g) => (
        <View key={g.id}>
          <Pressable
            onPress={() => onOpen(g.id)}
            accessibilityRole="button"
            accessibilityHint={`Shows ${g.title.toLowerCase()} in full`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 20, paddingBottom: 8, opacity: pressed ? 0.6 : 1 })}
          >
            <Text variant="body" weight={600} style={{ flex: 1 }} accessibilityRole="header">
              {g.title}
            </Text>
            <Icon name="chevron" color={p.tertiary} />
          </Pressable>
          <StatGrid rows={[rows[g.id]]} />
        </View>
      ))}
    </View>
  );
}

// MARK: Pieces

type Stat = { title: string; glyph?: Glyph; tint?: string; value: string; detail?: string; delta: string | null };

/** Two figures a row, divided by hairlines, with an optional one-line footer. */
function StatGrid({ rows, footer }: { rows: Stat[][]; footer?: { title: string; glyph: Glyph; value: string } }) {
  const c = usePalette();
  return (
    <View style={{ marginBottom: 12 }}>
      <Hairline />
      {rows.map((row, r) => (
        <View key={r}>
          <View style={{ flexDirection: 'row' }}>
            {row.map((stat, i) => (
              <View key={stat.title} style={{ flex: 1, flexDirection: 'row' }}>
                {i > 0 && (
                  <View style={{ marginRight: 16 }}>
                    <Hairline vertical />
                  </View>
                )}
                <View style={{ flex: 1, paddingVertical: 14, gap: 4 }} accessible accessibilityLabel={[stat.value, stat.title, stat.detail, stat.delta].filter(Boolean).join(', ')}>
                  <Text size={28} weight={600} figures>
                    {stat.value}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    {stat.glyph && <Icon name={stat.glyph} text="footnote" color={stat.tint ?? c.secondary} />}
                    <Text variant="footnote" tone="secondary">
                      {stat.title}
                    </Text>
                  </View>
                  {stat.detail && (
                    <Text variant="caption" tone="tertiary" numberOfLines={1}>
                      {stat.detail}
                    </Text>
                  )}
                  <Text variant="caption" tone="tertiary" numberOfLines={1} adjustsFontSizeToFit>
                    {stat.delta ?? ' '}
                  </Text>
                </View>
              </View>
            ))}
          </View>
          <Hairline />
        </View>
      ))}
      {footer && (
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 14 }}>
            <Icon name={footer.glyph} role="lead" text="subheadline" color={c.secondary} />
            <Text variant="subheadline" tone="secondary" style={{ flex: 1 }}>
              {footer.title}
            </Text>
            <Text variant="subheadline" figures>
              {footer.value}
            </Text>
          </View>
          <Hairline />
        </View>
      )}
    </View>
  );
}

/** No charts for a period with nothing logged: an empty chart reads as a broken one. */
function Nothing({ what, period }: { what: string; period: S.Period }) {
  return (
    <Text variant="subheadline" tone="secondary" style={{ paddingVertical: 24 }}>
      No {what} logged {period === 'day' ? 'this day' : `this ${period}`}.
    </Text>
  );
}

// MARK: Cards

const weekday = (t: number) => new Date(t).toLocaleDateString([], { weekday: 'short' });
const monthDay = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
const dayTitle = (t: number) => new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
/** Week: every day. Month: one label a week, never past the 28th (it would run off the edge). */
const dayLabel = (period: S.Period, t: number, i: number) => (period === 'week' ? weekday(t) : i % 7 === 0 && new Date(t).getDate() < 29 ? monthDay(t) : '');
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const displayVolume = (mL: number) => (usesMetric() ? mL : ounces(mL));

function DailyFeedingCard({ period, interval, data, openDay }: { period: S.Period; interval: S.Interval; data: S.InsightData; openDay: (day: number) => void }) {
  const c = usePalette();
  const days = S.days(interval, data);
  const vols = S.volumeDays(interval, data);
  const hasBottles = vols.some((v) => v.bottles > 0);
  const [metric, setMetric] = useState<'feeds' | 'time' | 'volume'>('feeds');
  const shown = metric === 'volume' && !hasBottles ? 'feeds' : metric;
  const formula = lighter(c.heather, 0.45);
  const label = (i: number) => dayLabel(period, days[i].day, i);

  let bars: Bar[];
  let axis;
  let legend;
  let subtitle;
  if (shown === 'feeds') {
    bars = days.map((b, i) => ({ label: label(i), stacks: [{ value: b.feeds, color: c.ink }, { value: b.bottles, color: c.heather }] }));
    axis = countAxis(Math.max(...days.map((b) => b.feeds + b.bottles)));
    legend = hasBottles ? [{ color: c.ink, title: 'Nursing' }, { color: c.heather, title: 'Bottle' }] : undefined;
    subtitle = hasBottles ? 'Nursing sessions and bottles' : 'Nursing sessions';
  } else if (shown === 'time') {
    bars = days.map((b, i) => ({ label: label(i), stacks: [{ value: b.leftMin, color: c.pine }, { value: b.rightMin, color: c.amber }] }));
    axis = minutesAxis(Math.max(60, ...days.map((b) => b.leftMin + b.rightMin)));
    legend = [{ color: c.pine, title: 'Left' }, { color: c.amber, title: 'Right' }];
    subtitle = 'Minutes nursing on each side';
  } else {
    bars = vols.map((v, i) => ({ label: label(i), stacks: [{ value: displayVolume(v.breastMilkML), color: c.heather }, { value: displayVolume(v.formulaML), color: formula }] }));
    axis = countAxis(Math.max(...vols.map((v) => displayVolume(v.breastMilkML + v.formulaML))));
    legend = [{ color: c.heather, title: 'Breast milk' }, { color: formula, title: 'Formula' }];
    subtitle = `Bottle ${volumeUnit()} by contents`;
  }

  const callout = (i: number) => {
    const b = days[i], v = vols[i];
    if (shown === 'feeds')
      return { title: dayTitle(b.day), lines: [{ color: c.ink, text: `${b.feeds} nursing` }, ...(hasBottles ? [{ color: c.heather, text: plural(b.bottles, 'bottle', 'bottles') }] : [])] };
    if (shown === 'time')
      return {
        title: dayTitle(b.day),
        lines: [
          { color: c.ink, text: `${duration((b.leftMin + b.rightMin) * 60)} nursing` },
          { color: c.pine, text: `Left ${duration(b.leftMin * 60)}` },
          { color: c.amber, text: `Right ${duration(b.rightMin * 60)}` },
        ],
      };
    return {
      title: dayTitle(v.day),
      lines: [
        { color: c.ink, text: `${volume(v.breastMilkML + v.formulaML)} · ${plural(v.bottles, 'bottle', 'bottles')}` },
        { color: c.heather, text: `Breast milk ${volume(v.breastMilkML)}` },
        { color: formula, text: `Formula ${volume(v.formulaML)}` },
      ],
    };
  };

  return (
    <Card
      title="Feeding by day"
      subtitle={subtitle}
      accessory={
        <View style={{ width: hasBottles ? 210 : 140 }}>
          <Segmented
            label="Show"
            value={shown}
            onChange={setMetric}
            options={[{ value: 'feeds', title: 'Feeds' }, { value: 'time', title: 'Time' }, ...(hasBottles ? [{ value: 'volume' as const, title: 'Volume' }] : [])]}
          />
        </View>
      }
    >
      <StackedBars bars={bars} axis={axis} legend={legend} callout={callout} open={(i) => openDay(days[i].day)} height={200} accessibilityLabel={`Feeding by day, ${subtitle.toLowerCase()}`} />
    </Card>
  );
}

function DailyDiaperCard({ period, days, openDay }: { period: S.Period; days: S.DayBucket[]; openDay: (day: number) => void }) {
  const c = usePalette();
  return (
    <Card title="Diapers by day" subtitle="A pee + poop diaper counts toward both">
      <StackedBars
        open={(i) => openDay(days[i].day)}
        bars={days.map((b, i) => ({ label: dayLabel(period, b.day, i), stacks: [{ value: b.pee, color: c.rain }, { value: b.poop, color: c.bark }] }))}
        axis={countAxis(Math.max(...days.map((b) => b.pee + b.poop)))}
        legend={[{ color: c.rain, title: 'Pee' }, { color: c.bark, title: 'Poop' }]}
        callout={(i) => ({ title: dayTitle(days[i].day), lines: [{ color: c.rain, text: `${days[i].pee} pee` }, { color: c.bark, text: `${days[i].poop} poop` }] })}
        accessibilityLabel="Diapers by day, pee and poop"
      />
    </Card>
  );
}

function DailyPumpingCard({ period, days, openDay }: { period: S.Period; days: S.VolumeDay[]; openDay: (day: number) => void }) {
  const c = usePalette();
  return (
    <Card title="Pumping by day" subtitle={`Total ${volumeUnit()} pumped a day`}>
      <StackedBars
        open={(i) => openDay(days[i].day)}
        bars={days.map((b, i) => ({ label: dayLabel(period, b.day, i), stacks: [{ value: displayVolume(b.pumpedML), color: c.clay }] }))}
        axis={countAxis(Math.max(...days.map((b) => displayVolume(b.pumpedML))))}
        callout={(i) => ({ title: dayTitle(days[i].day), lines: [{ color: c.clay, text: `${volume(days[i].pumpedML)} · ${plural(days[i].pumps, 'session', 'sessions')}` }] })}
        height={180}
        accessibilityLabel="Pumping by day"
      />
    </Card>
  );
}

function DailyTummyCard({ period, days, openDay }: { period: S.Period; days: S.CareDay[]; openDay: (day: number) => void }) {
  const c = usePalette();
  return (
    <Card title="Tummy time by day" subtitle="Minutes a day">
      <StackedBars
        open={(i) => openDay(days[i].day)}
        bars={days.map((b, i) => ({ label: dayLabel(period, b.day, i), stacks: [{ value: b.tummySec / 60, color: c.ink }] }))}
        axis={minutesAxis(Math.max(10, ...days.map((b) => b.tummySec / 60)))}
        callout={(i) => {
          const b = days[i];
          return {
            title: dayTitle(b.day),
            lines: [
              { color: c.ink, text: `${duration(b.tummySec)} · ${plural(b.tummySessions, 'time', 'times')}` },
              ...(b.baths > 0 ? [{ color: c.tertiary, text: b.baths === 1 ? 'Bath' : `${b.baths} baths` }] : []),
            ],
          };
        }}
        height={180}
        accessibilityLabel="Tummy time by day, minutes"
      />
    </Card>
  );
}

function HourlyCard({ title, subtitle, metric, buckets }: { title: string; subtitle: string; metric: S.HeatMetric; buckets: S.HourBucket[] }) {
  const c = usePalette();
  const label = (h: number) => (h % 6 === 0 ? shortHour(h) : '');
  const nursing = metric === 'nursing';
  const bars = buckets.map((b, h) => ({
    label: label(h),
    stacks: nursing ? [{ value: b.leftMin, color: c.pine }, { value: b.rightMin, color: c.amber }] : [{ value: b.pee, color: c.rain }, { value: b.poop, color: c.bark }],
  }));
  const axis = nursing ? minutesAxis(Math.max(10, ...buckets.map((b) => b.leftMin + b.rightMin))) : countAxis(Math.max(...buckets.map((b) => b.pee + b.poop)));
  return (
    <Card title={title} subtitle={subtitle}>
      <StackedBars
        bars={bars}
        axis={axis}
        legend={nursing ? [{ color: c.pine, title: 'Left' }, { color: c.amber, title: 'Right' }] : [{ color: c.rain, title: 'Pee' }, { color: c.bark, title: 'Poop' }]}
        callout={(h) => {
          const b = buckets[h];
          const range = `${shortHour(h)}–${shortHour(h + 1)} · avg`;
          return nursing
            ? {
                title: range,
                lines: [
                  { color: c.pine, text: `Left ${duration(b.leftMin * 60)}` },
                  { color: c.amber, text: `Right ${duration(b.rightMin * 60)}` },
                  { color: c.ink, text: `${number(b.feeds)} started` },
                ],
              }
            : { title: range, lines: [{ color: c.rain, text: `${number(b.pee)} pee` }, { color: c.bark, text: `${number(b.poop)} poop` }] };
        }}
        accessibilityLabel={`${title}, ${subtitle.toLowerCase()}`}
      />
    </Card>
  );
}

function HeatmapCard({ interval, data, metric, period }: { interval: S.Interval; data: S.InsightData; metric: S.HeatMetric; period: S.Period }) {
  const c = usePalette();
  const days: number[] = [];
  for (let d = interval.start; d < interval.end; d = addDays(d, 1)) days.push(d);
  return (
    <Card title="Time of day" subtitle={metric === 'nursing' ? 'Minutes nursing in each hour' : 'Diapers in each hour'}>
      <Heatmap days={days} cells={S.heatmap(interval, data, metric)} base={metric === 'nursing' ? c.ink : c.bark} dayLabel={(d, i) => dayLabel(period, d, i)} />
    </Card>
  );
}
