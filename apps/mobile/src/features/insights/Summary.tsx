// The top of the Log: Today's sections (Feed, Diaper, Sleep, and Care and Health when there are
// any) for the day, week or month shown, as count tiles. A day shows its totals; a week or month
// shows a day's average over the days so far, with a small chart by day under the tiles. Each
// heading (and each small chart) opens that topic's figures and charts.
import { Pressable, View } from 'react-native';
import { duration } from '../../data/format';
import { inGroup, type Group } from '../../data/groups';
import type { Entry } from '../../data/schema';
import { Hairline, SectionHead } from '../../ui/components';
import { Icon, Text, usePalette } from '../../ui/theme';
import { Stat } from '../today/Upcoming';
import { lighter, number } from './charts';
import * as S from './stats';
import type { Trends } from './Topics';

export function Summary({ log, trends, period, onOpen }: { log: readonly Entry[]; trends: Trends; period: S.Period; onOpen: (group: Group) => void }) {
  const p = usePalette();
  const c = trends.compare;
  const s = c.current.summary, ps = c.previous.summary;
  const per = (v: number) => v / c.div;
  // A week or month says once, in each heading, that its figures are a day's average.
  const status = (delta: string | null) => [period === 'day' ? null : 'A day, on average', delta].filter(Boolean).join(' · ') || undefined;

  const nursing = S.totalSec(s);
  const sleep = trends.sleep.current, psleep = trends.sleep.previous;
  const slept = sleep.totalSec > 0;
  const care = c.current.care, pcare = c.previous.care;
  const health = log.filter((e) => inGroup(e, 'health') && S.contains(trends.interval, e.at));
  // Charts by day only for a week or month: a day's timeline already shows its shape.
  const byDay = period !== 'day';
  const action = byDay ? 'Charts' : 'Details';
  const days = byDay ? S.days(trends.interval, trends.data) : [];
  const careDays = byDay ? S.careDays(trends.interval, trends.data) : [];
  const nap = lighter(p.ink, 0.55, p.paper);
  const mini = (title: string, group: Group, bars: { day: number; stacks: { value: number; color: string }[] }[]) =>
    byDay && <MiniBars title={title} bars={bars} now={trends.data.now} onPress={() => onOpen(group)} />;

  return (
    <View>
      <Head title="Feed" action={action} sub={status(c.perDayDelta(s.feeds, ps.feeds, ps.feeds > 0))} onPress={() => onOpen('feeds')} />
      <Tiles>
        <Stat value={number(per(s.feeds))} label={s.feeds === 1 && period === 'day' ? 'Feed' : 'Feeds'} />
        <Stat value={s.leftSec > 0 ? duration(per(s.leftSec)) : '–'} label="Left" color={p.pine} wide />
        <Stat value={s.rightSec > 0 ? duration(per(s.rightSec)) : '–'} label="Right" color={p.amber} wide />
      </Tiles>
      {s.bottles > 0 && (
        <Tiles>
          <Stat value={number(per(s.bottles))} label={s.bottles === 1 && period === 'day' ? 'Bottle' : 'Bottles'} color={p.heather} />
          <Stat value={nursing > 0 ? duration(per(nursing)) : '–'} label="Nursing" wide />
        </Tiles>
      )}
      {mini('Nursing time by day', 'feeds', days.map((d) => ({ day: d.day, stacks: [{ value: d.leftMin, color: p.pine }, { value: d.rightMin, color: p.amber }] })))}

      <Head title="Diaper" action={action} sub={status(c.perDayDelta(s.diapers, ps.diapers, ps.diapers > 0))} onPress={() => onOpen('diapers')} />
      <Tiles>
        <Stat value={number(per(s.pee))} label="Pee" color={p.rain} />
        <Stat value={number(per(s.poop))} label="Poop" color={p.bark} />
        <Stat value={number(per(s.diapers))} label={s.diapers === 1 && period === 'day' ? 'Diaper' : 'Diapers'} />
      </Tiles>
      {mini('Pee and poop by day', 'diapers', days.map((d) => ({ day: d.day, stacks: [{ value: d.pee, color: p.rain }, { value: d.poop, color: p.bark }] })))}

      <Head title="Sleep" action={action} sub={status(slept ? c.durationDelta(per(sleep.totalSec), psleep.totalSec / c.pdiv, psleep.sleeps > 0) : 'Not logged')} onPress={() => onOpen('sleep')} />
      <Tiles>
        <Stat value={slept ? duration(per(sleep.totalSec)) : '–'} label="Asleep" wide />
        <Stat value={slept ? number(per(sleep.naps)) : '–'} label={sleep.naps === 1 && period === 'day' ? 'Nap' : 'Naps'} />
        <Stat value={slept ? duration(sleep.longestSec) : '–'} label="Longest" wide />
      </Tiles>
      {slept && mini('Night sleep and naps by day', 'sleep', trends.sleep.days.map((d) => ({ day: d.day, stacks: [{ value: d.nightSec, color: p.ink }, { value: d.napSec, color: nap }] })))}

      {care.tummySessions + care.baths + pcare.tummySessions + pcare.baths > 0 && (
        <>
          <Head title="Care" action={action} sub={status(null)} onPress={() => onOpen('care')} />
          <Tiles>
            <Stat value={care.tummySec > 0 ? duration(per(care.tummySec)) : '–'} label="Tummy time" wide />
            {/* A count for the whole period: "0.3 baths a day" reads oddly. */}
            <Stat value={String(care.baths)} label={period === 'day' ? (care.baths === 1 ? 'Bath' : 'Baths') : `Baths this ${period}`} wide />
          </Tiles>
          {care.tummySec > 0 && mini('Tummy time by day', 'care', careDays.map((d) => ({ day: d.day, stacks: [{ value: d.tummySec, color: p.ink }] })))}
        </>
      )}

      {health.length > 0 && <Head title="Health" sub={healthLine(health)} action="See all" onPress={() => onOpen('health')} />}
    </View>
  );
}

