// A range's timeline, added up rather than drawn day by day. "A typical day": every day laid over one,
// how often the baby was asleep at each time of day (taller where asleep on more of the days) with the usual
// bedtime and wake-up marked, and when feeds start, a day on average, by side. "The nights": each evening's
// bedtime, longest sleep and feeds, so it shows which way the nights are going; tap a night to open its day.
import { nightText } from '../../data/night';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Reanimated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { duration, uses24Hour } from '../../data/format';
import type { Entry } from '../../data/schema';
import { clockTime } from '../../data/sleep';
import { Hairline, SectionHead } from '../../ui/components';
import { mixed, type SharedTween, useSharedTween } from '../../ui/motion';
import { Text, usePalette, SPACE } from '../../ui/theme';
import { shortHour } from '../insights/charts';
import { type Night, rhythm } from '../insights/rhythm';
import { remember } from '../insights/cache';
import { DayTaps } from '../insights/DayTaps';
import * as S from '../insights/stats';
import type { Interval } from '../insights/stats';

/** Sleep is dusk, muted. */
const SLEEP_OPACITY = 0.3;
const ASLEEP_H = 84;
const FEEDS_H = 56;
const NIGHT_H = 48;
/** Room on the right of the nights' charts for their top and bottom values. */
const SCALE_W = 56;

const AnimatedPath = Reanimated.createAnimatedComponent(Path);
const AnimatedCircle = Reanimated.createAnimatedComponent(Circle);

