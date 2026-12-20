// The range's charts that show spread and shape rather than an average: histograms of the gaps between feeds and of
// each sleep's length, "within" and "at least" curves (a CDF, and one turned the friendly way round) beside the range
// before, week by week spreads (a ribbon, box plots), each day hour by hour, and a heatmap of how often asleep at each
// hour, week by week. The numbers come from `spread.ts`; every chart says what it counts and how many.
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { duration } from '../../data/format';
import { nightText } from '../../data/night';
import { Press } from '../../ui/press';
import { Text, usePalette, SPACE } from '../../ui/theme';
import { lighter, shortHour } from './charts';
import { ROW_FROM_HOUR, quantile, shareAtMost, sortedUp, type DayRow, type Spread } from './spread';

const HIST_H = 48;
const CURVE_H = 112;
const WEEKS_H = 104;
const ROW_H = 12;
/** Room on the left of a chart for its scale ("6h", "100%"). */
const SCALE_W = 36;
/** Room on the left of a day by day row or a heatmap row for its date. */
const DATE_W = 52;
/** A heatmap's color for a share asleep: wash at none, dusk at every day. Lifted a little so a half reads as half. */
const HEAT_POWER = 1.2;
/** Fewer than this and a spread says more about chance than about the baby. */
export const MIN_VALUES = 8;

/** Hours as "2h 15m" (or "45m"). */
const hrs = (h: number) => duration(Math.round(h * 60) * 60);
const shortDate = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });

function useWidth() {
  const [width, setWidth] = useState(0);
  return [width, (e: { nativeEvent: { layout: { width: number } } }) => setWidth(e.nativeEvent.layout.width)] as const;
}

/** A chart's own line: what it is on the left, its figure on the right (as the small bar charts above). */
export function ChartTitle({ title, right }: { title: string; right?: string }) {
  return (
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
      {right ? (
        <Text variant="footnote" tone="secondary" figures>
          {right}
        </Text>
      ) : null}
    </View>
  );
}

/** Labels under a chart, each centered on its x (the ends kept inside). */
function Axis({ width, left = 0, ticks }: { width: number; left?: number; ticks: { x: number; label: string }[] }) {
  const w = 48;
  return (
    <View
      style={{ height: 18, marginLeft: left }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {width > 0 &&
        ticks.map((t, k) => (
          <Text
            key={k}
            variant="caption"
            tone="secondary"
            figures
            style={{
              position: 'absolute',
              top: 2,
              width: w,
              left: Math.min(Math.max(t.x - w / 2, 0), width - left - w),
              textAlign: t.x - w / 2 < 0 ? 'left' : t.x + w / 2 > width - left ? 'right' : 'center',
            }}
          >
            {t.label}
          </Text>
        ))}
    </View>
  );
}

/** Scale labels on a chart's left, at their heights. */
function Scale({ marks, height }: { marks: { y: number; label: string }[]; height: number }) {
  return (
    <View
      style={{ position: 'absolute', left: 0, top: 0, width: SCALE_W, height }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {marks.map((m) => (
        <Text
          key={m.label}
          variant="caption"
          tone="secondary"
          figures
          style={{ position: 'absolute', left: 0, top: Math.min(height - 16, m.y - 8) }}
        >
          {m.label}
        </Text>
      ))}
    </View>
  );
}

export function Key({
  color,
  title,
  line,
  dashed,
}: {
  color: string;
  title: string;
  line?: boolean;
  dashed?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
      {line ? (
        <Svg width={14} height={10}>
          <Line
            x1={0}
            x2={14}
            y1={5}
            y2={5}
            stroke={color}
            strokeWidth={2}
            strokeDasharray={dashed ? '3 3' : undefined}
          />
        </Svg>
      ) : (
        <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      )}
      <Text variant="caption" tone="secondary">
        {title}
      </Text>
    </View>
  );
}

export function Keys({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.inset, paddingTop: SPACE.near }}>{children}</View>
  );
}

