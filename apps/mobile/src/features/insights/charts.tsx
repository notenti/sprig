// The chart pieces the Log's trends are built from. Bars are react-native-gifted-charts' BarChart, set up
// once here in Sprig's look: Allo axis text in secondary ink, horizontal hairlines only, colour
// carried by the bars.
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import { duration } from '../../data/format';
import { Hairline, LineButton, SectionHead } from '../../ui/components';
import { font, Icon, SIZES, Text, usePalette, useReduceMotion } from '../../ui/theme';

/** "12a", "6a", "12p", "6p": short enough to sit under narrow hourly bars. */
export function shortHour(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return h < 12 ? `${h}a` : `${h - 12}p`;
}

/** Up to one decimal, no trailing zero: "7", "7.5". */
export const number = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });

/** "10m", "1h", "1h30" for a minutes axis. */
export function axisMinutes(minutes: number) {
  const m = Math.round(minutes);
  if (m >= 60) return m % 60 === 0 ? `${m / 60}h` : `${Math.floor(m / 60)}h${m % 60}`;
  return `${m}m`;
}

export type Axis = { max: number; sections: number; labels: string[] };

/** Round ticks for minutes: 0, 10m, 20m… or 0, 1h, 2h…, never 50m steps. */
export function minutesAxis(maxValue: number): Axis {
  const steps = [5, 10, 15, 20, 30, 60, 90, 120, 180, 240, 360, 480];
  const step = steps.find((s) => maxValue / s <= 4) ?? 600;
  const sections = Math.max(1, Math.ceil(maxValue / step));
  return { max: sections * step, sections, labels: Array.from({ length: sections + 1 }, (_, k) => (k === 0 ? '0' : axisMinutes(k * step))) };
}

/** Round ticks for counts and volumes: 1, 2, 5, 10, 20, 50… a step, at most four sections. */
export function countAxis(maxValue: number): Axis {
  // Half steps only for averages under one (a typical day); whole counts otherwise.
  const top = maxValue > 0 && maxValue < 1 ? 1 : Math.max(maxValue, 1);
  const steps = [0.25, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
  const step = steps.find((s) => top / s <= 4 && (s >= 1 || (maxValue > 0 && maxValue < 1))) ?? 5000;
  const sections = Math.max(1, Math.ceil(top / step));
  return { max: sections * step, sections, labels: Array.from({ length: sections + 1 }, (_, k) => number(k * step)) };
}

/** A paler step of a color, mixed toward the background (formula on top of breast milk; naps under night sleep). */
export function lighter(hex: string, by: number, toward: string) {
  const n = parseInt(hex.slice(1, 7), 16);
  const t = parseInt(toward.slice(1, 7), 16);
  const ch = (x: number, s: number) => (x >> s) & 255;
  const mix = (s: number) => Math.round(ch(n, s) + (ch(t, s) - ch(n, s)) * by);
  const r = mix(16), g = mix(8), b = mix(0);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

// MARK: Card

/** A titled section, divided from the next by a hairline: no card chrome. */
export function Card({ title, subtitle, accessory, children }: { title: string; subtitle?: string; accessory?: ReactNode; children: ReactNode }) {
  return (
    <View>
      <View style={{ paddingVertical: 24, gap: 4 }}>
        <SectionHead title={title} sub={subtitle} />
        {/* Under the heading, not beside it, so a long title is never cut off. */}
        {accessory && <View style={{ paddingBottom: 8 }}>{accessory}</View>}
        {children}
      </View>
      <Hairline />
    </View>
  );
}

/**
 * What the tapped bar holds, in the row above the chart (where the legend sits otherwise): its title and one
 * figure per series, with Open day as a real button when the bar is a day, and a button to clear it.
 */
function Selection({ title, lines, onOpen, onClear }: { title: string; lines: { color: string; text: string }[]; onOpen?: () => void; onClear: () => void }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
      <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={[title, ...lines.map((l) => l.text)].join(', ')}>
        <Text variant="subheadline" weight={600} figures numberOfLines={1}>
          {title}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
          {lines.map((l) => (
            <View key={l.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: l.color }} />
              <Text variant="footnote" tone="secondary" figures>
                {l.text}
              </Text>
            </View>
          ))}
        </View>
      </View>
      {onOpen && (
        <LineButton compact onPress={onOpen} accessibilityHint="Opens the day in the Log">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text variant="subheadline" weight={600}>
              Open day
            </Text>
            <Icon name="chevron" text="footnote" color={c.ink} />
          </View>
        </LineButton>
      )}
      <Pressable
        onPress={onClear}
        accessibilityRole="button"
        accessibilityLabel="Clear the selection"
        style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.hairline : c.wash })}
      >
        <Icon name="close" text="footnote" color={c.ink} />
      </Pressable>
    </View>
  );
}

