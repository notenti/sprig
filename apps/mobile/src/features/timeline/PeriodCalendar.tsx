// A week or month as a calendar: one soft rounded track a day, midnight at the top and midnight at
// the bottom. Sleep is a narrow ink lane down the left of the track, as long as it lasted, so the
// day's rhythm reads without filling the column; a feed is a pill across the track, split by side in each side's color (never thinner than a few points, so a short
// feed still reads); a bottle a heather pill. Diapers stay off it: they're instants, and the figures
// above count them. Tap a day to open it.
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Rect } from 'react-native-svg';
import { duration } from '../../data/format';
import { eventIsRunning, isEvent, isFeed } from '../../data/model';
import { addDays } from '../../data/queries';
import type { Entry } from '../../data/schema';
import { sleepDays } from '../../data/sleep';
import { sideColor, Text, usePalette } from '../../ui/theme';
import { shortHour } from '../insights/charts';
import type { Interval } from '../insights/stats';

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const HEIGHT = 384;
const GUTTER = 30;
/** A bottle has no length worth drawing: a short mark. */
const MARK = 7;
/** Sleep is ink, muted, as on the day timeline: feeds during it still read on top. */
const SLEEP_OPACITY = 0.3;

type Block = { day: number; from: number; to: number; color: string; kind: 'sleep' | 'feed' | 'bottle'; parts?: { color: string; ms: number }[] };

/** Every block in the interval, split at midnight so each lands in its own day's column. */
function blocks(log: readonly Entry[], i: Interval, now: number, colors: { sleep: string; heather: string; side: (s: 'left' | 'right') => string }): Block[] {
  const out: Block[] = [];
  const add = (from: number, to: number, color: string, kind: Block['kind'], parts?: Block['parts']) => {
    for (let t = Math.max(from, i.start); t < Math.min(to, i.end); ) {
      const day = new Date(t).setHours(0, 0, 0, 0);
      const next = Math.min(addDays(day, 1), to, i.end);
      out.push({ day, from: t - day, to: next - day, color, kind, parts });
      t = next;
    }
  };
  for (const e of log) {
    if (e.at >= i.end) continue;
    // Newest first: nothing that started more than a day before the interval reaches into it.
    if (e.at < i.start - DAY) break;
    if (isFeed(e)) {
      // One pill a feed, split by side turn: drawn bigger than life when short, the split stays true.
      const turns = e.segments.map((s) => ({ color: colors.side(s.side), ms: Math.max(0, (s.end ?? now) - s.start) }));
      const first = e.segments[0];
      if (first) add(first.start, e.endAt ?? now, turns[0].color, 'feed', turns);
    } else if (isEvent(e) && e.kind === 'sleep') {
      add(e.at, eventIsRunning(e) ? now : e.at + (e.durationSeconds ?? 0) * 1000, colors.sleep, 'sleep');
    } else if (isEvent(e) && e.kind === 'bottle' && !eventIsRunning(e)) {
      add(e.at, e.at + Math.max(e.durationSeconds ?? 0, 60) * 1000, colors.heather, 'bottle');
    }
  }
  // Sleep first, so feeds during it draw on top.
  return out.sort((a, b) => (a.kind === 'sleep' ? 0 : 1) - (b.kind === 'sleep' ? 0 : 1));
}