/** Where a histogram's hours end: past nearly all the values, a whole hour, within reason. */
function histMax(hours: number[], least: number) {
  const s = sortedUp(hours);
  return Math.min(12, Math.max(least, Math.ceil(quantile(s, 0.95))));
}
const binOf = (max: number) => (max <= 6 ? 0.25 : 0.5);
const hourTicks = (max: number, x: (h: number) => number, over: boolean) => {
  const step = max <= 8 ? 1 : 2;
  const out: { x: number; label: string }[] = [];
  for (let h = 0; h <= max; h += step) out.push({ x: x(h), label: h === max && over ? `${h}h+` : `${h}h` });
  return out;
};
function counts(hours: number[], max: number, bin: number) {
  const n = Math.round(max / bin);
  const a = Array.from({ length: n }, () => 0);
  for (const h of hours) a[Math.min(n - 1, Math.max(0, Math.floor(h / bin)))]++;
  return a;
}

// MARK: Time between feeds

/** Histograms of the gaps between feeds, day and night apart on one scale, each with its usual gap and middle half. */
export function GapHistograms({ day, night }: { day: number[]; night: number[] }) {
  const c = usePalette();
  const [width, onLayout] = useWidth();
  const rows = [
    { title: 'Between feeds, by day', hours: day },
    { title: `Between feeds, ${nightText()}`, hours: night },
  ].filter((r) => r.hours.length >= MIN_VALUES);
  if (rows.length === 0) return null;
  const all = rows.flatMap((r) => r.hours);
  const max = histMax(all, 4);
  const bin = binOf(max);
  const over = all.some((h) => h >= max);
  const x = (h: number) => (Math.min(h, max) / max) * width;
  const bars = lighter(c.ink, 0.25, c.paper);
  return (
    <View style={{ paddingBottom: SPACE.inset }} onLayout={onLayout}>
      {rows.map((r) => {
        const s = sortedUp(r.hours);
        const q1 = quantile(s, 0.25);
        const md = quantile(s, 0.5);
        const q3 = quantile(s, 0.75);
        const n = counts(r.hours, max, bin);
        const top = Math.max(...n);
        const bw = width / n.length;
        return (
          <View key={r.title} style={{ paddingBottom: SPACE.near }}>
            <ChartTitle title={r.title} right={`Usually ${hrs(q1)} to ${hrs(q3)}`} />
            <View
              style={{ height: HIST_H }}
              accessible
              accessibilityLabel={`${r.title}: ${r.hours.length} gaps, half under ${hrs(md)}, the middle half ${hrs(q1)} to ${hrs(q3)}`}
            >
              {width > 0 && (
                <Svg width={width} height={HIST_H}>
                  <Rect x={x(q1)} y={0} width={Math.max(1, x(q3) - x(q1))} height={HIST_H} fill={c.wash} />
                  {n.map((v, k) =>
                    v > 0 ? (
                      <Rect
                        key={k}
                        x={k * bw + 0.5}
                        y={HIST_H - (v / top) * HIST_H}
                        width={Math.max(1, bw - 1)}
                        height={(v / top) * HIST_H}
                        fill={bars}
                      />
                    ) : null,
                  )}
                  <Line x1={x(md)} x2={x(md)} y1={0} y2={HIST_H} stroke={c.paper} strokeWidth={3} />
                  <Line
                    x1={x(md)}
                    x2={x(md)}
                    y1={0}
                    y2={HIST_H}
                    stroke={c.ink}
                    strokeWidth={1.25}
                    strokeDasharray="3 3"
                  />
                  <Rect x={0} y={HIST_H - 1} width={width} height={1} fill={c.hairline} />
                </Svg>
              )}
            </View>
          </View>
        );
      })}
      <Axis width={width} ticks={hourTicks(max, x, over)} />
      <Keys>
        <Key color={c.ink} title="The usual gap" line dashed />
        <Key color={c.wash} title="The middle half of the gaps" />
      </Keys>
    </View>
  );
}

// MARK: Each sleep