export function Legend({ items }: { items: { color: string; title: string }[] }) {
  return (
    <View style={{ flexDirection: 'row', gap: 14 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {items.map((i) => (
        <View key={i.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i.color }} />
          <Text variant="caption" tone="secondary">
            {i.title}
          </Text>
        </View>
      ))}
    </View>
  );
}

// MARK: Stacked bars

export type Bar = { label: string; stacks: { value: number; color: string }[] };

const Y_AXIS_WIDTH = 34;

/** Stacked bars over a fixed axis. Tap a bar to show what it holds in the row above the chart (in
 * place of the legend); tap it again, or the clear button, to clear. `callout(i)` describes bar i. */
export function StackedBars({
  bars,
  axis,
  height = 200,
  callout,
  open,
  legend,
  accessibilityLabel,
}: {
  bars: Bar[];
  axis: Axis;
  height?: number;
  callout: (index: number) => { title: string; lines: { color: string; text: string }[] };
  /** Makes the callout a button that opens bar i (a day's bar opens that day). */
  open?: (index: number) => void;
  legend?: { color: string; title: string }[];
  accessibilityLabel: string;
}) {
  const c = usePalette();
  const reduceMotion = useReduceMotion();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const shown = selected !== null && selected < bars.length ? selected : null;
  const n = Math.max(bars.length, 1);
  const plot = Math.max(0, width - Y_AXIS_WIDTH - 8);
  const slot = plot / n;
  const barWidth = Math.max(3, Math.min(28, slot * 0.7));
  const spacing = Math.max(1, slot - barWidth);
  const fade = (color: string, i: number) => (shown !== null && i !== shown ? color + '8C' : color);

  const stackData = bars.map((b, i) => {
    const stacks = b.stacks.filter((s) => s.value > 0).map((s) => ({ value: s.value, color: fade(s.color, i) }));
    return {
      label: b.label,
      stacks: stacks.length ? stacks : [{ value: 0, color: 'transparent' }],
      onPress: () => setSelected((old) => (old === i ? null : i)),
      // A month labels one bar a week, so that label may run wider than its bar.
      labelWidth: Math.max(slot, b.label.length * 9),
    };
  });

  const axisText = { ...font(SIZES.caption), color: c.secondary };
  return (
    <View style={{ gap: 12 }} accessible accessibilityLabel={accessibilityLabel}>
      {shown !== null ? (
        <Selection {...callout(shown)} onOpen={open ? () => open(shown) : undefined} onClear={() => setSelected(null)} />
      ) : (
        // The row is always there, so tapping a bar never moves the chart.
        <View style={{ minHeight: 44, justifyContent: 'center', gap: 4 }}>
          {legend && <Legend items={legend} />}
          <Text variant="caption" tone="secondary">
            {open ? 'Tap a bar to see its day' : 'Tap a bar to see what it holds'}
          </Text>
        </View>
      )}
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <BarChart
            key={`${bars.length}-${width}`}
            stackData={stackData}
            width={plot}
            height={height}
            barWidth={barWidth}
            spacing={spacing}
            initialSpacing={spacing / 2}
            endSpacing={0}
            maxValue={axis.max}
            noOfSections={axis.sections}
            yAxisLabelTexts={axis.labels}
            yAxisLabelWidth={Y_AXIS_WIDTH}
            yAxisTextStyle={axisText}
            xAxisLabelTextStyle={{ ...axisText, textAlign: 'center' }}
            yAxisThickness={0}
            xAxisThickness={StyleSheet.hairlineWidth}
            xAxisColor={c.hairline}
            rulesColor={c.hairline}
            rulesType="solid"
            rulesThickness={StyleSheet.hairlineWidth}
            barBorderRadius={2}
            disableScroll
            isAnimated={!reduceMotion}
            animationDuration={500}
            activeOpacity={0.7}
          />
        )}
      </View>
    </View>
  );
}

