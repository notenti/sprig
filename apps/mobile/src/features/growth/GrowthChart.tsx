// One measurement over time against the WHO bands.
// Drawn with react-native-gifted-charts' LineChart. It has no time axis and no band between two
// curves, so the dates are sampled on an even grid (each measurement on its nearest step, joined
// by straight lines), and the bands are opaque areas stacked from the top: 97th, 85th, 15th, then
// paper under the 3rd.
// Drag along it to read an earlier measurement: the heading shows the one nearest the finger (only ever a
// measurement, never a value between two) and goes back to the latest when the finger lifts.
import { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { LineChart } from 'react-native-gifted-charts';
import type { BabySex } from '../../data/schema';
import { inches, length, lengthChange, pounds, usesMetric, weight, weightChange } from '../../data/units';
import { Card } from '../insights/charts';
import { haptic } from '../../ui/haptics';
import { Rolling } from '../../ui/rolling';
import { font, SIZES, Text, usePalette, useReduceMotion, SPACE } from '../../ui/theme';
import {
  dateAtMonths,
  describePercentile,
  lms,
  MAX_MONTHS,
  months,
  percentile,
  valueAt,
  Z,
  zScore,
  type GrowthMetric,
} from './standards';

export type Profile = { birth: number; sex: BabySex };
export type Point = { id: string; at: number; value: number };

export const METRICS: { metric: GrowthMetric; title: string }[] = [
  { metric: 'weight', title: 'Weight' },
  { metric: 'length', title: 'Length' },
  { metric: 'head', title: 'Head' },
];

/** kg or lb, cm or in: the chart's y axis is in display units. */
const plotted = (metric: GrowthMetric, v: number) => (usesMetric() ? v : metric === 'weight' ? pounds(v) : inches(v));
const axisUnit = (metric: GrowthMetric) =>
  usesMetric() ? (metric === 'weight' ? 'kg' : 'cm') : metric === 'weight' ? 'lb' : 'in';
export const format = (metric: GrowthMetric, v: number) => (metric === 'weight' ? weight(v) : length(v));
const formatChange = (metric: GrowthMetric, v: number) => (metric === 'weight' ? weightChange(v) : lengthChange(v));
const shortDate = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });

/** Where a measurement falls on the WHO curve, 0–100; null without a profile or past 24 months. */
export function percentileOf(metric: GrowthMetric, profile: Profile | null, p: Point) {
  const row = profile && lms(metric, profile.sex, months(profile.birth, p.at));
  return row ? percentile(zScore(row, p.value)) : null;
}