/** Every finished sleep by how long it lasted, night sleep under naps. */
export function SleepHistogram({ sleeps }: { sleeps: { sec: number; night: boolean }[] }) {
  const c = usePalette();
  const [width, onLayout] = useWidth();
  if (sleeps.length < MIN_VALUES) return null;
  const hours = sleeps.map((s) => s.sec / 3600);
  const max = histMax(hours, 4);
  const bin = binOf(max);
  const over = hours.some((h) => h >= max);
  const night = counts(
    sleeps.filter((s) => s.night).map((s) => s.sec / 3600),
    max,
    bin,
  );
  const nap = counts(
    sleeps.filter((s) => !s.night).map((s) => s.sec / 3600),
    max,
    bin,
  );
  const top = Math.max(...night.map((v, k) => v + nap[k]));
  const bw = width / night.length;
  const x = (h: number) => (Math.min(h, max) / max) * width;
  const napColor = lighter(c.dusk, 0.55, c.paper);
  const y = (v: number) => (v / top) * HIST_H * 1.5;
  const H = HIST_H * 1.5;
  const md = quantile(sortedUp(hours), 0.5);
  return (
    <View style={{ paddingBottom: SPACE.inset }} onLayout={onLayout}>
      <ChartTitle title="Each sleep, how long it lasted" right={`${sleeps.length} sleeps`} />
      <View
        style={{ height: H }}
        accessible
        accessibilityLabel={`Each sleep, how long it lasted: ${sleeps.length} sleeps, half under ${hrs(md)}`}
      >
        {width > 0 && (
          <Svg width={width} height={H}>
            {night.map((v, k) => (
              <Rect
                key={`n${k}`}
                x={k * bw + 0.5}
                y={H - y(v)}
                width={Math.max(1, bw - 1)}
                height={y(v)}
                fill={c.dusk}
              />
            ))}
            {nap.map((v, k) => (
              <Rect
                key={`d${k}`}
                x={k * bw + 0.5}
                y={H - y(v + night[k])}
                width={Math.max(1, bw - 1)}
                height={y(v)}
                fill={napColor}
              />
            ))}
            <Rect x={0} y={H - 1} width={width} height={1} fill={c.hairline} />
          </Svg>
        )}
      </View>
      <Axis width={width} ticks={hourTicks(max, x, over)} />
      <Keys>
        <Key color={c.dusk} title="Night" />
        <Key color={napColor} title="Nap" />
      </Keys>
    </View>
  );
}

// MARK: Within and at least

export type CurveLine = { hours: number[]; color: string; title: string; dashed?: boolean };

/**
 * The share of values within each length (a CDF: "9 in 10 feeds came within …"), or at least each length (the same
 * turned round: "half the nights went past …"). The first line is this range, a second the range before.
 */
export function ShareCurve({
  title,
  right,
  lines,
  atLeast,
  mark,
  label,
  least = MIN_VALUES,
}: {
  /** Fewest values to draw a line for (each value is its own step, so a few can still be read honestly). */
  least?: number;
  title: string;
  right?: string;
  lines: CurveLine[];
  atLeast?: boolean;
  /** A share to mark on each line (0.5 for half, 0.9 for nine in ten). */
  mark: number;
  label: string;
}) {
  const c = usePalette();
  const [width, onLayout] = useWidth();
  const shown = lines.filter((l) => l.hours.length >= least);
  if (shown.length === 0 || shown[0] !== lines[0]) return null;
  const sorted = shown.map((l) => sortedUp(l.hours));
  const max = Math.min(12, Math.max(4, Math.ceil(Math.max(...sorted.map((s) => s[s.length - 1])))));
  const w = width - SCALE_W;
  const x = (h: number) => SCALE_W + (h / max) * w;
  const y = (share: number) => CURVE_H - share * CURVE_H;
  const at = (s: number[], h: number) => (atLeast ? 1 - shareAtMost(s, h - 1e-9) : shareAtMost(s, h));
  const path = (s: number[]) => {
    // A step at each value: the share changes only where a value is.
    let d = `M${x(0)} ${y(at(s, 0))}`;
    for (const v of s) {
      if (v > max) break;
      d += ` H${x(v)} V${y(at(s, v + 1e-9))}`;
    }
    return `${d} H${x(max)}`;
  };
  return (
    <View style={{ paddingBottom: SPACE.inset }} onLayout={onLayout}>
      <ChartTitle title={title} right={right} />
      <View style={{ height: CURVE_H, marginTop: SPACE.near }} accessible accessibilityLabel={`${title}: ${label}`}>
        {width > 0 && (
          <Svg width={width} height={CURVE_H} style={{ overflow: 'visible' }}>
            {[0, 0.5, 1].map((v) => (
              <Rect key={v} x={SCALE_W} y={Math.min(CURVE_H - 1, y(v))} width={w} height={1} fill={c.hairline} />
            ))}
            {[...shown].reverse().map((l, k) => {
              const s = sorted[shown.length - 1 - k];
              return (
                <Path
                  key={l.title}
                  d={path(s)}
                  fill="none"
                  stroke={l.color}
                  strokeWidth={l.dashed ? 1.5 : 2.25}
                  strokeDasharray={l.dashed ? '4 4' : undefined}
                  strokeLinejoin="round"
                />
              );
            })}
            {shown.map((l, k) => {
              const v = quantile(sorted[k], atLeast ? 1 - mark : mark);
              return v <= max ? (
                <Circle key={l.title} cx={x(v)} cy={y(mark)} r={4} fill={l.color} stroke={c.paper} strokeWidth={2} />
              ) : null;
            })}
          </Svg>
        )}
        <Scale
          height={CURVE_H}
          marks={[
            { y: y(1), label: '100%' },
            { y: y(0.5), label: '50%' },
            { y: y(0), label: '0%' },
          ]}
        />
      </View>
      <Axis width={width} left={SCALE_W} ticks={hourTicks(max, (h) => (h / max) * w, false)} />
      {shown.length > 1 && (
        <Keys>
          {shown.map((l) => (
            <Key key={l.title} color={l.color} title={l.title} line dashed={l.dashed} />
          ))}
        </Keys>
      )}
    </View>
  );
}

