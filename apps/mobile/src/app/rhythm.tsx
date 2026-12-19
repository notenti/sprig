// A newborn's day and night rhythm on the day timeline's clock, every block as tall as it lasts.
// Opened from the Baby page.
import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { time } from '../data/format';
import { startOfDay } from '../data/queries';
import { Hairline, useNow } from '../ui/components';
import { Icon, Text, usePalette, type Glyph, SPACE } from '../ui/theme';
import { ClockBackdrop, HourLabels, NowLine, ScreenHeader, useClockSizes } from '../features/timeline/Clock';
import { CLOCK, railX, textX } from '../features/timeline/model';
import { type RhythmBlock, type RhythmKind } from '../features/timeline/rhythm';
import { useRhythm } from '../features/timeline/useRhythm';

export default function Rhythm() {
  const c = usePalette();
  const now = useNow(60_000);
  const sizes = useClockSizes();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrolled = useRef(false);
  const { blocks, notes } = useRhythm();

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader title="A newborn’s day" />
      <ScrollView
        ref={scroll}
        style={{ marginTop: SPACE.inset }}
        contentContainerStyle={{
          paddingHorizontal: SPACE.screen,
          paddingTop: SPACE.group,
          paddingBottom: SPACE.end,
          gap: SPACE.section,
        }}
        onContentSizeChange={() => {
          if (scrolled.current) return;
          scrolled.current = true;
          const hour = Math.max(new Date(now).getHours() - 2, 0);
          scroll.current?.scrollTo({ y: hour * sizes.hourHeight, animated: false });
        }}
      >
        <RhythmCanvas now={now} blocks={blocks} />
        <View style={{ gap: SPACE.near }}>
          <Hairline />
          <Text variant="body" weight={600} style={{ marginTop: SPACE.inset }} accessibilityRole="header">
            Good to know
          </Text>
          {notes.map((line) => (
            <Text key={line} variant="subheadline" tone="secondary">
              {line}
            </Text>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

/** The blocks on the hour scale. Bars are always to scale; when rows crowd, the row moves down and
 * a short line ties it back to its start on the rail. */
function RhythmCanvas({ now, blocks }: { now: number; blocks: RhythmBlock[] }) {
  const c = usePalette();
  const sizes = useClockSizes();
  const [width, setWidth] = useState(0);
  // Each row's measured height: a detail that wraps makes its row taller.
  const [heights, setHeights] = useState<Record<number, number>>({});
  const dayStart = startOfDay(now);
  const y = (minutes: number) => (minutes / 60) * sizes.hourHeight;
  const rowHeight = (b: RhythmBlock) => Math.max(heights[b.start] ?? sizes.tallRow, sizes.tallRow);

  const rows = stackRows(blocks, y, sizes.shortRow, rowHeight);
  const last = rows.at(-1);
  const height = Math.max(y(24 * 60), last ? last.top + rowHeight(last.block) : 0) + 12;
  const nowY = y((now - dayStart) / 60_000);
  const x = railX(sizes.gutter);
  const w = CLOCK.barWidth;

  return (
    <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Svg
          width={width}
          height={height}
          style={{ position: 'absolute' }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <ClockBackdrop
            width={width}
            y={(h) => y(h * 60)}
            gutter={sizes.gutter}
            solidTo={y(24 * 60)}
            dayEnd={y(24 * 60)}
          />
          {rows.map(({ block, anchor, top }) => {
            const rowY = top + sizes.shortRow / 2;
            const d = `M${x + 4} ${anchor}${rowY - anchor > 1 ? ` L${x + 10} ${rowY}` : ''} L${x + 14} ${rowY}`;
            return (
              <Path
                key={`t${block.start}`}
                d={d}
                stroke={c.ink}
                strokeOpacity={0.35}
                strokeWidth={1.5}
                strokeLinecap="round"
                fill="none"
              />
            );
          })}
          {blocks.map((b) => {
            const top = y(b.start);
            const h = Math.max(y(b.end) - top - 2, 3);
            const bar = (fill: string, opacity = 1, key = `b${b.start}`, t = top + 1, hh = h) => (
              <Rect key={key} x={x - w / 2} y={t} width={w} height={hh} rx={3} fill={fill} fillOpacity={opacity} />
            );
            switch (b.kind) {
              case 'feed':
                return bar(c.ink);
              case 'clusterFeed': {
                // A short feed every 40 minutes over a pale span.
                const feeds = [];
                for (let m = b.start; m < b.end; m += 40) feeds.push(bar(c.ink, 1, `c${m}`, y(m) + 1, y(15) - 2));
                return [bar(c.ink, 0.15), ...feeds];
              }
              case 'activity':
              case 'windDown':
                return bar(c.ink, 0.4);
              case 'nap':
              case 'sleep':
                return bar(c.tertiary);
            }
          })}
          <NowLine y={nowY} gutter={sizes.gutter} />
        </Svg>
      )}

      <HourLabels y={(h) => y(h * 60)} gutter={sizes.gutter} nowY={nowY} now={now} />

      {rows.map(({ block, top }) => (
        <View
          key={block.start}
          accessible
          accessibilityLabel={`${time(dayStart + block.start * 60_000)}, ${block.title}. ${block.detail}`}
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            if (Math.abs((heights[block.start] ?? 0) - h) > 0.5) setHeights((old) => ({ ...old, [block.start]: h }));
          }}
          style={{
            position: 'absolute',
            top,
            left: textX(sizes.gutter) - 4,
            right: 0,
            minHeight: sizes.tallRow,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: SPACE.near,
            paddingHorizontal: SPACE.part,
            paddingVertical: SPACE.near,
          }}
        >
          <View
            style={{
              width: sizes.iconSlot,
              height: 22,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <BlockIcon kind={block.kind} />
          </View>
          <View style={{ flex: 1, gap: SPACE.part }}>
            <Text variant="body" weight={600}>
              {block.title}
            </Text>
            <Text variant="footnote" tone="secondary">
              {block.detail}
            </Text>
          </View>
          <Text variant="footnote" tone="secondary" figures style={{ lineHeight: 22 }}>
            {time(dayStart + block.start * 60_000)}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Each block's row, level with its start unless the row above is in the way. */
function stackRows(
  blocks: RhythmBlock[],
  y: (minutes: number) => number,
  shortRow: number,
  rowHeight: (b: RhythmBlock) => number,
) {
  const rows: { block: RhythmBlock; anchor: number; top: number }[] = [];
  let floor = -Infinity;
  for (const block of blocks) {
    const anchor = y(block.start);
    const top = Math.max(anchor - shortRow / 2, floor);
    floor = top + rowHeight(block) + 2;
    rows.push({ block, anchor, top });
  }
  return rows;
}

const BLOCK_GLYPHS: Record<RhythmKind, Glyph> = {
  feed: 'feed',
  clusterFeed: 'feed',
  activity: 'tummyTime',
  nap: 'nap',
  sleep: 'sleep',
  windDown: 'bath',
};

function BlockIcon({ kind }: { kind: RhythmKind }) {
  const c = usePalette();
  return <Icon name={BLOCK_GLYPHS[kind]} role="lead" color={c.ink} />;
}
