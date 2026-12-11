// One day drawn to scale: anything with a length takes as much height as it lasted (a 1 h feed
// stands four times taller than a 15 m bottle), instant entries are ticks, and every entry has a
// row you can tap. With `guide`, the newborn rhythm runs faintly beside the hours to compare with.
import { Fragment, useCallback, useMemo, useState, type ReactNode } from 'react';
import { Alert, Pressable, useWindowDimensions, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { entryDetail, entryTitle } from '../../data/describe';
import { time } from '../../data/format';
import { isEvent, isFeed } from '../../data/model';
import type { Entry } from '../../data/schema';
import * as Tracker from '../../data/tracker';
import type { Palette } from '../../ui/palette';
import { CORNER, Icon, sideColor, Text, usePalette } from '../../ui/theme';
import { EntryGlyph, showEntry } from '../EntryRow';
import { ClockBackdrop, HourLabels, NowLine, useClockSizes } from './Clock';
import type { RhythmBlock } from './rhythm';
import { useRhythm } from './useRhythm';
import { CLOCK, layout, railX, textX, type DayModel, type Row, type Scale } from './model';

const HOUR = 3600_000;

export function DayCanvas({ model, guide }: { model: DayModel; guide?: boolean }) {
  const c = usePalette();
  const sizes = useClockSizes();
  const [width, setWidth] = useState(0);
  // Rows wrap their text at large sizes and report the height it takes, and the layout makes room.
  const [fit, setFit] = useState<Record<string, number>>({});
  const measured = useCallback((id: string, h: number) => setFit((f) => (Math.abs((f[id] ?? 0) - h) < 1 ? f : { ...f, [id]: h })), []);
  const plan = useMemo(() => layout(model, sizes, (e) => entryDetail(e, model.now) !== null, (e) => fit[e.id] ?? 0), [model, sizes, fit]);
  const { scale: s, rows } = plan;
  const hourY = (h: number) => s.y(model.dayStart + h * HOUR);
  const dayEnd = s.y(model.dayEnd);
  const nowY = model.isToday ? s.y(model.now) : null;
  const x = railX(sizes.gutter);
  const rhythm = useRhythm();

  return (
    <View style={{ height: plan.height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Svg width={width} height={plan.height} style={{ position: 'absolute' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <ClockBackdrop width={width} y={hourY} gutter={sizes.gutter} solidTo={nowY ?? dayEnd} dayEnd={dayEnd} />
          {guide && <RhythmGuide blocks={rhythm.blocks} s={s} dayStart={model.dayStart} x={x - 9} c={c} />}
          {rows.map((row) =>
            row.nested ? null : (
              <Fragment key={row.item.entry.id}>
                <Rect
                  x={x - 4}
                  y={(row.lane === 0 ? row.anchor : row.top + sizes.shortRow / 2) - 0.75}
                  width={12}
                  height={1.5}
                  rx={0.75}
                  fill={c.ink}
                  fillOpacity={0.35}
                />
                {row.item.hasDuration && <Span row={row} s={s} x={x + row.lane * (CLOCK.barWidth + 3)} shortRow={sizes.shortRow} model={model} c={c} />}
              </Fragment>
            ),
          )}
          {nowY !== null && <NowLine y={nowY} gutter={sizes.gutter} />}
        </Svg>
      )}

      <HourLabels y={hourY} gutter={sizes.gutter} nowY={nowY} now={model.now} dimAfterNow />

      {rows.map((row) => (
        <RowButton key={row.item.entry.id} row={row} now={model.now} left={textX(sizes.gutter) - 4} iconSlot={sizes.iconSlot} onMeasure={measured} />
      ))}

      {model.items.length === 0 && (
        <Text variant="subheadline" tone="secondary" style={{ position: 'absolute', left: textX(sizes.gutter), top: sizes.hourHeight * 8 }}>
          {model.isToday ? 'Nothing logged yet today.' : 'Nothing was logged this day.'}
        </Text>
      )}
    </View>
  );
}

/** How long something lasted, to scale. Only spans get color; the rows say what each one is. */
function Span({ row, s, x, shortRow, model, c }: { row: Row; s: Scale; x: number; shortRow: number; model: DayModel; c: Palette }) {
  const { item } = row;
  const w = CLOCK.barWidth;
  const left = x - w / 2;
  // A span that began during another is drawn from its row, still at its true length.
  const top = row.lane === 0 ? s.y(item.start) : row.top + shortRow / 2;
  const length = Math.max(s.length(item.start, item.end), 4);
  const e = item.entry;
  let bars: ReactNode = null;
  if (isFeed(e)) {
    // One bar per side turn, each as tall as that turn. Pauses stay empty.
    bars = e.segments.map((seg, i) => {
      const a = Math.max(seg.start, model.dayStart);
      const b = Math.min(seg.end ?? model.now, model.dayEnd);
      if (b <= a) return null;
      return <Rect key={i} x={left} y={top + s.length(item.start, a)} width={w} height={Math.max(s.length(a, b), 3)} rx={3} fill={sideColor(c, seg.side)} />;
    });
  } else if (isEvent(e)) {
    // Bottles and pumping in their colors; care and health stay ink, muted.
    const fill = e.kind === 'bottle' ? c.heather : e.kind === 'pump' ? c.clay : c.ink;
    bars = <Rect x={left} y={top} width={w} height={length} rx={3} fill={fill} fillOpacity={fill === c.ink ? 0.4 : 1} />;
  }
  return (
    <>
      {bars}
      {item.running && <Rect x={left - 2.5} y={top - 2.5} width={w + 5} height={length + 5} rx={5} fill="none" stroke={c.berry} strokeWidth={1.5} />}
    </>
  );
}

/** The rhythm as a thin strip between the hours and the rail, on the same clock (its blocks stretch
 * where rows push the time apart). Feeds dark, sleep in stone, the rest pale: a guide, not the log. */
function RhythmGuide({ blocks, s, dayStart, x, c }: { blocks: RhythmBlock[]; s: Scale; dayStart: number; x: number; c: Palette }) {
  const y = (minutes: number) => s.y(new Date(dayStart).setHours(0, minutes, 0, 0));
  const w = 5;
  const bar = (key: string, from: number, to: number, fill: string, opacity: number) => (
    <Rect key={key} x={x - w / 2} y={y(from) + 1} width={w} height={Math.max(y(to) - y(from) - 2, 3)} rx={2.5} fill={fill} fillOpacity={opacity} />
  );
  return blocks.flatMap((b) => {
    switch (b.kind) {
      case 'feed':
        return [bar(`f${b.start}`, b.start, b.end, c.ink, 0.7)];
      case 'clusterFeed': {
        // A short feed every 40 minutes over a pale span, as on the Rhythm page.
        const feeds = [bar(`c${b.start}`, b.start, b.end, c.ink, 0.1)];
        for (let m = b.start; m < b.end; m += 40) feeds.push(bar(`c${m}f`, m, m + 15, c.ink, 0.7));
        return feeds;
      }
      case 'nap':
      case 'sleep':
        return [bar(`s${b.start}`, b.start, b.end, c.stone, 0.55)];
      case 'activity':
      case 'windDown':
        return [bar(`a${b.start}`, b.start, b.end, c.ink, 0.15)];
    }
  });
}

const ROW_PADDING = 8;

function RowButton({ row, now, left, iconSlot, onMeasure }: { row: Row; now: number; left: number; iconSlot: number; onMeasure: (id: string, height: number) => void }) {
  const c = usePalette();
  const e = row.item.entry;
  const detail = row.nested ? null : entryDetail(e, now);
  // At large text the time leaves its column and leads the second line, so the title has the width.
  const compact = useWindowDimensions().fontScale >= 1.2;
  const second = compact ? [time(e.at), detail].filter(Boolean).join(' · ') : detail;
  return (
    <Pressable
      onPress={() => showEntry(e)}
      onLongPress={() => confirmDelete(e, now)}
      accessibilityRole="button"
      accessibilityLabel={[entryTitle(e, now), detail, time(e.at)].filter(Boolean).join(', ')}
      accessibilityHint="Opens it in full"
      style={({ pressed }) => ({
        position: 'absolute',
        top: row.top,
        left,
        right: 0,
        height: row.height,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingLeft: row.nested ? iconSlot + 4 : 4,
        paddingRight: 8,
        borderRadius: CORNER,
        backgroundColor: pressed ? c.wash : 'transparent',
      })}
    >
      <View style={{ width: iconSlot, alignItems: 'center', transform: [{ scale: row.nested ? 0.85 : 1 }] }}>
        <EntryGlyph e={e} role="lead" />
      </View>
      <View style={{ flex: 1, gap: 1 }} onLayout={(ev) => onMeasure(e.id, ev.nativeEvent.layout.height + ROW_PADDING)}>
        <Text variant={row.nested ? 'subheadline' : 'body'} weight={row.nested ? 500 : 600} figures numberOfLines={2} color={row.item.running ? c.berry : c.ink}>
          {entryTitle(e, now)}
        </Text>
        {second && (
          <Text variant="footnote" tone="secondary" figures numberOfLines={2}>
            {second}
          </Text>
        )}
      </View>
      {!compact && (
        <Text variant="footnote" tone="secondary" figures>
          {time(e.at)}
        </Text>
      )}
      <Icon name="chevron" text="footnote" color={c.tertiary} />
    </Pressable>
  );
}

function confirmDelete(e: Entry, now: number) {
  Alert.alert(`Delete ${entryTitle(e, now).toLowerCase()}?`, `Logged at ${time(e.at)}.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => Tracker.remove(e.id) },
  ]);
}