/** Mixes two #rrggbb colours; `t` of the way from a to b. */
function mix(a: string, b: string, t: number) {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const v = [0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t));
  return `#${v.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

/** A round step giving at most six sections over the range, counted from a round bottom. */
function niceAxis(lo: number, hi: number) {
  const mag = 10 ** Math.floor(Math.log10((hi - lo) / 4));
  for (const k of [1, 2, 2.5, 5, 10, 20]) {
    const step = k * mag;
    const bottom = Math.floor(lo / step) * step;
    const sections = Math.max(1, Math.ceil((hi - bottom) / step - 1e-9));
    if (sections <= 6) return { bottom, step, sections };
  }
  return { bottom: lo, step: (hi - lo) / 4, sections: 4 };
}

const STEPS = 120;
/** The date axis spans at least two weeks, so a first measurement still has distinct labels. */
const MIN_DAYS = 14;
const Y_AXIS = 60;
/** The most the axis labels grow with the phone's text size. */
const AXIS_SCALE = 1.2;

export function GrowthChart({
  metric,
  title,
  points,
  profile,
}: {
  metric: GrowthMetric;
  title: string;
  points: Point[];
  profile: Profile | null;
}) {
  const c = usePalette();
  const reduceMotion = useReduceMotion();
  const [width, setWidth] = useState(0);
  // The measurement being read under the finger; null shows the latest.
  const [read, setRead] = useState<number | null>(null);
  const latest = points[points.length - 1];
  const at = read !== null && read < points.length ? read : points.length - 1;
  const shownPoint = points[at];
  const previous = at > 0 ? points[at - 1] : null;

  // Dates: the measured span with a little room, from birth when the curves give it context.
  const first = Math.min(points[0].at, profile?.birth ?? Infinity);
  const pad = Math.max((latest.at - first) * 0.04, 86_400_000, (MIN_DAYS * 86_400_000 - (latest.at - first)) / 2);
  const start = first - pad;
  const end = latest.at + pad;
  const dateAt = (i: number) => start + ((end - start) * i) / STEPS;
  const indexOf = (t: number) => Math.round(((t - start) / (end - start)) * STEPS);

  // The WHO curves at each step from birth to 24 months, in display units.
  const curve: ({ p3: number; p15: number; p50: number; p85: number; p97: number } | null)[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const row = profile && lms(metric, profile.sex, months(profile.birth, dateAt(i)));
    const v = (z: number) => plotted(metric, valueAt(row!, z));
    curve.push(row ? { p3: v(Z.p3), p15: v(Z.p15), p50: v(0), p85: v(Z.p85), p97: v(Z.p97) } : null);
  }
  const shown = curve.flatMap((x, i) => (x ? [i] : []));
  const [c0, c1] = shown.length ? [shown[0], shown[shown.length - 1]] : [0, 0];

  const values = [...points.map((p) => plotted(metric, p.value)), ...curve.flatMap((x) => (x ? [x.p3, x.p97] : []))];
  // At least a pound or two of height, so one measurement (or a flat run) isn't magnified.
  const least = usesMetric() ? (metric === 'weight' ? 1 : 2) : metric === 'weight' ? 2 : 1;
  const mid = (Math.min(...values) + Math.max(...values)) / 2;
  const lo = Math.min(Math.min(...values), mid - least / 2);
  const hi = Math.max(Math.max(...values), mid + least / 2);
  const span = hi - lo;
  const axis = niceAxis(lo - span * 0.06, hi + span * 0.06);
  const digits = (+axis.step.toFixed(6)).toString().split('.')[1]?.length ?? 0;

  const outer = mix(c.paper, c.ink, 0.08);
  const inner = mix(c.paper, c.ink, 0.18);
  const band = (key: 'p3' | 'p15' | 'p85' | 'p97', fill: string, z: number) => ({
    data: curve.map((x) => ({ value: (x ?? curve[c0])?.[key] ?? axis.bottom })),
    areaChart: true,
    startIndex: c0,
    endIndex: c1,
    color: fill,
    thickness: 0,
    hideDataPoints: true,
    startFillColor: fill,
    endFillColor: fill,
    startOpacity: 1,
    endOpacity: 1,
    zIndex: z,
  });

  // Straight lines between measurements, filled in step by step; only the measured steps get a dot.
  const measured = new Map(points.map((p) => [indexOf(p.at), plotted(metric, p.value)]));
  const iFirst = indexOf(points[0].at);
  const iLast = indexOf(latest.at);
  const known = [...measured.keys()].sort((a, b) => a - b);
  const lineAt = (i: number) => {
    const k = known.findIndex((x) => x >= i);
    if (known[k] === i) return measured.get(i)!;
    const [a, b] = [known[k - 1], known[k]];
    return measured.get(a)! + ((measured.get(b)! - measured.get(a)!) * (i - a)) / (b - a);
  };
  const dataSet = [
    ...(shown.length
      ? [
          band('p97', outer, 1),
          band('p85', inner, 2),
          band('p15', outer, 3),
          band('p3', c.paper, 4),
          {
            data: curve.map((x) => ({ value: (x ?? curve[c0])?.p50 ?? axis.bottom })),
            startIndex: c0,
            endIndex: c1,
            color: c.tertiary,
            thickness: 1,
            strokeDashArray: [3, 3],
            hideDataPoints: true,
            zIndex: 5,
          },
        ]
      : []),
    {
      data: Array.from({ length: STEPS + 1 }, (_, i) =>
        i < iFirst || i > iLast
          ? { value: axis.bottom, hideDataPoint: true }
          : { value: lineAt(i), hideDataPoint: !measured.has(i) },
      ),
      startIndex: iFirst,
      endIndex: iLast,
      curved: false,
      color: c.ink,
      thickness: 2,
      dataPointsColor: c.ink,
      dataPointsRadius: 3.5,
      zIndex: 6,
    },
  ];

  const plot = Math.max(0, width - Y_AXIS - 4);
  const spacing = plot / STEPS;
  const p = percentileOf(metric, profile, shownPoint);
  const subtitle = previous
    ? `${shortDate(shownPoint.at)} · ${formatChange(metric, shownPoint.value - previous.value)} since ${shortDate(previous.at)}`
    : `Measured ${shortDate(shownPoint.at)}`;
  const xOf = (i: number) => Y_AXIS + indexOf(points[i].at) * spacing;
  /** The measurement nearest a finger at x. */
  const nearest = (x: number) => {
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(xOf(i) - x) < Math.abs(xOf(best) - x)) best = i;
    return best;
  };
  const scrub = useScrub(
    points.length > 1,
    (x) => {
      const i = nearest(x);
      setRead((r) => {
        if (r !== i) haptic.select();
        return i;
      });
    },
    () => setRead(null),
  );
  // The chart library's labels can't take a cap, so their size is divided back down: they grow to 1.2× at most,
  // which still fits the axis column.
  const { fontScale } = useWindowDimensions();
  const axisText = {
    ...font((SIZES.caption * Math.min(fontScale, AXIS_SCALE)) / fontScale),
    color: c.secondary,
  };
  const unit = axisUnit(metric);

  return (
    <Card
      nested
      title={title}
      subtitle={subtitle}
      accessory={
        <View style={{ alignItems: 'flex-end', gap: SPACE.part }}>
          {/* A new measurement rolls the figure to its value, up or down, where the parent is already looking. */}
          <Rolling
            value={format(metric, shownPoint.value)}
            n={shownPoint.value}
            variant="title2"
            weight={600}
            figures
          />
          {p !== null && (
            <Text variant="footnote" tone="secondary">
              {describePercentile(p)}
            </Text>
          )}
        </View>
      }
    >
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityLabel={`${title} over time`}
        accessibilityValue={{
          text: points.map((x) => `${format(metric, x.value)} on ${shortDate(x.at)}`).join(', '),
        }}
      >
        {width > 0 && (
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <LineChart
              key={`${width}-${points.length}-${profile?.birth}-${profile?.sex}`}
              dataSet={dataSet}
              width={plot}
              height={170}
              spacing={spacing}
              initialSpacing={0}
              endSpacing={0}
              yAxisOffset={axis.bottom}
              maxValue={axis.step * axis.sections}
              noOfSections={axis.sections}
              yAxisLabelTexts={Array.from(
                { length: axis.sections + 1 },
                (_, k) =>
                  `${(axis.bottom + k * axis.step).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${unit}`,
              )}
              yAxisLabelWidth={Y_AXIS}
              yAxisTextStyle={axisText}
              yAxisThickness={0}
              xAxisThickness={StyleSheet.hairlineWidth}
              xAxisColor={c.hairline}
              rulesColor={c.hairline}
              rulesType="solid"
              rulesThickness={StyleSheet.hairlineWidth}
              xAxisLabelsHeight={0}
              disableScroll
              curved
              isAnimated={!reduceMotion}
              animationDuration={500}
            />
            <View style={{ height: 18, marginLeft: Y_AXIS }}>
              {[0, 1, 2, 3].map((k) => {
                const i = Math.round((STEPS * (k + 0.5)) / 4);
                return (
                  <Text
                    key={k}
                    variant="caption"
                    tone="secondary"
                    maxFontSizeMultiplier={AXIS_SCALE}
                    numberOfLines={1}
                    style={{
                      position: 'absolute',
                      left: i * spacing - 30,
                      width: 60,
                      textAlign: 'center',
                    }}
                  >
                    {shortDate(dateAt(i))}
                  </Text>
                );
              })}
            </View>
            {read !== null && (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 18,
                  left: xOf(at) - 0.75,
                  width: 1.5,
                  backgroundColor: c.secondary,
                }}
              />
            )}
            {/* Empty, so the finger's x is measured from the chart's own left edge. */}
            <View style={StyleSheet.absoluteFill} {...scrub} />
          </View>
        )}
      </View>
      {profile && months(profile.birth, latest.at) > MAX_MONTHS && (
        <Text variant="footnote" tone="secondary">
          The WHO curves end at 24 months ({shortDate(dateAtMonths(profile.birth, MAX_MONTHS))}).
        </Text>
      )}
    </Card>
  );
}

/** How long a finger rests before it reads the chart, so a scroll that starts on it doesn't flash a reading. */
const SETTLE = 120;

/** Responder handlers for reading along a chart: a finger that rests or moves sideways reads it (and keeps it from the
 * scroll view), one that moves up or down first is left to scroll. */
function useScrub(enabled: boolean, onMove: (x: number) => void, onEnd: () => void) {
  const state = useRef<{ on: boolean; timer: ReturnType<typeof setTimeout> | undefined; x: number }>({
    on: false,
    timer: undefined,
    x: 0,
  });
  const end = () => {
    const s = state.current;
    if (s.timer) clearTimeout(s.timer);
    s.timer = undefined;
    if (s.on) onEnd();
    s.on = false;
  };
  if (!enabled) return {};
  return {
    onStartShouldSetResponder: () => true,
    onResponderGrant: (e: { nativeEvent: { locationX: number } }) => {
      const s = state.current;
      s.x = e.nativeEvent.locationX;
      s.timer = setTimeout(() => {
        s.on = true;
        onMove(s.x);
      }, SETTLE);
    },
    onResponderMove: (e: { nativeEvent: { locationX: number } }) => {
      const s = state.current;
      s.x = e.nativeEvent.locationX;
      if (s.on) onMove(s.x);
    },
    onResponderTerminationRequest: () => !state.current.on,
    onResponderRelease: end,
    onResponderTerminate: end,
  };
}
