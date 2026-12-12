// A range's timeline, added up rather than drawn day by day. "A typical day": every day laid over one,
// how often the baby was asleep at each time of day (taller where asleep on more of the days) with the usual
// bedtime and wake-up marked, and when feeds start, a day on average, by side. "The nights": each evening's
// bedtime, longest sleep and feeds, so it shows which way the nights are going; tap a night to open its day.
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { duration } from '../../data/format';
import type { Entry } from '../../data/schema';
import { clockTime } from '../../data/sleep';
import { Hairline, SectionHead } from '../../ui/components';
import { Text, usePalette } from '../../ui/theme';
import { shortHour } from '../insights/charts';
import { type Night, rhythm, SLOTS } from '../insights/rhythm';
import { useTween } from '../../ui/motion';
import * as S from '../insights/stats';
import type { Interval } from '../insights/stats';

/** Sleep is ink, muted, as on the day timeline. */
const SLEEP_OPACITY = 0.3;
const ASLEEP_H = 84;
const FEEDS_H = 56;
const NIGHT_H = 48;
/** Room on the right of the nights' charts for their top and bottom values. */
const SCALE_W = 56;

export function PeriodRhythm({ log, interval, now, openDay }: { log: readonly Entry[]; interval: Interval; now: number; openDay: (day: number) => void }) {
  const c = usePalette();
  const [width, setWidth] = useState(0);
  const r = useMemo(() => rhythm(log, interval, now), [log, interval, now]);
  const span = S.rangeDays(interval);
  const x = (hours: number) => (hours / 24) * width;
  const hasBottles = r.feeds.some((f) => f.bottle > 0);
  // Everything drawn eases from the last range's shape to this one's.
  const asleep = useTween(r.asleep.map((v) => v ?? NaN));
  const flat = useTween(r.feeds.flatMap((f) => [f.left, f.right, f.bottle]), { stride: 3 });
  const feeds = r.feeds.map((_, h) => ({ left: flat[h * 3], right: flat[h * 3 + 1], bottle: flat[h * 3 + 2] }));
  const feedMax = useTween([Math.max(0.0001, ...r.feeds.map((f) => f.left + f.right + f.bottle))])[0];
  const [wakeAt, bedAt] = useTween([r.wakeUp ?? NaN, r.bedtime ?? NaN]);

  if (r.days < 2) {
    return (
      <>
        <SectionHead title="A typical day" />
        <Text variant="footnote" tone="secondary" style={{ paddingBottom: 8 }}>
          Once two days are logged, they’re laid over one here.
        </Text>
      </>
    );
  }

  // The share asleep as a stepped area, one step a quarter hour; a time no day has reached yet stays empty.
  let area = '';
  if (width > 0) {
    let open = false;
    asleep.forEach((n, k) => {
      const v = Number.isNaN(n) ? null : n;
      const x0 = (k / SLOTS) * width;
      const x1 = ((k + 1) / SLOTS) * width;
      if (v === null) {
        if (open) area += ` L${x0} ${ASLEEP_H} Z`;
        open = false;
        return;
      }
      const y = ASLEEP_H - v * (ASLEEP_H - 14);
      area += open ? ` L${x0} ${y} L${x1} ${y}` : `M${x0} ${ASLEEP_H} L${x0} ${y} L${x1} ${y}`;
      open = true;
    });
    if (open) area += ` L${width} ${ASLEEP_H} Z`;
  }
  const marks = [r.wakeUp !== null && { key: 'up', at: wakeAt, label: `Up ${clockTime(wakeAt)}` }, r.bedtime !== null && { key: 'bed', at: bedAt, label: `Bed ${clockTime(bedAt)}` }].filter(
    (m): m is { key: string; at: number; label: string } => !!m,
  );

  return (
    <>
      <SectionHead title="A typical day" sub={r.days === span ? `All ${r.days} days laid over one` : `The ${r.days} days with anything logged, laid over one`} />
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Label title="Asleep, how often" note={`Taller where asleep on more of the ${r.sleepDays} days`} />
        <View style={{ height: ASLEEP_H }} accessible accessibilityLabel={asleepSummary(r.bedtime, r.wakeUp)}>
          {width > 0 && (
            <Svg width={width} height={ASLEEP_H} style={{ position: 'absolute' }}>
              {[6, 12, 18].map((h) => (
                <Rect key={h} x={x(h) - 0.5} y={0} width={1} height={ASLEEP_H} fill={c.hairline} />
              ))}
              <Path d={area} fill={c.ink} fillOpacity={SLEEP_OPACITY} />
              <Rect x={0} y={ASLEEP_H - 1} width={width} height={1} fill={c.hairline} />
              {marks.map((m) => (
                <Rect key={m.key} x={x((m.at / 60) % 24) - 0.75} y={12} width={1.5} height={ASLEEP_H - 12} fill={c.ink} />
              ))}
            </Svg>
          )}
          {width > 0 &&
            marks.map((m) => {
              const at = x((m.at / 60) % 24);
              const right = at > width * 0.6;
              return (
                <Text
                  key={m.key}
                  variant="caption"
                  weight={600}
                  figures
                  numberOfLines={1}
                  style={{ position: 'absolute', top: -2, ...(right ? { right: width - at + 4 } : { left: at + 4 }) }}
                >
                  {m.label}
                </Text>
              );
            })}
        </View>

        <View style={{ height: 16 }} />
        <Label title="Feeds, by the hour they start" note="A day on average" />
        <View style={{ height: FEEDS_H }} accessible accessibilityLabel={feedSummary(r.feeds)}>
          {width > 0 && (
            <Svg width={width} height={FEEDS_H}>
              {feeds.map((f, h) => {
                const bw = width / 24 - 2;
                let top = FEEDS_H - 1;
                return [
                  { v: f.left, color: c.pine },
                  { v: f.right, color: c.amber },
                  { v: f.bottle, color: c.heather },
                ].map((s, j) => {
                  if (s.v <= 0) return null;
                  const hh = (s.v / feedMax) * (FEEDS_H - 4);
                  top -= hh;
                  return <Rect key={`${h}-${j}`} x={x(h) + 1} y={top} width={bw} height={Math.max(hh - 0.5, 0.5)} rx={1} fill={s.color} />;
                });
              })}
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
                style={{ position: 'absolute', top: 2, width: 32, left: Math.min(Math.max(x(h) - 16, 0), width - 32), textAlign: h === 0 ? 'left' : h === 24 ? 'right' : 'center' }}
              >
                {shortHour(h)}
              </Text>
            ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingTop: 6 }}>
          <Key color={c.ink} faded title="Asleep" />
          <Key color={c.pine} title="Left" />
          <Key color={c.amber} title="Right" />
          {hasBottles && <Key color={c.heather} title="Bottle" />}
        </View>
      </View>

      <View style={{ height: 20 }} />
      <Hairline />
      <View style={{ height: 18 }} />
      <Nights nights={r.nights} bed={r.bedtime} now={now} openDay={openDay} />
    </>
  );
}

