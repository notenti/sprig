// The top of the Log. A range: Today's sections (Feed, Diaper, Sleep, and Care and Health when there are
// any) as count tiles, a day's average over the days so far, and the figures that need a longer look
// (gaps between feeds, the longest without poop, bottle and pumped volume), with small charts by day (by
// week past 60 days); tap a day's bar to open that day. Everything is here: there's no separate charts
// page for a range. Health lists its entries behind See all.
import { nightText } from '../../data/night';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Reanimated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { duration, time, range } from '../../data/format';
import { inGroup, type Group } from '../../data/groups';
import type { Entry } from '../../data/schema';
import { addDays, startOfDay } from '../../data/queries';
import { mixed, type SharedTween, useSharedTween } from '../../ui/motion';
import { volume } from '../../data/units';
import { PillButton, Section } from '../../ui/components';
import { Text, usePalette, SPACE } from '../../ui/theme';
import { Stat } from '../today/Upcoming';
import { lighter, number } from './charts';
import { over } from '../../ui/palette';
import * as B from './breakdown';
import { placeTitle, QUALITY_TITLES } from '../../data/describe';
import { Press } from '../../ui/press';
import { DayTaps } from './DayTaps';
import { remember } from './cache';
import { rhythm } from './rhythm';
import * as S from './stats';
import { spreadFigures } from './spread';
import { at, Boxes, Key, GapHistograms, Ribbon, ShareCurve, shareWords, SleepHistogram } from './SpreadCharts';
import type { Trends } from './Topics';