export function PeriodCalendar({ log, interval, now, openDay }: { log: readonly Entry[]; interval: Interval; now: number; openDay: (day: number) => void }) {
  const c = usePalette();
  const [width, setWidth] = useState(0);
  const days = useMemo(() => {
    const out: number[] = [];
    for (let d = interval.start; d < interval.end; d = addDays(d, 1)) out.push(d);
    return out;
  }, [interval.start, interval.end]);
  const all = useMemo(
    () => blocks(log, interval, now, { sleep: c.ink, heather: c.heather, side: (s) => sideColor(c, s) }),
    [log, interval, now, c],
  );
  const sleep = useMemo(() => sleepDays(log, interval.start, interval.end, now), [log, interval.start, interval.end, now]);
  const hasBottles = all.some((b) => b.kind === 'bottle');
  const week = days.length <= 7;
  const colW = width > 0 ? (width - GUTTER) / days.length : 0;
  const gap = week ? 6 : days.length > 20 ? 1.5 : 3;
  const y = (msOfDay: number) => (msOfDay / DAY) * HEIGHT;
  const today = new Date(now).setHours(0, 0, 0, 0);

  return (
    <View>
      {/* Day labels: every day in a week; in a month the 1st, 8th, 15th, 22nd and 29th. */}
      <View style={{ marginLeft: GUTTER, height: 20 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {colW > 0 &&
          days.map((d, i) => {
            const date = new Date(d);
            if (!week && (date.getDate() - 1) % 7 !== 0) return null;
            // A label is wider than a month's column: centred on its column and free to overflow it.
            const w = Math.max(colW, 32);
            return (
              <Text
                key={d}
                variant="caption"
                weight={d === today ? 700 : 500}
                figures
                color={d === today ? c.ink : c.secondary}
                numberOfLines={1}
                style={{ position: 'absolute', left: i * colW + colW / 2 - w / 2, width: w, textAlign: 'center' }}
              >
                {week ? date.toLocaleDateString([], { weekday: 'narrow' }) : String(date.getDate())}
              </Text>
            );
          })}
      </View>

      <View style={{ height: HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <Svg width={width} height={HEIGHT} style={{ position: 'absolute' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {days.map((d, col) => (
              // Days still to come are fainter: nothing logged there yet isn't nothing logged.
              <Rect key={d} x={GUTTER + col * colW + gap / 2} y={0} width={Math.max(1, colW - gap)} height={HEIGHT} rx={Math.min(8, (colW - gap) / 2)} fill={c.wash} fillOpacity={d > now ? 0.45 : 1} />
            ))}
            {/* Cuts across the tracks at 6 am, noon and 6 pm, to read times off. */}
            {[6, 12, 18].map((h) => (
              <Rect key={`h${h}`} x={GUTTER} y={y(h * HOUR) - 0.75} width={width - GUTTER} height={1.5} fill={c.paper} />
            ))}
            {all.map((b, k) => {
              const col = days.indexOf(b.day);
              if (col < 0) return null;
              const left = GUTTER + col * colW + gap / 2;
              const w = Math.max(1, colW - gap);
              const top = y(b.from);
              if (b.kind === 'sleep') {
                const lane = Math.max(2, w * 0.3);
                return <Rect key={k} x={left} y={top} width={lane} height={Math.max(y(b.to) - top, 2)} rx={Math.min(4, lane / 2)} fill={b.color} fillOpacity={SLEEP_OPACITY} />;
              }
              const h = Math.max(y(b.to) - top, MARK);
              const r = Math.min(h / 2, 3);
              const parts = b.parts && b.parts.length > 1 ? b.parts : null;
              if (!parts) return <Rect key={k} x={left} y={top} width={w} height={h} rx={r} fill={b.color} />;
              const total = parts.reduce((t, x) => t + x.ms, 0) || 1;
              let at = top;
              const id = `feed${k}`;
              return (
                <G key={k} clipPath={`url(#${id})`}>
                  <Defs>
                    <ClipPath id={id}>
                      <Rect x={left} y={top} width={w} height={h} rx={r} />
                    </ClipPath>
                  </Defs>
                  {parts.map((x, j) => {
                    const ph = (x.ms / total) * h;
                    const rect = <Rect key={j} x={left} y={at} width={w} height={Math.max(ph, 0.5)} fill={x.color} />;
                    at += ph;
                    return rect;
                  })}
                </G>
              );
            })}
            {/* The rest of today hasn't happened: a line at now, nothing after it. */}
            {days.includes(today) && (
              <Rect x={GUTTER + days.indexOf(today) * colW + gap / 2} y={y(now - today) - 1} width={Math.max(1, colW - gap)} height={2} rx={1} fill={c.ink} />
            )}
          </Svg>
        )}

        {[0, 6, 12, 18, 24].map((h) => (
          <Text
            key={h}
            variant="caption"
            weight={500}
            color={c.secondary}
            importantForAccessibility="no"
            accessibilityElementsHidden
            style={{ position: 'absolute', left: 0, width: GUTTER - 6, top: Math.min(Math.max(y(h * HOUR) - 8, 0), HEIGHT - 16), textAlign: 'right' }}
          >
            {shortHour(h)}
          </Text>
        ))}

        {/* Each day is a button that opens it; later days in the period aren't there yet. */}
        <View style={{ position: 'absolute', left: GUTTER, right: 0, top: 0, bottom: 0, flexDirection: 'row' }}>
          {days.map((d, i) => {
            const future = d > now;
            const s = sleep[i];
            const asleep = s ? s.napSec + s.nightSec : 0;
            const title = new Date(d).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
            return (
              <Pressable
                key={d}
                disabled={future}
                onPress={() => openDay(d)}
                accessibilityRole="button"
                accessibilityLabel={future || asleep === 0 ? title : `${title}, ${duration(asleep)} asleep`}
                accessibilityHint="Opens the day"
                style={({ pressed }) => ({ flex: 1, borderRadius: 4, backgroundColor: pressed ? c.hairline : 'transparent', opacity: pressed ? 0.5 : 1 })}
              />
            );
          })}
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginLeft: GUTTER, paddingTop: 10 }}>
        <Key color={c.ink} faded title="Sleep" />
        <Key color={c.pine} title="Left" />
        <Key color={c.amber} title="Right" />
        {hasBottles && <Key color={c.heather} title="Bottle" />}
      </View>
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