/** The nights one by one: three small line charts sharing one row of days, each night a button opening its day. */
function Nights({ nights, bed, now, openDay }: { nights: Night[]; bed: number | null; now: number; openDay: (day: number) => void }) {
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

  return (
    <>
      <SectionHead title="The nights" sub="Each evening, 7 pm to 6 am" />
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Line title="Bedtime" value={bed === null ? null : `Around ${clockTime(bed)}`} values={nights.map((n) => n.bedtime)} width={plotW} fmt={shortClock} later />
        <Line title="Longest sleep" value={longest === null ? null : `${duration(longest)} on average`} values={nights.map((n) => n.longestSec)} width={plotW} fmt={duration} />
        <Line title="Night feeds" value={feeds === null ? null : `${Math.round(feeds * 10) / 10} a night on average`} values={nights.map((n) => n.feeds)} width={plotW} fmt={(n) => String(Math.round(n))} zero />

        <View style={{ height: 20 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {width > 0 &&
            nights.map((n, i) => {
              const date = new Date(n.day);
              if (!week && i % every !== 0) return null;
              const w = Math.max(colW, week ? 32 : 52);
              return (
                <Text
                  key={n.day}
                  variant="caption"
                  weight={n.day === today ? 700 : 500}
                  figures
                  color={n.day === today ? c.ink : c.secondary}
                  style={{ position: 'absolute', top: 2, left: Math.min(Math.max(i * colW + colW / 2 - w / 2, 0), plotW - w), width: w, textAlign: 'center' }}
                >
                  {week ? date.toLocaleDateString([], { weekday: 'narrow' }) : date.toLocaleDateString([], { month: 'short', day: 'numeric' })}
                </Text>
              );
            })}
        </View>

        {/* Each night is a button opening its day; nights still to come aren't. */}
        <View style={{ position: 'absolute', left: 0, right: SCALE_W, top: 0, bottom: 0, flexDirection: 'row' }}>
          {nights.map((n) => {
            const title = new Date(n.day).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
            const parts = [
              n.bedtime !== null && `bedtime ${clockTime(n.bedtime)}`,
              n.longestSec !== null && `longest sleep ${duration(n.longestSec)}`,
              n.feeds !== null && `${n.feeds} night ${n.feeds === 1 ? 'feed' : 'feeds'}`,
            ].filter(Boolean);
            return (
              <Pressable
                key={n.day}
                disabled={n.day > now}
                onPress={() => openDay(n.day)}
                accessibilityRole="button"
                accessibilityLabel={[`${title} evening`, ...parts].join(', ')}
                accessibilityHint="Opens the day"
                style={({ pressed }) => ({ flex: 1, borderRadius: 6, backgroundColor: pressed ? c.hairline : 'transparent', opacity: pressed ? 0.5 : 1 })}
              />
            );
          })}
        </View>
      </View>
    </>
  );
}

/** One measure across the nights: a line through the nights that have it, broken where a night has none. */
function Line({ title, value, values, width, fmt, later, zero }: { title: string; value: string | null; values: (number | null)[]; width: number; fmt: (v: number) => string; later?: boolean; zero?: boolean }) {
  const c = usePalette();
  const known = values.filter((v): v is number => v !== null);
  const colW = width / Math.max(1, values.length);
  // The line bends to its new shape (the old one stretched over the new number of nights first), and its scale eases.
  const eased = useTween(values.map((v) => v ?? NaN));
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
  [lo, hi] = useTween([lo, hi]);
  const y = (v: number) => 6 + (1 - (v - lo) / (hi - lo)) * (NIGHT_H - 12);
  let d = '';
  eased.forEach((n, i) => {
    const v = values[i] === null ? null : n;
    if (v === null) return;
    const px = i * colW + colW / 2;
    d += values[i - 1] == null || i === 0 ? `M${px} ${y(v)}` : ` L${px} ${y(v)}`;
  });
  const dots = values.length <= 10;
  return (
    <View style={{ paddingBottom: 12 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: 4 }}>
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
            <Text variant="caption" tone="secondary" figures numberOfLines={1} style={{ position: 'absolute', left: width + 6, right: 0, top: y(hi) - 8 }}>
              {fmt(hi)}
            </Text>
            <Text variant="caption" tone="secondary" figures numberOfLines={1} style={{ position: 'absolute', left: width + 6, right: 0, top: y(lo) - 8 }}>
              {fmt(lo)}
            </Text>
          </>
        )}
        {width > 0 && known.length > 0 && (
          <Svg width={width} height={NIGHT_H} style={{ position: 'absolute' }}>
            <Rect x={0} y={y(hi) - 0.5} width={width} height={1} fill={c.hairline} fillOpacity={0.6} />
            <Rect x={0} y={y(lo) - 0.5} width={width} height={1} fill={c.hairline} />
            <Path d={d} stroke={c.ink} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            {values.map((v, i) =>
              v === null || (!dots && !(values[i - 1] == null && values[i + 1] == null)) ? null : (
                <Circle key={i} cx={i * colW + colW / 2} cy={y(eased[i])} r={3} fill={c.ink} stroke={c.paper} strokeWidth={1.5} />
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
    <View style={{ paddingBottom: 6 }}>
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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color, opacity: faded ? SLEEP_OPACITY : 1 }} />
      <Text variant="caption" tone="secondary">
        {title}
      </Text>
    </View>
  );
}

/** "7:05p", "12:16a": a clock time short enough for a chart's scale. */
function shortClock(m: number) {
  const t = Math.round(m) % (24 * 60);
  const h = Math.floor(t / 60);
  return `${h % 12 || 12}:${String(t % 60).padStart(2, '0')}${h < 12 ? 'a' : 'p'}`;
}

function asleepSummary(bed: number | null, wake: number | null) {
  const parts = [bed !== null && `usually to bed around ${clockTime(bed)}`, wake !== null && `up around ${clockTime(wake)}`].filter(Boolean);
  return parts.length ? `How often asleep through the day: ${parts.join(', ')}` : 'How often asleep through the day';
}

function feedSummary(feeds: { left: number; right: number; bottle: number }[]) {
  const totals = feeds.map((f, h) => ({ h, n: f.left + f.right + f.bottle }));
  const top = [...totals].sort((a, b) => b.n - a.n).slice(0, 3).filter((t) => t.n > 0).map((t) => shortHour(t.h));
  return top.length ? `Feeds by the hour they start; busiest at ${top.join(', ')}` : 'Feeds by the hour they start';
}