export function Summary({
  log,
  trends,
  onOpen,
  openDay,
  openRange,
  first,
  birth,
}: {
  /** When logging began (the first feed, diaper or sleep): that day is only part logged. */
  first: number | null;
  /** The baby's birth date, for Week by week's weeks of age. */
  birth: number | null;
  log: readonly Entry[];
  trends: Trends;
  onOpen: (group: Group) => void;
  openDay: (day: number) => void;
  openRange: (start: number, end: number) => void;
}) {
  const p = usePalette();
  const c = trends.totals;
  const s = c.current.summary;
  const per = (v: number) => v / c.div;
  // A range says once, in each heading, that its figures are a day's average.
  const status = 'A day, on average';

  const sleep = trends.sleep.current;
  const slept = sleep.totalSec > 0;
  const care = c.current.care;
  const health = log.filter((e) => inGroup(e, 'health') && S.contains(trends.interval, e.at));
  const { days, careDays, volumeDays: vols } = trends;
  const now = trends.data.now;
  // Past 60 days a bar a day is too thin to read: a bar a week, a day's average over its days so far.
  const weekly = days.length > WEEKLY_AFTER;
  const v = c.current.volumes;
  const so = c.current.solids;
  const po = c.current.potty;
  const nap = lighter(p.ink, 0.55, p.paper);
  // Naps under night sleep in a paler dusk; pumped milk in a paler heather (it's what fills the bottles).
  const napDusk = lighter(p.dusk, 0.55, p.paper);
  const pumped = lighter(p.heather, 0.45, p.paper);
  const mini = (
    title: string,
    fmt: (v: number) => string,
    bars: Bars,
    avg?: number,
    avgFmt = fmt,
    more: { keys?: { color: string; title: string }[]; right?: string; trend?: boolean } = {},
  ) => (
    <MiniBars
      keys={more.keys}
      right={more.right}
      trend={more.trend && !weekly}
      title={`${title} by ${weekly ? 'week, a day on average' : 'day'}`}
      fmt={fmt}
      avg={avg !== undefined && avg > 0 ? { value: avg, text: avgFmt(avg) } : undefined}
      bars={weekly ? byWeek(bars, now) : bars.map((b) => ({ ...b, days: 1 }))}
      now={now}
      open={(b) => (b.days === 1 ? openDay(b.day) : openRange(b.day, addDays(b.day, b.days)))}
    />
  );
  const mins = (m: number) => duration(m * 60);
  const count = (n: number) => String(Math.round(n));
  // The spread under a day's average: the fewest and most over the whole days so far that have that thing logged
  // (a day with none logged was more likely not logged than a day without), once there are three.
  // Today so far and the day logging began are only part days, so they're left out.
  const whole = (day: number) => addDays(day, 1) <= now && (first === null || day !== startOfDay(first));
  const spread = (values: number[], fmt: (v: number) => string) => {
    if (values.length < 3) return undefined;
    const lo = fmt(Math.min(...values));
    const hi = fmt(Math.max(...values));
    return lo === hi ? `${lo} every day` : range(lo, hi);
  };
  const fed = days.filter((d) => whole(d.day) && d.feeds + d.bottles > 0);
  const changed = days.filter((d) => whole(d.day) && d.diapers + d.pee + d.poop + d.inPotty + d.accidents > 0);
  const sleptDays = trends.sleep.days.filter((d) => whole(d.day) && d.napSec + d.nightSec > 0);
  const nursed = s.leftSec + s.rightSec;
  const share = (x: number) => (nursed > 0 ? `${Math.round((x / nursed) * 100)}%` : undefined);
  // Night feeds, a night on average, from the same nights as The nights below.
  const nights = rhythmOf(log, trends.interval, now)
    .nights.map((n) => n.feeds)
    .filter((n): n is number => n !== null);
  const nightFeeds = nights.length ? nights.reduce((a, b) => a + b, 0) / nights.length : null;
  const gaps =
    s.dayIntervalSec !== null && s.nightIntervalSec !== null
      ? `Day ${duration(s.dayIntervalSec)}, night ${duration(s.nightIntervalSec)}`
      : undefined;
  const wake = trends.sleep.wake;
  const bo = B.bottles(trends.interval, trends.data);
  // Away from the page, where pumped goes toward it, so the two never share a shade. Midnight's warm ink would make it
  // a rose beside breast milk's pink, so there it's a paler step of the pink instead.
  const formula = over(p.night ? '#FFFFFF' : p.ink, 0.35, p.heather);
  // Breast milk and formula in one bottle: between the two.
  const mixed = over(p.night ? '#FFFFFF' : p.ink, 0.175, p.heather);
  const shares = B.sleepShares(log, trends.interval);
  const weeks = S.rangeDays(trends.interval) >= 14 ? B.weeks(days, trends.sleep.days, birth, first, now) : [];
  const longestSleep = trends.sleep.longest;
  const sp = remember(log, 'spread', trends.interval, now, () => spreadFigures(log, trends.interval, now, first));
  const vs = sp.versus;
  const beforeTitle = `The ${S.rangeDays(trends.interval)} days before`;
  // A change said in words, with its size: "12m longer", "0.6 fewer"; "The same" when it rounds away.
  // Under `least` (a minute, a tenth of a feed) it's about the same.
  const change = (pair: [number, number], fmt: (v: number) => string, up: string, down: string, least: number) => {
    const d = pair[0] - pair[1];
    return Math.abs(d) < least ? 'About the same' : `${fmt(Math.abs(d))} ${d > 0 ? up : down}`;
  };
  const minutes = (sec: number) => duration(Math.round(sec / 60) * 60);

  return (
    <View>
      {vs && (vs.feeds || vs.asleepSec) && (
        <>
          <Section
            top={0}
            title={`Against the ${S.rangeDays(trends.interval)} days before`}
            sub={S.rangeTitle(vs.before, now)}
          />
          <Tiles>
            {vs.feeds && (
              <Stat
                value={number(vs.feeds[0])}
                label="Feeds"
                wide
                sub={change(vs.feeds, number, 'more', 'fewer', 0.1)}
              />
            )}
            {vs.betweenSec && (
              <Stat
                value={duration(vs.betweenSec[0])}
                label="Between feeds"
                wide
                sub={change(vs.betweenSec, minutes, 'longer', 'shorter', 60)}
              />
            )}
          </Tiles>
          {(vs.longestSec || vs.asleepSec) && (
            <Tiles>
              {vs.longestSec && (
                <Stat
                  value={duration(vs.longestSec[0])}
                  label="Longest sleep"
                  color={p.dusk}
                  wide
                  sub={change(vs.longestSec, minutes, 'longer', 'shorter', 60)}
                />
              )}
              {vs.asleepSec && (
                <Stat
                  value={duration(vs.asleepSec[0])}
                  label="Asleep"
                  color={p.dusk}
                  wide
                  sub={change(vs.asleepSec, minutes, 'more', 'less', 60)}
                />
              )}
            </Tiles>
          )}
        </>
      )}
      <Section top={0} title="Feed" sub={status} />
      <Tiles>
        <Stat
          value={number(per(s.feeds))}
          label="Feeds"
          sub={spread(
            fed.map((d) => d.feeds + d.bottles),
            count,
          )}
        />
        <Stat
          value={s.leftSec > 0 ? duration(per(s.leftSec)) : '–'}
          label="Left"
          color={p.pine}
          wide
          sub={share(s.leftSec)}
        />
        <Stat
          value={s.rightSec > 0 ? duration(per(s.rightSec)) : '–'}
          label="Right"
          color={p.amber}
          wide
          sub={share(s.rightSec)}
        />
      </Tiles>
      {(s.avgIntervalSec !== null || s.avgFeedSec !== null) && (
        <Tiles>
          <Stat
            value={s.avgIntervalSec !== null ? duration(s.avgIntervalSec) : '–'}
            label="Between feeds"
            wide
            sub={gaps}
          />
          <Stat
            value={s.avgFeedSec !== null ? duration(s.avgFeedSec) : '–'}
            label="Feed length"
            sub={s.bottles > 0 && s.avgFeedSec !== null ? 'Nursing' : undefined}
          />
        </Tiles>
      )}
      {(s.longestStretchSec !== null || nightFeeds !== null) && (
        <Tiles>
          <Stat
            value={s.longestStretchSec !== null ? duration(s.longestStretchSec) : '–'}
            label="Longest stretch"
            wide
            sub={
              s.longestStretchAt !== null && s.longestStretchSec !== null
                ? `From ${when(s.longestStretchAt)}`
                : undefined
            }
          />
          <Stat value={nightFeeds !== null ? number(nightFeeds) : '–'} label="Night feeds" sub={nightText()} />
        </Tiles>
      )}
      {mini(
        'Feeds',
        count,
        days.map((d) => ({
          day: d.day,
          stacks: [
            { value: d.feedsLeft, color: p.pine },
            { value: d.feedsRight, color: p.amber },
            { value: d.bottles, color: p.heather },
          ],
        })),
        per(s.feeds),
        number,
        {
          trend: true,
          keys: [
            { color: p.pine, title: 'Started left' },
            { color: p.amber, title: 'Started right' },
            ...(s.bottles > 0 ? [{ color: p.heather, title: 'Bottle' }] : []),
          ],
        },
      )}
      {mini(
        'Nursing time',
        mins,
        days.map((d) => ({
          day: d.day,
          stacks: [
            { value: d.leftMin, color: p.pine },
            { value: d.rightMin, color: p.amber },
          ],
        })),
        per(s.leftSec + s.rightSec) / 60,
      )}
      {s.bottles + v.pumps > 0 && (
        <Tiles>
          {/* Fewer than one a day reads as a total: "0.3 bottles a day" means little. */}
          {s.bottles > 0 &&
            (per(s.bottles) < 1 ? (
              <Stat value={String(s.bottles)} label="Bottles" color={p.heather} sub="In all" />
            ) : (
              <Stat value={number(per(s.bottles))} label="Bottles" color={p.heather} />
            ))}
          {bo && (
            <Stat
              value={volume(bo.avgML)}
              label="Per bottle"
              color={p.heather}
              wide
              sub={
                bo.count >= 3 && volume(bo.minML) !== volume(bo.maxML)
                  ? range(volume(bo.minML), volume(bo.maxML))
                  : undefined
              }
            />
          )}
          {v.pumps > 0 &&
            (per(v.pumps) < 1 ? (
              <Stat
                value={volume(v.pumpedML)}
                label="Pumped"
                color={p.heather}
                wide
                sub={`In all, ${v.pumps} ${v.pumps === 1 ? 'time' : 'times'}`}
              />
            ) : (
              <Stat value={volume(per(v.pumpedML))} label="Pumped" color={p.heather} wide />
            ))}
        </Tiles>
      )}
      {v.bottleML > 0 &&
        mini(
          'Bottle volume',
          volume,
          vols.map((d) => ({
            day: d.day,
            stacks: [
              { value: d.breastMilkML, color: p.heather },
              { value: d.mixedML, color: mixed },
              { value: d.formulaML, color: formula },
            ],
          })),
          per(v.bottleML),
          volume,
          {
            keys:
              bo && [bo.breastMilkML, bo.mixedML, bo.formulaML].filter((x) => x > 0).length > 1
                ? [
                    ...(bo.breastMilkML > 0 ? [{ color: p.heather, title: 'Breast milk' }] : []),
                    ...(bo.mixedML > 0 ? [{ color: mixed, title: 'Mixed' }] : []),
                    ...(bo.formulaML > 0 ? [{ color: formula, title: 'Formula' }] : []),
                  ]
                : undefined,
          },
        )}
      {bo && bo.breastMilkML > 0 && v.pumpedML > 0 && (
        <Compare
          title="Pumped and given in bottles, in all"
          rows={[
            { value: v.pumpedML, color: pumped, label: `${volume(v.pumpedML)} pumped` },
            { value: bo.breastMilkML, color: p.heather, label: `${volume(bo.breastMilkML)} of breast milk in bottles` },
          ]}
        />
      )}
      {v.pumpedML > 0 &&
        mini(
          'Pumped',
          volume,
          vols.map((d) => ({ day: d.day, stacks: [{ value: d.pumpedML, color: pumped }] })),
          per(v.pumpedML),
        )}
      {so.meals > 0 && (
        <Tiles>
          <Stat value={number(per(so.meals))} label="Solids" color={p.heather} wide />
          <Stat value={String(so.foods)} label="Foods in all" color={p.heather} wide />
        </Tiles>
      )}

      <GapHistograms day={sp.dayGaps} night={sp.nightGaps} />
      <ShareCurve
        title="Next feed came within, by day"
        right={sp.dayGaps.length ? `${shareWords(0.9)} within ${at(sp.dayGaps, 0.9)}` : undefined}
        mark={0.9}
        label={`${shareWords(0.9).toLowerCase()} daytime feeds came within ${sp.dayGaps.length ? at(sp.dayGaps, 0.9) : ''} of the one before${
          sp.beforeDayGaps.length ? `, against ${at(sp.beforeDayGaps, 0.9)} before` : ''
        }`}
        lines={[
          { hours: sp.dayGaps, color: p.ink, title: 'These days' },
          { hours: sp.beforeDayGaps, color: p.secondary, title: beforeTitle, dashed: true },
        ]}
      />
      <Ribbon
        title="Between feeds, week by week"
        color={p.ink}
        weeks={sp.weeks.map((w) => ({ start: w.start, spread: w.gaps }))}
      />

      <Section top={0} title={po.tries > 0 ? 'Diaper and potty' : 'Diaper'} sub={status} />
      <Tiles>
        <Stat
          value={number(per(s.pee))}
          label="Pee"
          color={p.rain}
          sub={spread(
            changed.map((d) => d.pee),
            count,
          )}
        />
        <Stat
          value={number(per(s.poop))}
          label="Poop"
          color={p.bark}
          sub={spread(
            changed.map((d) => d.poop),
            count,
          )}
        />
        <Stat
          value={number(per(s.diapers))}
          label="Diapers"
          color={p.iris}
          sub={spread(
            changed.map((d) => d.diapers),
            count,
          )}
        />
      </Tiles>
      {s.longestPoopGapSec !== null && (
        <Tiles>
          <Stat value={duration(s.longestPoopGapSec)} label="Longest without poop" wide />
        </Tiles>
      )}
      {po.tries > 0 && (
        <Tiles>
          <Stat value={number(per(po.inPotty))} label="In the potty" color={p.iris} wide />
          <Stat value={number(per(po.accidents))} label="Accidents" wide />
        </Tiles>
      )}
      {mini(
        'Pee and poop',
        (n) => String(Math.round(n)),
        days.map((d) => ({
          day: d.day,
          stacks: [
            { value: d.pee, color: p.rain },
            { value: d.poop, color: p.bark },
          ],
        })),
        undefined,
        undefined,
        { right: `Average ${number(per(s.pee))} pee, ${number(per(s.poop))} poop` },
      )}
      {po.tries > 0 &&
        mini(
          'In the potty and accidents',
          (n) => String(Math.round(n)),
          days.map((d) => ({
            day: d.day,
            stacks: [
              { value: d.inPotty, color: p.iris },
              { value: d.accidents, color: nap },
            ],
          })),
        )}

      <Section top={0} title="Sleep" sub={slept ? status : 'Not logged'} />
      <Tiles>
        <Stat
          value={slept ? duration(per(sleep.totalSec)) : '–'}
          label="Asleep"
          color={p.dusk}
          wide
          sub={slept ? `Night ${duration(per(sleep.nightSec))}, naps ${duration(per(sleep.napSec))}` : undefined}
        />
        <Stat
          value={longestSleep ? duration(longestSleep.sec) : '–'}
          label="Longest"
          color={p.dusk}
          wide
          sub={longestSleep ? `From ${when(longestSleep.at)}` : undefined}
        />
      </Tiles>
      {slept && (
        <Tiles>
          <Stat
            value={wake.length ? duration((wake.reduce((a, b) => a + b, 0) / wake.length) * 60) : '–'}
            label="Awake between naps"
            color={p.dusk}
            wide
            sub={wake.length ? `Longest ${duration(Math.max(...wake) * 60)}` : undefined}
          />
          <Stat
            value={number(per(sleep.naps))}
            label="Naps"
            color={p.dusk}
            sub={spread(
              sleptDays.map((d) => d.naps),
              count,
            )}
          />
        </Tiles>
      )}
      {slept &&
        mini(
          'Sleep',
          duration,
          trends.sleep.days.map((d) => ({
            day: d.day,
            stacks: [
              { value: d.nightSec, color: p.dusk },
              { value: d.napSec, color: napDusk },
            ],
          })),
          per(sleep.totalSec),
          duration,
          {
            trend: true,
            keys: [
              { color: p.dusk, title: 'Night' },
              { color: napDusk, title: 'Naps' },
            ],
          },
        )}

      {slept && <SleepHistogram sleeps={sp.sleeps} />}
      <ShareCurve
        title="Longest sleep a night, at least"
        least={5}
        right={sp.longest.length ? `${shareWords(0.5)} the nights past ${at(sp.longest, 0.5)}` : undefined}
        atLeast
        mark={0.5}
        label={`half the nights' longest sleep went past ${sp.longest.length ? at(sp.longest, 0.5) : ''}${
          sp.beforeLongest.length ? `, against ${at(sp.beforeLongest, 0.5)} before` : ''
        }`}
        lines={[
          { hours: sp.longest, color: p.dusk, title: 'These nights' },
          {
            hours: sp.beforeLongest,
            color: p.secondary,
            title: `The ${S.rangeDays(trends.interval)} nights before`,
            dashed: true,
          },
        ]}
      />
      <Boxes
        title="Longest sleep a night, week by week"
        color={p.dusk}
        weeks={sp.weeks.map((w) => ({ start: w.start, spread: w.longest }))}
      />

      {shares.placed >= 5 && (
        <ShareBar
          title="Where"
          color={p.dusk}
          of={`Of ${shares.placed} sleeps with a place`}
          parts={shares.places.map((x) => ({ label: placeTitle(x.key).toLowerCase(), count: x.count }))}
        />
      )}
      {shares.rated >= 5 && (
        <ShareBar
          title="How it went"
          color={p.dusk}
          of={`Of ${shares.rated} sleeps`}
          parts={shares.qualities.map((x) => ({ label: QUALITY_TITLES[x.key].toLowerCase(), count: x.count }))}
        />
      )}

      {care.tummySessions + care.baths > 0 && (
        <>
          <Section top={0} title="Care" sub={status} />
          <Tiles>
            <Stat
              value={care.tummySec > 0 ? duration(per(care.tummySec)) : '–'}
              label="Tummy time"
              color={p.tide}
              wide
            />
            {/* A count for the whole range: "0.3 baths a day" reads oddly. */}
            <Stat value={String(care.baths)} label="Baths in all" color={p.tide} wide />
          </Tiles>
          {care.tummySec > 0 &&
            mini(
              'Tummy time',
              duration,
              careDays.map((d) => ({
                day: d.day,
                stacks: [{ value: d.tummySec, color: p.tide }],
              })),
              per(care.tummySec),
            )}
        </>
      )}

      {health.length > 0 && (
        <Section
          top={0}
          title="Health"
          sub={healthLine(health)}
          action={<PillButton title="See all" label="Health, see all" chevron onPress={() => onOpen('health')} />}
        />
      )}

      {weeks.length > 1 && <WeekByWeek weeks={weeks} now={now} open={(w) => openRange(w.day, B.weekEnd(w))} />}
    </View>
  );
}