// MARK: Heatmap

/** Days across, hours down; darker is more. Plain views: a grid needs no chart. */
export function Heatmap({
  days,
  cells,
  base,
  dayLabel,
}: {
  days: number[];
  cells: { day: number; hour: number; value: number }[];
  base: string;
  dayLabel: (day: number, index: number) => string;
}) {
  const c = usePalette();
  const max = Math.max(1, ...cells.map((x) => x.value));
  const value = new Map(cells.map((x) => [`${x.day}-${x.hour}`, x.value]));
  const alpha = (v: number) => Math.round((0.08 + 0.82 * Math.min(1, v / max)) * 255).toString(16).padStart(2, '0');
  const rowHeight = 9;
  return (
    <View style={{ gap: 8 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: Y_AXIS_WIDTH, height: rowHeight * 24 }}>
          {[0, 6, 12, 18].map((h) => (
            <Text key={h} variant="caption" tone="secondary" style={{ position: 'absolute', top: h * rowHeight - 6, right: 8 }}>
              {shortHour(h)}
            </Text>
          ))}
        </View>
        <View style={{ flex: 1, flexDirection: 'row', gap: 2 }}>
          {days.map((day) => (
            <View key={day} style={{ flex: 1, gap: 1 }}>
              {Array.from({ length: 24 }, (_, h) => {
                const v = value.get(`${day}-${h}`) ?? 0;
                return <View key={h} style={{ height: rowHeight - 1, borderRadius: 2, backgroundColor: v > 0 ? base + alpha(v) : c.wash }} />;
              })}
            </View>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', marginLeft: Y_AXIS_WIDTH }}>
        {days.map((day, i) => (
          <View key={day} style={{ flex: 1, alignItems: 'center', height: 16 }}>
            <Text variant="caption" tone="secondary" numberOfLines={1} style={{ position: 'absolute', width: 64, textAlign: days.length > 7 ? 'left' : 'center' }}>
              {dayLabel(day, i)}
            </Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
        <Text variant="caption" tone="secondary">
          Less
        </Text>
        {[0.15, 0.4, 0.65, 0.9].map((l) => (
          <View key={l} style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: base + Math.round(l * 255).toString(16).padStart(2, '0') }} />
        ))}
        <Text variant="caption" tone="secondary">
          More
        </Text>
      </View>
    </View>
  );
}

// MARK: Left and right

export function SideBalance({ leftSec, rightSec, startedLeft, startedRight }: { leftSec: number; rightSec: number; startedLeft: number; startedRight: number }) {
  const c = usePalette();
  const total = leftSec + rightSec;
  if (total === 0)
    return (
      <Text variant="subheadline" tone="secondary">
        No nursing in this period.
      </Text>
    );
  const left = leftSec / total;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const column = (side: 'Left' | 'Right', share: number, sec: number, started: number) => (
    <View style={{ alignItems: side === 'Left' ? 'flex-start' : 'flex-end', gap: 2 }} accessible accessibilityLabel={`${side} ${pct(share)}, ${duration(sec)}, started ${started} times`}>
      <View style={{ flexDirection: side === 'Left' ? 'row' : 'row-reverse', alignItems: 'baseline', gap: 6 }}>
        <Text size={28} weight={600} figures>
          {pct(share)}
        </Text>
        <Text variant="subheadline" tone="secondary">
          {side}
        </Text>
      </View>
      <Text variant="footnote" tone="secondary" figures>
        {duration(sec)} · started {started}×
      </Text>
    </View>
  );
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', height: 8, gap: 2 }}>
        <View style={{ flex: left, borderRadius: 4, backgroundColor: c.pine }} />
        <View style={{ flex: 1 - left, borderRadius: 4, backgroundColor: c.amber }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {column('Left', left, leftSec, startedLeft)}
        {column('Right', 1 - left, rightSec, startedRight)}
      </View>
    </View>
  );
}

/** A row that opens somewhere else, such as the day timeline. */
export function LinkRow({ title, subtitle, onPress }: { title: string; subtitle: string; onPress: () => void }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, minHeight: 56, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="body" weight={600}>
          {title}
        </Text>
        <Text variant="footnote" tone="secondary">
          {subtitle}
        </Text>
      </View>
      <Icon name="chevron" color={c.tertiary} />
    </Pressable>
  );
}