/** "9 in 10" for 0.9, "Half" for 0.5. */
export const shareWords = (q: number) => (q === 0.5 ? 'Half' : `${Math.round(q * 10)} in 10`);
export const at = (hours: number[], q: number) => hrs(quantile(sortedUp(hours), q));

// MARK: Week by week

export type WeekSpread = { start: number; spread: Spread | null };

/** Week by week: the usual value as a line, the middle half as a band around it. */
export function Ribbon({ title, weeks, color }: { title: string; weeks: WeekSpread[]; color: string }) {
  const c = usePalette();
  const [width, onLayout] = useWidth();
  const has = weeks.filter((w): w is { start: number; spread: Spread } => w.spread !== null && w.spread.n >= 4);
  if (has.length < 3) return null;
  const max = Math.max(4, Math.ceil(Math.max(...has.map((w) => w.spread.q3))));
  const w = width - SCALE_W;
  const x = (k: number) => SCALE_W + ((k + 0.5) / weeks.length) * w;
  const y = (h: number) => WEEKS_H - (h / max) * WEEKS_H;
  const idx = (s: WeekSpread) => weeks.indexOf(s);
  const band =
    `M${has.map((s) => `${x(idx(s))} ${y(s.spread.q3)}`).join(' L')} ` +
    `L${[...has]
      .reverse()
      .map((s) => `${x(idx(s))} ${y(s.spread.q1)}`)
      .join(' L')} Z`;
  const line = `M${has.map((s) => `${x(idx(s))} ${y(s.spread.median)}`).join(' L')}`;
  const first = has[0].spread.median;
  const last = has[has.length - 1].spread.median;
  return (
    <View style={{ paddingBottom: SPACE.inset }} onLayout={onLayout}>
      <ChartTitle title={title} right={`${hrs(first)} then, ${hrs(last)} now`} />
      <View
        style={{ height: WEEKS_H, marginTop: SPACE.near }}
        accessible
        accessibilityLabel={`${title}: usually ${hrs(first)} in the first week, ${hrs(last)} in the last`}
      >
        {width > 0 && (
          <Svg width={width} height={WEEKS_H}>
            {scaleHours(max).map((h) => (
              <Rect key={h} x={SCALE_W} y={Math.min(WEEKS_H - 1, y(h))} width={w} height={1} fill={c.hairline} />
            ))}
            <Path d={band} fill={lighter(color, 0.82, c.paper)} />
            <Path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
            {has.map((s) => (
              <Circle key={s.start} cx={x(idx(s))} cy={y(s.spread.median)} r={3} fill={color} />
            ))}
          </Svg>
        )}
        <Scale
          height={WEEKS_H}
          marks={scaleHours(max)
            .filter((h) => h > 0)
            .map((h) => ({ y: y(h), label: `${h}h` }))}
        />
      </View>
      <Axis width={width} left={SCALE_W} ticks={weekTicks(weeks, (k) => x(k) - SCALE_W)} />
      <Keys>
        <Key color={color} title="Usual" line />
        <Key color={lighter(color, 0.82, c.paper)} title="Middle half" />
      </Keys>
    </View>
  );
}