/** "Tue, 11:40 PM": when something in a range began. */
function when(at: number) {
  return `${new Date(at).toLocaleDateString([], { weekday: 'short' })}, ${time(at)}`;
}

/** The range's rhythm (its nights), shared with The nights below through the cache. */
const rhythmOf = (log: readonly Entry[], interval: S.Interval, now: number) =>
  remember(log, 'rhythm', interval, now, () => rhythm(log, interval, now));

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
    .join(', ');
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
      stacks: week[0].stacks.map((x, k) => ({
        color: x.color,
        value: week.reduce((t, b) => t + b.stacks[k].value, 0) / begun,
      })),
    });
  }
  return out;
}
/**
 * A small chart by day (or week): one stacked bar each, scaled to the busiest, which the title row names
 * so the bars mean something. A day that has passed with nothing logged keeps a thin stub, so it reads as none
 * rather than not yet; later days stay empty. Each day's bar opens that day; a week's bar shows that week.
 * The days are named under the bars (each weekday in a week, about five dates past that, today in ink), and where
 * a tile above gives the figure as a day's average, a dashed line marks it at that height.
 */
function MiniBars({
  title,
  fmt,
  avg,
  keys,
  right,
  trend,
  bars,
  now,
  open,
}: {
  /** A line through the bars: the average of the seven days up to each (from the seventh day, past two weeks). */
  trend?: boolean;
  title: string;
  fmt: (v: number) => string;
  /** The tile's figure, a day on average, and how to write it. */
  avg?: { value: number; text: string };
  /** What the stacks are, when their colors alone don't say. */
  keys?: { color: string; title: string }[];
  /** In place of "Most …" on the title row (pee and poop, where a bar's total adds two different things). */
  right?: string;
  bars: Bar[];
  now: number;
  open: (bar: Bar) => void;
}) {
  const c = usePalette();
  const [width, setWidth] = useState(0);
  const stride = Math.max(1, bars[0]?.stacks.length ?? 1);
  const totals = bars.map((b) => b.stacks.reduce((t, x) => t + x.value, 0));
  const max = Math.max(0, ...totals);
  const most = fmt(max);
  // The stacks of every bar (the first at the bottom), eased on the UI thread: the old bars stretch over the new
  // count and grow or shrink to their heights, and the scale and the average ease with them.
  const tw = useSharedTween(
    bars.flatMap((b) => (b.day > now ? Array<number>(stride).fill(0) : b.stacks.map((x) => x.value))),
    { stride },
  );
  const scale = useSharedTween([max, avg?.value ?? 0]);
  const gap = bars.length > 20 ? 2 : bars.length > 10 ? 4 : 6;
  const bw = (width - gap * (bars.length - 1)) / bars.length;
  const empty = bars
    .map((b, i) => (b.day <= now && totals[i] === 0 ? `M${i * (bw + gap)} ${MINI_HEIGHT - 2} h${bw} v2 h${-bw} Z` : ''))
    .join(' ');
  const line = useAnimatedProps(() => {
    const [m, a] = mixed(scale);
    const y = m > 0 ? Math.max(0.75, MINI_HEIGHT - (a / m) * MINI_HEIGHT) : -10;
    return { d: `M0 ${y} H${width}` };
  });
  // The week's average to each day, once seven days have passed, for two weeks or more of days gone by.
  const done = bars.filter((b) => b.day <= now).length;
  const running =
    trend && done >= 14 && width > 0 && max > 0
      ? totals
          .flatMap((_, i) => {
            if (i < 6 || addDays(bars[i].day, 1) > now) return [];
            const avg = totals.slice(i - 6, i + 1).reduce((a, b) => a + b, 0) / 7;
            return [`${i * (bw + gap) + bw / 2} ${MINI_HEIGHT - (avg / max) * MINI_HEIGHT}`];
          })
          .join(' L')
      : '';
  const runningPath = running ? `M${running}` : '';
  if (max === 0) return null;
  const weekly = bars[0]?.days !== 1;
  const named = bars.length <= 7 && !weekly;
  // About five labels past a week, every `every` bars, each a date.
  const every = named ? 1 : Math.max(1, Math.ceil(bars.length / 5));
  const today = startOfDay(now);
  const slot = bw + gap;
  return (
    <View style={{ paddingBottom: SPACE.inset }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          paddingBottom: SPACE.near,
          gap: SPACE.near,
        }}
      >
        <Text variant="footnote" tone="secondary" style={{ flexShrink: 1 }}>
          {title}
        </Text>
        <Text variant="footnote" tone="secondary" figures>
          {right ?? (avg ? `Average ${avg.text}, most ${most}` : `Most ${most}`)}
        </Text>
      </View>
      <View style={{ height: MINI_HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <Svg width={width} height={MINI_HEIGHT} style={StyleSheet.absoluteFill} pointerEvents="none">
            {empty !== '' && <Path d={empty} fill={c.hairline} />}
            {/* Top layer first: each layer is the bar up to that stack, drawn in that stack's color. */}
            {Array.from({ length: stride }, (_, k) => stride - 1 - k).map((j) => (
              <Layer
                key={j}
                tw={tw}
                scale={scale}
                width={width}
                stride={stride}
                upto={j}
                color={bars[0].stacks[j].color}
              />
            ))}
            {avg && !runningPath && (
              <>
                <AnimatedPath animatedProps={line} stroke={c.ink} strokeWidth={1.25} strokeDasharray="3 3" />
              </>
            )}
            {runningPath && (
              <Path d={runningPath} fill="none" stroke={c.paper} strokeWidth={4.5} strokeLinejoin="round" />
            )}
            {runningPath && <Path d={runningPath} fill="none" stroke={c.ink} strokeWidth={2} strokeLinejoin="round" />}
          </Svg>
        )}
        <DayTaps
          count={bars.length}
          gap={gap}
          can={(i) => bars[i].day <= now}
          onOpen={(i) => open(bars[i])}
          hint={
            weekly
              ? 'Swipe up or down to choose a week, double tap to show it'
              : 'Swipe up or down to choose a day, double tap to open it'
          }
          label={(i) => {
            const b = bars[i];
            const date = new Date(b.day).toLocaleDateString([], {
              weekday: b.days === 1 ? 'long' : undefined,
              month: 'long',
              day: 'numeric',
            });
            return `${b.days === 1 ? date : `The week from ${date}`}, ${totals[i] > 0 ? fmt(totals[i]) : 'none'}`;
          }}
        />
      </View>
      <View style={{ height: 20 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {width > 0 &&
          bars.map((b, i) => {
            if (i % every !== 0) return null;
            const current = b.day <= today && today < addDays(b.day, b.days);
            const w = named ? Math.max(bw, 28) : 52;
            return (
              <Text
                key={b.day}
                variant="caption"
                weight={current ? 700 : 400}
                figures
                color={current ? c.ink : c.secondary}
                numberOfLines={1}
                style={{
                  position: 'absolute',
                  top: 3,
                  left: Math.min(Math.max(named ? i * slot + bw / 2 - w / 2 : i * slot, 0), width - w),
                  width: w,
                  textAlign: named ? 'center' : 'left',
                }}
              >
                {named
                  ? new Date(b.day).toLocaleDateString([], { weekday: 'narrow' })
                  : new Date(b.day).toLocaleDateString([], { month: 'short', day: 'numeric' })}
              </Text>
            );
          })}
      </View>
      {keys && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.inset, paddingTop: SPACE.part }}>
          {keys.map((k) => (
            <View key={k.title} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: k.color }} />
              <Text variant="caption" tone="secondary">
                {k.title}
              </Text>
            </View>
          ))}
          {runningPath !== '' && <Key color={c.ink} title="The 7 days’ average to each day" line />}
        </View>
      )}
    </View>
  );
}

