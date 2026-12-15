// The parts of an entry in full, shared by its sheet (src/app/entry.tsx) and its row opened in place (`OpenRow`): its
// facts, how it sits among the others and its week against the weeks before.
import { useState } from 'react';
import { View } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import { font, POOP_SWATCH, sideColor, SIZES, Text, usePalette, useReduceMotion } from '../../ui/theme';
import * as D from './context';

/** Labels above values, side by side, wrapping on large type. */
export function FactGrid({ facts }: { facts: D.Fact[] }) {
  const c = usePalette();
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        columnGap: 28,
        rowGap: 12,
        paddingVertical: 16,
      }}
    >
      {facts.map((f) => (
        <View key={f.label} accessible style={{ gap: 2 }}>
          <Text variant="footnote" tone="secondary">
            {f.label}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {f.swatch && (
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: POOP_SWATCH[f.swatch],
                  borderWidth: f.swatch === 'white' ? 1 : 0,
                  borderColor: c.hairline,
                }}
              />
            )}
            <Text weight={600} figures color={f.side ? sideColor(c, f.side) : c.ink}>
              {f.value}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function ContextRow({ row }: { row: D.ContextRow }) {
  return (
    <View accessible style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 13 }}>
      <Text style={{ flex: 1 }}>{row.label}</Text>
      <View style={{ alignItems: 'flex-end', gap: 1 }}>
        <Text weight={600} figures>
          {row.value}
        </Text>
        {row.note && (
          <Text variant="footnote" tone="secondary" figures>
            {row.note}
          </Text>
        )}
      </View>
    </View>
  );
}

const LABEL = 140;

/** Seven daily bars, the entry's day in full colour and the rest quieter, that day's value above
 *  it and a dashed line at the average of the days before, named beside the title. */
export function WeekBars({
  chart,
  now,
  compact,
}: {
  chart: D.WeekChart;
  now: number;
  /** Under an entry's row: shorter, its title quieter. */ compact?: boolean;
}) {
  const c = usePalette();
  const reduceMotion = useReduceMotion();
  const [width, setWidth] = useState(0);
  const tint = { left: c.pine, pee: c.rain, poop: c.bark, bottle: c.heather, ink: c.ink }[chart.tint];
  const avg = D.average(chart);
  const isToday = chart.highlight === D.weekOf(now)[6];
  const top = Math.max(...chart.bars.map((b) => b.value), avg ?? 0);
  const slot = width / 7;
  const weekday = (day: number) => new Date(day).toLocaleDateString([], { weekday: 'short' });
  const caption = { ...font(SIZES.caption), color: c.secondary };
  const height = compact ? 72 : 110;
  const maxValue = top > 0 ? top * 1.3 : 1;
  /** How far above its own bar the day's label sits so it clears the bars it spans (its width is guessed from its
   *  characters, generously). `mid` is the middle of its box, `shift` which way it's pulled in at an end. */
  const labelLift = (text: string, mid: number, shift: number, value: number) => {
    const w = text.length * SIZES.caption * 0.62 + 6;
    const left = shift < 0 ? mid + LABEL / 2 - w : shift > 0 ? mid - LABEL / 2 : mid - w / 2;
    const right = left + w;
    const tallest = Math.max(
      value,
      ...chart.bars.filter((_b, j) => j * slot < right && (j + 1) * slot > left).map((x) => x.value),
    );
    return ((tallest - value) / maxValue) * height;
  };
  return (
    <View style={{ paddingTop: compact ? 14 : 28, gap: compact ? 6 : 10 }}>
      {/* The average is named beside the title, not on its line in the chart, where it sat on the first bars. */}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <Text variant={compact ? 'footnote' : 'subheadline'} weight={600} tone="secondary" style={{ flexShrink: 1 }}>
          {chart.title}
        </Text>
        {avg !== null && (
          <Text variant="caption" figures tone="secondary">
            {`avg ${chart.format(avg)}`}
          </Text>
        )}
      </View>
      <View
        onLayout={(ev) => setWidth(ev.nativeEvent.layout.width)}
        accessible
        accessibilityLabel={chart.title}
        accessibilityValue={{
          text: chart.bars
            .map((b) => `${new Date(b.day).toLocaleDateString([], { weekday: 'long' })} ${chart.format(b.value)}`)
            .join(', '),
        }}
      >
        {width > 0 && (
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <BarChart
              key={`${width}-${chart.highlight}`}
              data={chart.bars.map((b, i) => {
                const isDay = b.day === chart.highlight;
                // Centred over its bar, but kept inside the chart at either end.
                const center = slot * 0.225 + i * slot + slot * 0.275;
                const shift = Math.min(Math.max(center, LABEL / 2), width - LABEL / 2) - center;
                const text = chart.format(b.value) + (isToday ? ' so far' : '');
                // The label is wider than its bar: lifted clear of any taller bar it spans.
                const lift = isDay ? labelLift(text, center + shift, shift, b.value) : 0;
                return {
                  value: b.value,
                  label: weekday(b.day),
                  frontColor: isDay ? tint : `${tint}59`,
                  topLabelComponent: isDay
                    ? () => (
                        <View
                          style={{
                            width: LABEL,
                            marginBottom: 4 + lift,
                            transform: [{ translateX: shift }],
                            alignItems: shift < 0 ? 'flex-end' : shift > 0 ? 'flex-start' : 'center',
                          }}
                        >
                          <Text
                            variant="caption"
                            weight={600}
                            figures
                            numberOfLines={1}
                            style={{
                              backgroundColor: c.paper,
                              paddingHorizontal: 3,
                              borderRadius: 3,
                            }}
                          >
                            {text}
                          </Text>
                        </View>
                      )
                    : undefined,
                };
              })}
              width={width}
              height={height}
              barWidth={slot * 0.55}
              spacing={slot * 0.45}
              initialSpacing={slot * 0.225}
              endSpacing={0}
              barBorderTopLeftRadius={3}
              barBorderTopRightRadius={3}
              maxValue={maxValue}
              noOfSections={1}
              hideRules
              hideYAxisText
              yAxisLabelWidth={0}
              yAxisThickness={0}
              xAxisThickness={0}
              xAxisLabelTextStyle={caption}
              disableScroll
              showReferenceLine1={avg !== null}
              referenceLine1Position={avg ?? 0}
              referenceLine1Config={{
                color: c.secondary,
                thickness: 1,
                dashWidth: 3,
                dashGap: 3,
              }}
              // Under the bars and the day's label (whose paper hides it), not through them: on Android it was
              // drawn over both.
              referenceLinesOverChartContent={false}
              isAnimated={!reduceMotion}
              animationDuration={400}
            />
          </View>
        )}
      </View>
    </View>
  );
}