/** Week by week as box plots: shortest to longest (the whisker), the middle half (the box) and the usual (its bar). */
export function Boxes({ title, weeks, color }: { title: string; weeks: WeekSpread[]; color: string }) {
  const c = usePalette();
  const [width, onLayout] = useWidth();
  const has = weeks.filter((w) => w.spread !== null && w.spread.n >= 3);
  if (has.length < 3) return null;
  const max = Math.max(4, Math.ceil(Math.max(...has.map((w) => (w.spread as Spread).max))));
  const w = width - SCALE_W;
  const slot = w / weeks.length;
  const x = (k: number) => SCALE_W + (k + 0.5) * slot;
  const y = (h: number) => WEEKS_H - (h / max) * WEEKS_H;
  const bw = Math.min(24, slot * 0.6);
  return (
    <View style={{ paddingBottom: SPACE.inset }} onLayout={onLayout}>
      <ChartTitle title={title} right={`${has.length} weeks`} />
      <View
        style={{ height: WEEKS_H, marginTop: SPACE.near }}
        accessible
        accessibilityLabel={`${title}: ${has
          .map((s) => `week from ${shortDate(s.start)}, usually ${hrs((s.spread as Spread).median)}`)
          .join('; ')}`}
      >
        {width > 0 && (
          <Svg width={width} height={WEEKS_H}>
            {scaleHours(max).map((h) => (
              <Rect key={h} x={SCALE_W} y={Math.min(WEEKS_H - 1, y(h))} width={w} height={1} fill={c.hairline} />
            ))}
            {weeks.map((wk, k) => {
              const s = wk.spread;
              if (!s || s.n < 3) return null;
              return (
                <G key={wk.start}>
                  <Line x1={x(k)} x2={x(k)} y1={y(s.min)} y2={y(s.max)} stroke={color} strokeWidth={1.5} />
                  <Rect
                    x={x(k) - bw / 2}
                    y={y(s.q3)}
                    width={bw}
                    height={Math.max(2, y(s.q1) - y(s.q3))}
                    rx={3}
                    fill={lighter(color, 0.6, c.paper)}
                  />
                  <Rect x={x(k) - bw / 2} y={y(s.median) - 1.25} width={bw} height={2.5} fill={color} />
                </G>
              );
            })}
          </Svg>
        )}
        <Scale
          height={WEEKS_H}
          marks={scaleHours(max)
            .filter((h) => h > 0)
            .map((h) => ({ y: y(h), label: `${h}h` }))}
        />
      </View>
      <Axis width={width} left={SCALE_W} ticks={weekTicks(weeks, (k) => x(k) - SCALE_W)} />
    </View>
  );
}

const scaleHours = (max: number) => {
  const step = max <= 5 ? 1 : max <= 10 ? 2 : 4;
  const out: number[] = [];
  for (let h = 0; h <= max; h += step) out.push(h);
  return out;
};
/** About four dates under the weeks. */
function weekTicks(weeks: { start: number }[], x: (k: number) => number) {
  const every = Math.max(1, Math.ceil(weeks.length / 4));
  return weeks.flatMap((w, k) => (k % every === 0 ? [{ x: x(k), label: shortDate(w.start) }] : []));
}

// MARK: Day by day

