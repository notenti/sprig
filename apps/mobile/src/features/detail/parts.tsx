// The parts of an entry in full, shared by its sheet (src/app/entry.tsx) and its row opened in place (`OpenRow`): its
// facts, how it sits among the others and its week against the weeks before.
import { useState } from 'react';
import { View } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import { font, POOP_SWATCH, sideColor, SIZES, Text, usePalette, useReduceMotion, SPACE } from '../../ui/theme';
import { over } from '../../ui/palette';
import * as D from './context';

/** Labels above values, side by side, wrapping on large type. */
export function FactGrid({ facts }: { facts: D.Fact[] }) {
  const c = usePalette();
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        columnGap: SPACE.apart,
        rowGap: SPACE.inset,
        paddingVertical: SPACE.group,
      }}
    >
      {facts.map((f) => (
        <View key={f.label} accessible style={{ gap: SPACE.part }}>
          <Text variant="footnote" tone="secondary">
            {f.label}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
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
    <View
      accessible
      style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.inset, paddingVertical: SPACE.inset }}
    >
      <Text style={{ flex: 1 }}>{row.label}</Text>
      <View style={{ alignItems: 'flex-end', gap: SPACE.part }}>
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

/** Seven daily bars, the entry's day in full colour and the rest quieter, and a dashed line at the average of the
 *  days before. The day's figure and the average are named beside the title. */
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
  const tint = { left: c.pine, pee: c.rain, poop: c.bark, bottle: c.heather, sleep: c.dusk, ink: c.ink }[chart.tint];
  const avg = D.average(chart);
  const isToday = chart.highlight === D.weekOf(now)[6];
  const top = Math.max(...chart.bars.map((b) => b.value), avg ?? 0);
  const slot = width / 7;
  const weekday = (day: number) => new Date(day).toLocaleDateString([], { weekday: 'short' });
  const caption = { ...font(SIZES.caption), color: c.secondary };
  const height = compact ? 72 : 110;
  const maxValue = top > 0 ? top * 1.3 : 1;
  const day = chart.bars.find((b) => b.day === chart.highlight);
  return (
    <View style={{ paddingTop: compact ? SPACE.group : SPACE.apart, gap: SPACE.near }}>
      {/* The day's figure and the average are named beside the title, not in the chart: a label over the day's bar
          ran into taller bars beside it, and the average's sat on the first bars. */}
      {/* Where both don't fit on a line (a feed's open row), the figures go under the title, not the title's last word. */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          columnGap: SPACE.inset,
          rowGap: SPACE.part,
        }}
      >
        <Text variant={compact ? 'footnote' : 'subheadline'} weight={600} tone="secondary">
          {chart.title}
        </Text>
        <Text variant="caption" figures tone="secondary" numberOfLines={1}>
          {day && (
            <Text variant="caption" weight={600} figures>
              {isToday ? `${chart.format(day.value)} so far` : `${weekday(day.day)} ${chart.format(day.value)}`}
            </Text>
          )}
          {day && avg !== null ? ' · ' : ''}
          {avg !== null ? `avg ${chart.format(avg)}` : ''}
        </Text>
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
              data={chart.bars.map((b) => {
                const isDay = b.day === chart.highlight;
                return {
                  value: b.value,
                  label: weekday(b.day),
                  // The day's bar in full colour and its weekday in ink: its figure is in the title row.
                  labelTextStyle: isDay ? { ...font(SIZES.caption, 600), color: c.ink } : undefined,
                  // Opaque, so the average's line runs behind the quieter bars, not through them.
                  frontColor: isDay ? tint : over(tint, 0x59 / 255, c.paper),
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