const AnimatedPath = Reanimated.createAnimatedComponent(Path);

/** One layer of a small chart's bars: each bar from the bottom up to stack `upto`, as one path. */
function Layer({
  tw,
  scale,
  width,
  stride,
  upto,
  color,
}: {
  tw: SharedTween;
  scale: SharedTween;
  width: number;
  stride: number;
  upto: number;
  color: string;
}) {
  const props = useAnimatedProps(() => ({ d: barsPath(mixed(tw), mixed(scale)[0], width, stride, upto) }));
  return <AnimatedPath animatedProps={props} fill={color} />;
}

/**
 * A small chart's bars as one path, from each bar's `stride` stacks: every bar from the bottom to the top of stack
 * `upto`. Rounded like a tile's corners, at most 3 points: at the bottom always, at the top only where nothing is
 * stacked over it.
 */
function barsPath(v: number[], max: number, width: number, stride: number, upto: number) {
  'worklet';
  const n = Math.floor(v.length / stride);
  if (n === 0 || !(max > 0)) return 'M0 0';
  const gap = n > 20 ? 2 : n > 10 ? 4 : 6;
  const w = (width - gap * (n - 1)) / n;
  let d = '';
  for (let i = 0; i < n; i++) {
    let total = 0;
    let part = 0;
    let above = 0;
    for (let k = 0; k < stride; k++) {
      const x = Math.max(0, v[i * stride + k]);
      total += x;
      if (k <= upto) part += x;
      else above += x;
    }
    if (!(total > 0) || !(part > 0)) continue;
    const full = Math.max(Math.min(3, total * 1000), (total / max) * MINI_HEIGHT);
    const h = (part / total) * full;
    if (h < 0.25) continue;
    const x = i * (w + gap);
    const y = MINI_HEIGHT - h;
    const r = Math.min(3, w / 2, h / 2);
    const rt = above <= 0 ? r : 0;
    d += `M${x} ${y + rt} Q${x} ${y} ${x + rt} ${y} H${x + w - rt} Q${x + w} ${y} ${x + w} ${y + rt} V${MINI_HEIGHT - r} Q${x + w} ${MINI_HEIGHT} ${x + w - r} ${MINI_HEIGHT} H${x + r} Q${x} ${MINI_HEIGHT} ${x} ${MINI_HEIGHT - r} Z `;
  }
  return d || 'M0 0';
}