/** Each day as a row from noon to noon: asleep in dusk, feeds as ticks by the side they began on. Tap a row to open its day. */
export function DayByDay({ rows, openDay }: { rows: DayRow[]; openDay: (day: number) => void }) {
  const c = usePalette();
  const [width, onLayout] = useWidth();
  const w = width - DATE_W;
  const x = (h: number) => DATE_W + (h / 24) * w;
  const color = { left: c.pine, right: c.amber, bottle: c.heather };
  const bottles = rows.some((r) => r.feeds.some((f) => f.kind === 'bottle'));
  return (
    <View style={{ paddingBottom: SPACE.inset }} onLayout={onLayout}>
      <View style={{ gap: SPACE.part }}>
        {rows.map((r) => {
          const date = new Date(r.day);
          const label = date.toLocaleDateString([], { weekday: 'short', day: 'numeric' });
          const slept = r.sleeps.reduce((t, [a, b]) => t + b - a, 0);
          return (
            <Press
              key={r.day}
              give="fade"
              onPress={() => openDay(r.day)}
              accessibilityRole="button"
              accessibilityLabel={`${date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}, noon to noon: asleep ${hrs(slept)}, ${r.feeds.length} feeds`}
              accessibilityHint="Opens that day"
              style={{ height: ROW_H, flexDirection: 'row', alignItems: 'center' }}
            >
              <Text variant="caption" tone="secondary" figures style={{ width: DATE_W }} numberOfLines={1}>
                {label}
              </Text>
              {width > 0 && (
                <Svg width={width} height={ROW_H} style={{ position: 'absolute', left: 0 }}>
                  <Rect
                    x={x(r.shownFrom)}
                    y={0}
                    width={x(r.shownTo) - x(r.shownFrom)}
                    height={ROW_H}
                    rx={2}
                    fill={c.wash}
                  />
                  {r.sleeps.map(([a, b], k) => (
                    <Rect key={k} x={x(a)} y={0} width={Math.max(1, x(b) - x(a))} height={ROW_H} rx={2} fill={c.dusk} />
                  ))}
                  {r.feeds.map((f, k) => (
                    <Rect
                      key={`f${k}`}
                      x={x(f.h) - 1.5}
                      y={-1}
                      width={3}
                      height={ROW_H + 2}
                      rx={1}
                      fill={color[f.kind]}
                    />
                  ))}
                </Svg>
              )}
            </Press>
          );
        })}
      </View>
      <Axis width={width} left={DATE_W} ticks={noonTicks((h) => (h / 24) * w)} />
      <Keys>
        <Key color={c.dusk} title="Asleep" />
        <Key color={c.pine} title="Started left" />
        <Key color={c.amber} title="Started right" />
        {bottles && <Key color={c.heather} title="Bottle" />}
      </Keys>
    </View>
  );
}

const noonTicks = (x: (h: number) => number) =>
  [0, 6, 12, 18, 24].map((h) => ({ x: x(h), label: shortHour(ROW_FROM_HOUR + h) }));

// MARK: Heatmap

/** How often asleep at each hour, a week to a row, noon to noon: the deeper the blue, the more of the days. */
export function AsleepHeat({ weeks }: { weeks: { start: number; hours: (number | null)[] }[] }) {
  const c = usePalette();
  const [width, onLayout] = useWidth();
  const w = width - DATE_W;
  const cell = w / 24;
  const shade = (share: number) => lighter(c.dusk, 1 - Math.pow(share, HEAT_POWER), c.wash);
  return (
    <View style={{ paddingBottom: SPACE.inset }} onLayout={onLayout}>
      <View style={{ gap: SPACE.part }}>
        {weeks.map((wk) => (
          <View
            key={wk.start}
            style={{ height: ROW_H + SPACE.part, flexDirection: 'row', alignItems: 'center' }}
            accessible
            accessibilityLabel={`Week from ${shortDate(wk.start)}: ${heatSummary(wk.hours)}`}
          >
            <Text variant="caption" tone="secondary" figures style={{ width: DATE_W }} numberOfLines={1}>
              {shortDate(wk.start)}
            </Text>
            {width > 0 && (
              <Svg width={w} height={ROW_H + SPACE.part}>
                {wk.hours.map((v, k) =>
                  v === null ? null : (
                    <Rect
                      key={k}
                      x={k * cell + 0.5}
                      y={0}
                      width={cell - 1}
                      height={ROW_H + SPACE.part}
                      rx={2}
                      fill={shade(v)}
                    />
                  ),
                )}
              </Svg>
            )}
          </View>
        ))}
      </View>
      <Axis width={width} left={DATE_W} ticks={noonTicks((h) => (h / 24) * w)} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part, paddingTop: SPACE.near }}>
        <Text variant="caption" tone="secondary">
          Awake
        </Text>
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <View key={v} style={{ width: 20, height: 10, borderRadius: 2, backgroundColor: shade(v) }} />
        ))}
        <Text variant="caption" tone="secondary">
          Asleep every day
        </Text>
      </View>
    </View>
  );
}

function heatSummary(hours: (number | null)[]) {
  const asleep = hours
    .map((v, k) => ({ v, h: (ROW_FROM_HOUR + k) % 24 }))
    .filter((x) => x.v !== null && x.v >= 0.5)
    .map((x) => shortHour(x.h));
  return asleep.length ? `asleep on most days at ${asleep.join(', ')}` : 'not asleep at any hour on most days';
}