export function PeriodRhythm({
  log,
  interval,
  now,
  openDay,
}: {
  log: readonly Entry[];
  interval: Interval;
  now: number;
  openDay: (day: number) => void;
}) {
  const c = usePalette();
  const [width, setWidth] = useState(0);
  const r = useMemo(
    () => remember(log, 'rhythm', interval, now, () => rhythm(log, interval, now)),
    [log, interval, now],
  );
  const span = S.rangeDays(interval);
  const x = (hours: number) => (hours / 24) * width;
  const hasBottles = r.feeds.some((f) => f.bottle > 0);
  // Everything drawn eases from the last range's shape to this one's, on the UI thread.
  const sub =
    r.days === span ? `All ${r.days} days laid over one` : `The ${r.days} days with anything logged, laid over one`;
  const asleep = useSharedTween(r.asleep.map((v) => v ?? NaN));
  const feeds = useSharedTween([
    ...r.feeds.flatMap((f) => [f.left, f.right, f.bottle]),
    Math.max(0.0001, ...r.feeds.map((f) => f.left + f.right + f.bottle)),
  ]);

  if (r.days < 2) {
    return (
      <>
        <SectionHead title="A typical day" />
        <Text variant="footnote" tone="secondary" style={{ paddingBottom: SPACE.near }}>
          Once two days are logged, they’re laid over one here.
        </Text>
      </>
    );
  }

  return (
    <>
      <SectionHead title="A typical day" sub={sub} />
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Label title="Asleep, how often" note={`Taller where asleep on more of the ${r.sleepDays} days`} />
        <View style={{ height: ASLEEP_H }} accessible accessibilityLabel={asleepSummary(r.bedtime, r.wakeUp)}>
          {width > 0 && (
            <Svg width={width} height={ASLEEP_H} style={{ position: 'absolute' }}>
              {[6, 12, 18].map((h) => (
                <Rect key={h} x={x(h) - 0.5} y={0} width={1} height={ASLEEP_H} fill={c.hairline} />
              ))}
              <AsleepArea tw={asleep} width={width} color={c.dusk} />
              <Rect x={0} y={ASLEEP_H - 1} width={width} height={1} fill={c.hairline} />
            </Svg>
          )}
          {width > 0 && <Marks wake={r.wakeUp} bed={r.bedtime} width={width} />}
        </View>

        <View style={{ height: SPACE.group }} />
        <Label title="Feeds, by the hour they start" note="A day on average" />
        <View style={{ height: FEEDS_H }} accessible accessibilityLabel={feedSummary(r.feeds)}>
          {width > 0 && (
            <Svg width={width} height={FEEDS_H}>
              <FeedLayer tw={feeds} width={width} j={0} color={c.pine} />
              <FeedLayer tw={feeds} width={width} j={1} color={c.amber} />
              <FeedLayer tw={feeds} width={width} j={2} color={c.heather} />
              <Rect x={0} y={FEEDS_H - 1} width={width} height={1} fill={c.hairline} />
            </Svg>
          )}
        </View>
        <View style={{ height: 18 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {width > 0 &&
            [0, 6, 12, 18, 24].map((h) => (
              <Text
                key={h}
                variant="caption"
                tone="secondary"
                style={{
                  position: 'absolute',
                  top: 2,
                  width: 32,
                  left: Math.min(Math.max(x(h) - 16, 0), width - 32),
                  textAlign: h === 0 ? 'left' : h === 24 ? 'right' : 'center',
                }}
              >
                {shortHour(h)}
              </Text>
            ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.inset, paddingTop: SPACE.near }}>
          <Key color={c.dusk} faded title="Asleep" />
          <Key color={c.pine} title="Left" />
          <Key color={c.amber} title="Right" />
          {hasBottles && <Key color={c.heather} title="Bottle" />}
        </View>
      </View>

      <View style={{ height: SPACE.section }} />
      <Hairline />
      <View style={{ height: SPACE.section }} />
      <Nights nights={r.nights} bed={r.bedtime} now={now} openDay={openDay} />
    </>
  );
}

/** The share asleep as a stepped area, one step a quarter hour; a time no day has reached yet stays empty. */
function AsleepArea({ tw, width, color }: { tw: SharedTween; width: number; color: string }) {
  const props = useAnimatedProps(() => {
    const v = mixed(tw);
    let d = '';
    let open = false;
    for (let k = 0; k < v.length; k++) {
      const x0 = (k / v.length) * width;
      const x1 = ((k + 1) / v.length) * width;
      if (Number.isNaN(v[k])) {
        if (open) d += ` L${x0} ${ASLEEP_H} Z`;
        open = false;
        continue;
      }
      const y = ASLEEP_H - v[k] * (ASLEEP_H - 14);
      d += open ? ` L${x0} ${y} L${x1} ${y}` : `M${x0} ${ASLEEP_H} L${x0} ${y} L${x1} ${y}`;
      open = true;
    }
    if (open) d += ` L${width} ${ASLEEP_H} Z`;
    return { d: d || 'M0 0' };
  });
  return <AnimatedPath animatedProps={props} fill={color} fillOpacity={SLEEP_OPACITY} />;
}

/** One side's (or bottles') part of the feeds by hour, stacked left, right, bottle; the last value is the busiest hour. */
function FeedLayer({ tw, width, j, color }: { tw: SharedTween; width: number; j: number; color: string }) {
  const props = useAnimatedProps(() => {
    const v = mixed(tw);
    const max = v[v.length - 1];
    const unit = (FEEDS_H - 4) / max;
    const w = width / 24 - 2;
    let d = '';
    for (let h = 0; h < 24; h++) {
      let below = 0;
      for (let k = 0; k < j; k++) below += v[h * 3 + k];
      const hh = v[h * 3 + j] * unit;
      if (!(hh > 0.25)) continue;
      const y = FEEDS_H - 1 - below * unit - hh;
      d += `M${(h / 24) * width + 1} ${y} h${w} v${Math.max(hh - 0.5, 0.5)} h${-w} Z `;
    }
    return { d: d || 'M0 0' };
  });
  return <AnimatedPath animatedProps={props} fill={color} />;
}

/** The usual wake-up and bedtime. */
function Marks({ wake, bed, width }: { wake: number | null; bed: number | null; width: number }) {
  const c = usePalette();
  const wakeAt = wake ?? 0,
    bedAt = bed ?? 0;
  const marks = [
    wake !== null && { key: 'up', at: wakeAt, label: `Up ${clockTime(wakeAt)}` },
    bed !== null && { key: 'bed', at: bedAt, label: `Bed ${clockTime(bedAt)}` },
  ].filter((m): m is { key: string; at: number; label: string } => !!m);
  return marks.map((m) => {
    const at = (((m.at / 60) % 24) / 24) * width;
    const right = at > width * 0.6;
    return (
      <View key={m.key} pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
        <View
          style={{
            position: 'absolute',
            left: at - 0.75,
            top: 12,
            bottom: 0,
            width: 1.5,
            backgroundColor: c.ink,
          }}
        />
        <Text
          variant="caption"
          weight={600}
          figures
          numberOfLines={1}
          style={{
            position: 'absolute',
            top: -2,
            ...(right ? { right: width - at + 4 } : { left: at + 4 }),
          }}
        >
          {m.label}
        </Text>
      </View>
    );
  });
}

/** A night on its own (or every night, a week or less): a dot that moves with its line. */
function Dot({ line, scale, i, cx }: { line: SharedTween; scale: SharedTween; i: number; cx: number }) {
  const c = usePalette();
  const props = useAnimatedProps(() => {
    const v = mixed(line)[i];
    const [l, h] = mixed(scale);
    return {
      cy: Number.isNaN(v) || v === undefined ? -10 : 6 + (1 - (v - l) / (h - l)) * (NIGHT_H - 12),
    };
  });
  return <AnimatedCircle animatedProps={props} cx={cx} r={3} fill={c.ink} stroke={c.paper} strokeWidth={1.5} />;
}

/** The nights one by one: three small line charts sharing one row of days, each night a button opening its day. */
function Nights({
  nights,
  bed,
  now,
  openDay,
}: {
  nights: Night[];
  bed: number | null;
  now: number;
  openDay: (day: number) => void;
}) {
  const week = nights.length <= 7;
  // About five labels along the bottom past a week, every `every` nights.
  const every = Math.max(1, Math.ceil(nights.length / 5));
  const c = usePalette();
  const [width, setWidth] = useState(0);
  const avg = (xs: (number | null)[]) => {
    const v = xs.filter((n): n is number => n !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const longest = avg(nights.map((n) => n.longestSec));
  const feeds = avg(nights.map((n) => n.feeds));
  const plotW = Math.max(0, width - SCALE_W);
  const colW = plotW / Math.max(1, nights.length);
  const today = new Date(now).setHours(0, 0, 0, 0);
  // The dates along the bottom, counted back from the last night so it's always named, each box clear of the next
  // (one pushed in from an edge would run into its neighbour, so it's left out).
  const labelW = week ? 32 : 52;
  const labels: { i: number; left: number }[] = [];
  for (let i = nights.length - 1, right = Infinity; i >= 0; i--) {
    if (!week && (nights.length - 1 - i) % every !== 0) continue;
    const w = Math.max(colW, labelW);
    const left = Math.min(Math.max(i * colW + colW / 2 - w / 2, 0), plotW - w);
    if (left + w > right) continue;
    labels.push({ i, left });
    right = left;
  }

  return (
    <>
      <SectionHead title="The nights" sub={`Each evening, ${nightText()}`} />
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Line
          title="Bedtime"
          value={bed === null ? null : `Around ${clockTime(bed)}`}
          values={nights.map((n) => n.bedtime)}
          width={plotW}
          fmt={shortClock}
          later
        />
        <Line
          title="Longest sleep"
          value={longest === null ? null : `${duration(longest)} on average`}
          values={nights.map((n) => n.longestSec)}
          width={plotW}
          fmt={duration}
        />
        <Line
          title="Night feeds"
          value={feeds === null ? null : `${Math.round(feeds * 10) / 10} a night on average`}
          values={nights.map((n) => n.feeds)}
          width={plotW}
          fmt={(n) => String(Math.round(n))}
          zero
        />

        <View style={{ height: 20 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {width > 0 &&
            labels.map(({ i, left }) => {
              const n = nights[i];
              const date = new Date(n.day);
              const w = Math.max(colW, labelW);
              return (
                <Text
                  key={n.day}
                  variant="caption"
                  weight={n.day === today ? 700 : 500}
                  figures
                  color={n.day === today ? c.ink : c.secondary}
                  style={{
                    position: 'absolute',
                    top: 2,
                    left,
                    width: w,
                    textAlign: 'center',
                  }}
                >
                  {week
                    ? date.toLocaleDateString([], { weekday: 'narrow' })
                    : date.toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                      })}
                </Text>
              );
            })}
        </View>

        {/* Each night is a button opening its day; nights still to come aren't. */}
        <DayTaps
          count={nights.length}
          style={{ right: SCALE_W }}
          can={(i) => nights[i].day <= now}
          onOpen={(i) => openDay(nights[i].day)}
          hint="Swipe up or down to choose a night, double tap to open its day"
          label={(i) => {
            const n = nights[i];
            const title = new Date(n.day).toLocaleDateString([], {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            });
            const parts = [
              n.bedtime !== null && `bedtime ${clockTime(n.bedtime)}`,
              n.longestSec !== null && `longest sleep ${duration(n.longestSec)}`,
              n.feeds !== null && `${n.feeds} night ${n.feeds === 1 ? 'feed' : 'feeds'}`,
            ].filter(Boolean);
            return [`${title} evening`, ...parts].join(', ');
          }}
        />
      </View>
    </>
  );
}

/** One measure across the nights: a line through the nights that have it, broken where a night has none. */
function Line({
  title,
  value,
  values,
  width,
  fmt,
  later,
  zero,
}: {
  title: string;
  value: string | null;
  values: (number | null)[];
  width: number;
  fmt: (v: number) => string;
  later?: boolean;
  zero?: boolean;
}) {
  const c = usePalette();
  const known = values.filter((v): v is number => v !== null);
  const colW = width / Math.max(1, values.length);
  // The line bends to its new shape (the old one stretched over the new number of nights first), and its scale eases.
  const line = useSharedTween(values.map((v) => v ?? NaN));
  let lo = known.length ? Math.min(...known) : 0;
  let hi = known.length ? Math.max(...known) : 1;
  if (zero) lo = 0;
  if (hi - lo < (later ? 60 : zero ? 2 : 3600)) {
    // A flat stretch shouldn't look jagged: at least an hour (or two feeds) top to bottom.
    const span = later ? 60 : zero ? 2 : 3600;
    const mid = (hi + lo) / 2;
    lo = zero ? 0 : mid - span / 2;
    hi = zero ? Math.max(hi, span) : mid + span / 2;
  }
  const scale = useSharedTween([lo, hi]);
  const y = (v: number) => 6 + (1 - (v - lo) / (hi - lo)) * (NIGHT_H - 12);
  const top = fmt(hi);
  const bottom = fmt(lo);
  const path = useAnimatedProps(() => {
    const v = mixed(line);
    const [l, h] = mixed(scale);
    const w = width / Math.max(1, v.length);
    let d = '';
    for (let i = 0; i < v.length; i++) {
      if (Number.isNaN(v[i])) continue;
      const py = 6 + (1 - (v[i] - l) / (h - l)) * (NIGHT_H - 12);
      d += i === 0 || Number.isNaN(v[i - 1]) ? `M${i * w + w / 2} ${py}` : ` L${i * w + w / 2} ${py}`;
    }
    return { d: d || 'M0 0' };
  });
  const dots = values.length <= 10;
  return (
    <View
      style={{ paddingBottom: SPACE.inset }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          paddingBottom: SPACE.part,
        }}
      >
        <Text variant="subheadline" weight={600}>
          {title}
        </Text>
        <Text variant="footnote" tone="secondary" figures>
          {value ?? 'Not logged'}
        </Text>
      </View>
      <View style={{ height: NIGHT_H }}>
        {width > 0 && known.length > 0 && (
          <>
            {/* The chart's top and bottom, on the right: a line needs its scale to mean anything. */}
            <Text
              variant="caption"
              tone="secondary"
              figures
              numberOfLines={1}
              style={{
                position: 'absolute',
                left: width + 6,
                right: 0,
                top: y(hi) - 8,
              }}
            >
              {top}
            </Text>
            <Text
              variant="caption"
              tone="secondary"
              figures
              numberOfLines={1}
              style={{
                position: 'absolute',
                left: width + 6,
                right: 0,
                top: y(lo) - 8,
              }}
            >
              {bottom}
            </Text>
          </>
        )}
        {width > 0 && known.length > 0 && (
          <Svg width={width} height={NIGHT_H} style={{ position: 'absolute' }}>
            <Rect x={0} y={y(hi) - 0.5} width={width} height={1} fill={c.hairline} fillOpacity={0.6} />
            <Rect x={0} y={y(lo) - 0.5} width={width} height={1} fill={c.hairline} />
            <AnimatedPath
              animatedProps={path}
              stroke={c.ink}
              strokeWidth={2}
              fill="none"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {values.map((v, i) =>
              v === null || (!dots && !(values[i - 1] == null && values[i + 1] == null)) ? null : (
                <Dot key={i} line={line} scale={scale} i={i} cx={i * colW + colW / 2} />
              ),
            )}
          </Svg>
        )}
      </View>
    </View>
  );
}

function Label({ title, note }: { title: string; note: string }) {
  return (
    <View style={{ paddingBottom: SPACE.near }}>
      <Text variant="subheadline" weight={600}>
        {title}
      </Text>
      <Text variant="footnote" tone="secondary">
        {note}
      </Text>
    </View>
  );
}

function Key({ color, title, faded }: { color: string; title: string; faded?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
      <View
        style={{
          width: 10,
          height: 10,
          borderRadius: 3,
          backgroundColor: color,
          opacity: faded ? SLEEP_OPACITY : 1,
        }}
      />
      <Text variant="caption" tone="secondary">
        {title}
      </Text>
    </View>
  );
}

/** "7:05p", "12:16a" (or "19:05", "00:16"): a clock time short enough for a chart's scale. */
function shortClock(m: number) {
  const t = Math.round(m) % (24 * 60);
  const h = Math.floor(t / 60);
  if (uses24Hour()) return `${String(h).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  return `${h % 12 || 12}:${String(t % 60).padStart(2, '0')}${h < 12 ? 'a' : 'p'}`;
}

function asleepSummary(bed: number | null, wake: number | null) {
  const parts = [
    bed !== null && `usually to bed around ${clockTime(bed)}`,
    wake !== null && `up around ${clockTime(wake)}`,
  ].filter(Boolean);
  return parts.length ? `How often asleep through the day: ${parts.join(', ')}` : 'How often asleep through the day';
}

function feedSummary(feeds: { left: number; right: number; bottle: number }[]) {
  const totals = feeds.map((f, h) => ({ h, n: f.left + f.right + f.bottle }));
  const top = [...totals]
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
    .filter((t) => t.n > 0)
    .map((t) => shortHour(t.h));
  return top.length ? `Feeds by the hour they start; busiest at ${top.join(', ')}` : 'Feeds by the hour they start';
}