/** "2 medicine · 1 temperature": what was recorded, never charted (too few to chart honestly). */
function healthLine(entries: Entry[]) {
  const count = (kind: string) => entries.filter((e) => e.kind === kind).length;
  const parts = [
    [count('medicine'), 'medicine', 'medicine'],
    [count('temperature'), 'temperature', 'temperatures'],
    [count('growth'), 'measurement', 'measurements'],
  ] as const;
  return parts
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
    .join(' · ');
}

/** A section heading with its topic's button on the right: "Charts" for a week or month, "Details" for a day
 * (a day has figures but no charts). A pill like Shortcuts' Edit, so it reads as a button. */
function Head({ title, sub, action, onPress }: { title: string; sub?: string; action: string; onPress: () => void }) {
  const c = usePalette();
  return (
    <View>
      <Hairline />
      <View style={{ height: 18 }} />
      <SectionHead title={title} sub={sub}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`${title} ${action.toLowerCase()}`}
          hitSlop={6}
          style={({ pressed }) => ({
            minHeight: 36,
            paddingLeft: 16,
            paddingRight: 12,
            borderRadius: 18,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            backgroundColor: pressed ? c.hairline : c.wash,
          })}
        >
          <Text variant="subheadline" weight={600} color={c.ink}>
            {action}
          </Text>
          <Icon name="chevron" text="footnote" color={c.ink} />
        </Pressable>
      </SectionHead>
    </View>
  );
}

const MINI_HEIGHT = 56;

/**
 * A small chart by day under a section's tiles: one stacked bar a day, scaled to the period's busiest
 * day, no axis (the tiles carry the figures). A day that has passed with nothing logged keeps a thin
 * stub, so it reads as none rather than not yet; later days stay empty. The whole chart opens the topic.
 */
function MiniBars({ title, bars, now, onPress }: { title: string; bars: { day: number; stacks: { value: number; color: string }[] }[]; now: number; onPress: () => void }) {
  const c = usePalette();
  const max = Math.max(0, ...bars.map((b) => b.stacks.reduce((t, x) => t + x.value, 0)));
  if (max === 0) return null;
  const gap = bars.length > 20 ? 2 : 6;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint="Shows the charts in full"
      style={({ pressed }) => ({ paddingBottom: 16, opacity: pressed ? 0.6 : 1 })}
    >
      <Text variant="footnote" tone="secondary" style={{ paddingBottom: 6 }}>
        {title}
      </Text>
      <View style={{ height: MINI_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap }}>
        {bars.map((b) => {
          const total = b.stacks.reduce((t, x) => t + x.value, 0);
          return (
            <View key={b.day} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
              {b.day <= now &&
                (total === 0 ? (
                  <View style={{ height: 2, borderRadius: 1, backgroundColor: c.hairline }} />
                ) : (
                  <View style={{ height: Math.max(3, (total / max) * MINI_HEIGHT), borderRadius: 3, overflow: 'hidden', flexDirection: 'column-reverse' }}>
                    {b.stacks.map((x, k) => (x.value > 0 ? <View key={k} style={{ flex: x.value, backgroundColor: x.color }} /> : null))}
                  </View>
                ))}
            </View>
          );
        })}
      </View>
    </Pressable>
  );
}

function Tiles({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 16 }}>{children}</View>;
}