/** Two totals side by side as bars on one scale, each labelled (pumped against breast milk given in bottles). */
function Compare({ title, rows }: { title: string; rows: { value: number; color: string; label: string }[] }) {
  const max = Math.max(...rows.map((r) => r.value));
  return (
    <View
      style={{ paddingBottom: SPACE.group, gap: SPACE.near }}
      accessible
      accessibilityLabel={`${title}: ${rows.map((r) => r.label).join(', ')}`}
    >
      <Text variant="footnote" tone="secondary">
        {title}
      </Text>
      {rows.map((r) => (
        <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
          <View style={{ flex: 1, flexDirection: 'row' }}>
            <View style={{ flex: r.value / max, height: 16, borderRadius: 4, backgroundColor: r.color }} />
            <View style={{ flex: 1 - r.value / max }} />
          </View>
          <Text variant="footnote" weight={600} figures style={{ flex: 1.3 }} numberOfLines={2}>
            {r.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Shares of a whole as one bar in steps of its color, most first, then each part's percentage; past four, the rest is "other". */
function ShareBar({
  title,
  of,
  parts,
  color,
}: {
  title: string;
  of: string;
  parts: { label: string; count: number }[];
  color: string;
}) {
  const c = usePalette();
  const total = parts.reduce((t, x) => t + x.count, 0);
  const shown =
    parts.length > 4
      ? [...parts.slice(0, 3), { label: 'other', count: parts.slice(3).reduce((t, x) => t + x.count, 0) }]
      : parts;
  const steps = [0, 0.45, 0.65, 0.8];
  const pct = (n: number) => `${Math.round((n / total) * 100)}%`;
  return (
    <View
      style={{ paddingBottom: SPACE.group }}
      accessible
      accessibilityLabel={`${title}, ${of.toLowerCase()}: ${shown.map((x) => `${pct(x.count)} ${x.label}`).join(', ')}`}
    >
      <View
        style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: SPACE.near, gap: SPACE.near }}
      >
        <Text variant="footnote" tone="secondary">
          {title}
        </Text>
        <Text variant="footnote" tone="secondary" figures>
          {of}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', height: 16, gap: SPACE.part, borderRadius: 4, overflow: 'hidden' }}>
        {shown.map((x, k) => (
          <View key={x.label} style={{ flex: x.count, backgroundColor: lighter(color, steps[k], c.paper) }} />
        ))}
      </View>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          columnGap: SPACE.inset,
          rowGap: SPACE.part,
          paddingTop: SPACE.near,
        }}
      >
        {shown.map((x) => (
          <Text key={x.label} variant="footnote" tone="secondary" figures>
            <Text variant="footnote" weight={600} figures>
              {pct(x.count)}
            </Text>{' '}
            {x.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

/**
 * The range week by week (by week of age with a birth date): each week's day on average over its whole days with
 * that thing logged, and its longest sleep. A row opens that week.
 */
function WeekByWeek({ weeks, now, open }: { weeks: B.Week[]; now: number; open: (w: B.Week) => void }) {
  const c = usePalette();
  const cols: { title: string; get: (w: B.Week) => string; color?: string }[] = [
    { title: 'Feeds', get: (w) => (w.feeds === null ? '–' : number(w.feeds)) },
    { title: 'Asleep', get: (w) => (w.asleepSec === null ? '–' : duration(w.asleepSec)), color: c.dusk },
    { title: 'Longest sleep', get: (w) => (w.longestSec === null ? '–' : duration(w.longestSec)) },
    { title: 'Pee', get: (w) => (w.pee === null ? '–' : number(w.pee)), color: c.rain },
    { title: 'Poop', get: (w) => (w.poop === null ? '–' : number(w.poop)), color: c.bark },
  ];
  const flex = [1.1, 1, 1.35, 1.25, 0.8, 0.8];
  const title = (w: B.Week) =>
    w.age !== null ? `Week ${w.age}` : new Date(w.day).toLocaleDateString([], { month: 'short', day: 'numeric' });
  const note = (w: B.Week) => {
    if (B.weekEnd(w) > now)
      return w.whole === 0 ? 'Today so far' : `${w.whole} ${w.whole === 1 ? 'day' : 'days'} so far`;
    return w.logged < w.whole ? `${w.logged} of ${w.whole} days logged` : undefined;
  };
  return (
    <>
      <Section top={0} title="Week by week" sub="A day, on average, over the days logged" />
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingBottom: SPACE.near }}>
        <Text variant="caption" weight={600} tone="secondary" style={{ flex: flex[0] }}>
          {weeks[0].age !== null ? 'Age' : 'From'}
        </Text>
        {cols.map((col, k) => (
          <Text
            key={col.title}
            variant="caption"
            weight={600}
            tone="secondary"
            style={{ flex: flex[k + 1], textAlign: 'right' }}
          >
            {col.title}
          </Text>
        ))}
      </View>
      {weeks.map((w) => {
        const n = note(w);
        const whole = B.weekEnd(w) <= now || w.whole > 0;
        return (
          <Press
            key={w.day}
            give="fade"
            onPress={() => open(w)}
            accessibilityRole="button"
            accessibilityLabel={[title(w), n, ...cols.map((col) => `${col.title} ${col.get(w)}`)]
              .filter(Boolean)
              .join(', ')}
            accessibilityHint="Shows that week"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              minHeight: 48,
              paddingVertical: SPACE.near,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: c.hairline,
            }}
          >
            <View style={{ flex: flex[0] }}>
              <Text variant="subheadline" weight={600}>
                {title(w)}
              </Text>
              {n && (
                <Text variant="footnote" tone="secondary" numberOfLines={2}>
                  {n}
                </Text>
              )}
            </View>
            {cols.map((col, k) => (
              <Text
                key={col.title}
                variant="subheadline"
                weight={500}
                figures
                color={whole ? col.color : undefined}
                tone={whole ? 'ink' : 'secondary'}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ flex: flex[k + 1], textAlign: 'right' }}
              >
                {col.get(w)}
              </Text>
            ))}
          </Press>
        );
      })}
      <View style={{ height: SPACE.group }} />
    </>
  );
}

function Tiles({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: SPACE.near, paddingBottom: SPACE.group }}>{children}</View>;
}
