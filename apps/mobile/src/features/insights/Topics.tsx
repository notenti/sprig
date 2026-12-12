// The Log's figures for a day, one topic at a time (Feeds, Diapers, Sleep, Care), each against the day before,
// and `useTrends`, which works out a day's or a range's totals and the same length of time before it for the Log.
// A range's charts are on the Log itself (Summary, PeriodRhythm).
import { useMemo } from 'react';
import { View } from 'react-native';
import { duration } from '../../data/format';
import type { Group } from '../../data/groups';
import type { Entry } from '../../data/schema';
import { sleepDays, sleepTotals, type SleepDay, type SleepTotals } from '../../data/sleep';
import { usesMetric, volume } from '../../data/units';
import { Hairline } from '../../ui/components';
import { Icon, Text, usePalette, type Glyph } from '../../ui/theme';
import { number } from './charts';
import { startOfDay } from '../../data/queries';
import * as S from './stats';

const DAY = 86_400_000;

export type Trends = {
  interval: S.Interval;
  data: S.InsightData;
  compare: Comparison;
  /** Sleep in the period and the one it's compared with, and by day. */
  sleep: { current: SleepTotals; previous: SleepTotals; days: SleepDay[] };
};

/** A day or a range of days, its data, and the comparison with the same length of time before it. */
export function useTrends(log: readonly Entry[], interval: S.Interval, now: number): Trends {
  return useMemo(() => {
    const days = S.rangeDays(interval);
    const day = days === 1;
    const previous = S.shiftRange(interval, -1);
    // Today so far is compared with yesterday up to the same time of day, not all of yesterday.
    const partialDay = day && S.contains(interval, now);
    const comparison = partialDay ? { start: previous.start, end: previous.start + (now - interval.start) } : previous;
    const data = S.insightData(log, { start: previous.start - DAY, end: interval.end }, now);
    const name = partialDay ? 'this time yesterday' : day ? 'the day before' : `the ${days} days before`;
    // Only against days the log covers: days before the first feed, diaper or sleep would read as days with nothing.
    let first: number | null = null;
    for (let k = log.length - 1; k >= 0 && first === null; k--) if (log[k].kind === 'feed' || log[k].kind === 'diaper' || log[k].kind === 'sleep') first = log[k].at;
    const covered = first !== null && previous.start >= startOfDay(first);
    return {
      interval,
      data,
      sleep: {
        current: sleepTotals(log, interval.start, Math.min(interval.end, Math.max(now, interval.start)), now),
        previous: sleepTotals(log, comparison.start, comparison.end, now),
        days: sleepDays(log, interval.start, interval.end, now),
      },
      compare: new Comparison(name, !day, S.totals(interval, data), S.totals(comparison, data), covered),
    };
  }, [log, interval, now]);
}

// MARK: Comparison

/** The current period against the previous one, phrased for the line under each figure. */
export class Comparison {
  constructor(
    readonly name: string,
    readonly perDay: boolean,
    readonly current: S.Totals,
    readonly previous: S.Totals,
    /** Whether the log reaches back over all of the previous period; with no, there's nothing to compare. */
    readonly covered = true,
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
    if (!this.covered || !had || now === null || before === null) return null;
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

type TopicProps = { trends: Trends };

/** Feeds, Diapers, Sleep or Care for the day. */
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

function Sleep({ trends }: TopicProps) {
  const t = trends.sleep;
  if (t.current.sleeps + t.previous.sleeps === 0 && t.current.totalSec === 0) return null;
  return <StatGrid rows={sleepStats(trends.compare, t)} />;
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
      { title: c.title('Pumped'), glyph: 'pump', tint: p.ink, value: v.pumps === 0 ? '—' : volume(v.pumpedML / c.div), delta: v.pumps === 0 ? null : c.volumeDelta(v.pumpedML, pv.pumpedML, pv.pumps > 0) },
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

function Feeding({ trends: { compare: c } }: TopicProps) {
  const p = usePalette();
  const s = c.current.summary;
  return <StatGrid rows={feedingStats(c, p)} footer={s.longestStretchSec !== null ? { title: 'Longest stretch between feeds', glyph: 'sleep', value: duration(s.longestStretchSec) } : undefined} />;
}

function Diapers({ trends: { compare: c } }: TopicProps) {
  const p = usePalette();
  return <StatGrid rows={diaperStats(c, p)} />;
}

function Care({ trends: { compare: c } }: TopicProps) {
  const t = c.current.care, pt = c.previous.care;
  // Nothing either side: no grid of dashes; the timeline below shows the day.
  if (t.tummySessions + t.baths + pt.tummySessions + pt.baths === 0) return null;
  return <StatGrid rows={careStats(c)} />;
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
