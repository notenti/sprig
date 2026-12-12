// The top of the Log. A week or month: Today's sections (Feed, Diaper, Sleep, and Care and Health when
// there are any) as count tiles, a day's average over the days so far, and the figures that need a
// longer look (gaps between feeds, the longest without poop, bottle and pumped volume), with small
// charts by day; tap a day's bar to open that day. Everything is here: there's no separate charts
// page for a week or month. Health lists its entries behind See all. A day: `DayStrip`.
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { duration } from '../../data/format';
import { inGroup, type Group } from '../../data/groups';
import type { Entry } from '../../data/schema';
import { volume } from '../../data/units';
import { Hairline, SectionHead } from '../../ui/components';
import { Icon, Text, usePalette } from '../../ui/theme';
import { Stat } from '../today/Upcoming';
import { lighter, number } from './charts';
import * as S from './stats';
import type { Trends } from './Topics';
import { USUAL_DAYS, usualDay } from './usual';

export function Summary({ log, trends, period, onOpen, openDay }: { log: readonly Entry[]; trends: Trends; period: S.Period; onOpen: (group: Group) => void; openDay: (day: number) => void }) {
  const p = usePalette();
  const c = trends.compare;
  const s = c.current.summary, ps = c.previous.summary;
  const per = (v: number) => v / c.div;
  // A week or month says once, in each heading, that its figures are a day's average.
  const status = (delta: string | null) => [period === 'day' ? null : 'A day, on average', delta].filter(Boolean).join(' · ') || undefined;

  const sleep = trends.sleep.current, psleep = trends.sleep.previous;
  const slept = sleep.totalSec > 0;
  const care = c.current.care, pcare = c.previous.care;
  const health = log.filter((e) => inGroup(e, 'health') && S.contains(trends.interval, e.at));
  // Charts by day only for a week or month: a day's timeline already shows its shape.
  const byDay = period !== 'day';
  const days = byDay ? S.days(trends.interval, trends.data) : [];
  const careDays = byDay ? S.careDays(trends.interval, trends.data) : [];
  const vols = byDay ? S.volumeDays(trends.interval, trends.data) : [];
  const v = c.current.volumes;
  const so = c.current.solids;
  const po = c.current.potty;
  const nap = lighter(p.ink, 0.55, p.paper);
  const mini = (title: string, fmt: (v: number) => string, bars: { day: number; stacks: { value: number; color: string }[] }[]) =>
    byDay && <MiniBars title={title} fmt={fmt} bars={bars} now={trends.data.now} openDay={openDay} />;
  const mins = (m: number) => duration(m * 60);

  return (
    <View>
      <Head title="Feed" sub={status(c.perDayDelta(s.feeds, ps.feeds, ps.feeds > 0))} />
      <Tiles>
        <Stat value={number(per(s.feeds))} label={s.feeds === 1 && period === 'day' ? 'Feed' : 'Feeds'} />
        <Stat value={s.leftSec > 0 ? duration(per(s.leftSec)) : '–'} label="Left" color={p.pine} wide />
        <Stat value={s.rightSec > 0 ? duration(per(s.rightSec)) : '–'} label="Right" color={p.amber} wide />
      </Tiles>
      {(s.avgIntervalSec !== null || s.longestStretchSec !== null) && (
        <Tiles>
          <Stat value={s.avgIntervalSec !== null ? duration(s.avgIntervalSec) : '–'} label="Between feeds" wide />
          <Stat value={s.longestStretchSec !== null ? duration(s.longestStretchSec) : '–'} label="Longest stretch" wide />
        </Tiles>
      )}
      {mini('Nursing time by day', mins, days.map((d) => ({ day: d.day, stacks: [{ value: d.leftMin, color: p.pine }, { value: d.rightMin, color: p.amber }] })))}
      {s.bottles + v.pumps > 0 && (
        <Tiles>
          {s.bottles > 0 && <Stat value={number(per(s.bottles))} label="Bottles" color={p.heather} />}
          {v.bottleML > 0 && <Stat value={volume(per(v.bottleML))} label="In bottles" color={p.heather} />}
          {v.pumps > 0 && <Stat value={volume(per(v.pumpedML))} label="Pumped" />}
        </Tiles>
      )}
      {v.bottleML > 0 && mini('Bottle volume by day', volume, vols.map((d) => ({ day: d.day, stacks: [{ value: d.breastMilkML + d.formulaML, color: p.heather }] })))}
      {v.pumpedML > 0 && mini('Pumped by day', volume, vols.map((d) => ({ day: d.day, stacks: [{ value: d.pumpedML, color: nap }] })))}
      {so.meals > 0 && (
        <Tiles>
          <Stat value={number(per(so.meals))} label="Solids" wide />
          <Stat value={String(so.foods)} label={`Foods this ${period}`} wide />
        </Tiles>
      )}

      <Head title="Diaper" sub={status(c.perDayDelta(s.diapers, ps.diapers, ps.diapers > 0))} />
      <Tiles>
        <Stat value={number(per(s.pee))} label="Pee" color={p.rain} />
        <Stat value={number(per(s.poop))} label="Poop" color={p.bark} />
        <Stat value={number(per(s.diapers))} label={s.diapers === 1 && period === 'day' ? 'Diaper' : 'Diapers'} />
      </Tiles>
      {s.longestPoopGapSec !== null && (
        <Tiles>
          <Stat value={duration(s.longestPoopGapSec)} label="Longest without poop" wide />
        </Tiles>
      )}
      {po.tries > 0 && (
        <Tiles>
          <Stat value={number(per(po.inPotty))} label="In the potty" wide />
          <Stat value={number(per(po.accidents))} label="Accidents" wide />
        </Tiles>
      )}
      {mini('Pee and poop by day', (n) => String(Math.round(n)), days.map((d) => ({ day: d.day, stacks: [{ value: d.pee, color: p.rain }, { value: d.poop, color: p.bark }] })))}

      <Head title="Sleep" sub={status(slept ? c.durationDelta(per(sleep.totalSec), psleep.totalSec / c.pdiv, psleep.sleeps > 0) : 'Not logged')} />
      <Tiles>
        <Stat value={slept ? duration(per(sleep.totalSec)) : '–'} label="Asleep" wide />
        <Stat value={slept ? number(per(sleep.naps)) : '–'} label={sleep.naps === 1 && period === 'day' ? 'Nap' : 'Naps'} />
        <Stat value={slept ? duration(sleep.longestSec) : '–'} label="Longest" wide />
      </Tiles>
      {slept && mini('Night sleep and naps by day', duration, trends.sleep.days.map((d) => ({ day: d.day, stacks: [{ value: d.nightSec, color: p.ink }, { value: d.napSec, color: nap }] })))}

      {care.tummySessions + care.baths + pcare.tummySessions + pcare.baths > 0 && (
        <>
          <Head title="Care" sub={status(null)} />
          <Tiles>
            <Stat value={care.tummySec > 0 ? duration(per(care.tummySec)) : '–'} label="Tummy time" wide />
            {/* A count for the whole period: "0.3 baths a day" reads oddly. */}
            <Stat value={String(care.baths)} label={period === 'day' ? (care.baths === 1 ? 'Bath' : 'Baths') : `Baths this ${period}`} wide />
          </Tiles>
          {care.tummySec > 0 && mini('Tummy time by day', duration, careDays.map((d) => ({ day: d.day, stacks: [{ value: d.tummySec, color: nap }] })))}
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

/** A section heading; Health's has a See all button on the right, a pill like Shortcuts' Edit so it reads as a button. */
function Head({ title, sub, action, onPress }: { title: string; sub?: string; action?: string; onPress?: () => void }) {
  const c = usePalette();
  return (
    <View>
      <Hairline />
      <View style={{ height: 18 }} />
      <SectionHead title={title} sub={sub}>
        {action && onPress && (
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
        )}
      </SectionHead>
    </View>
  );
}

const MINI_HEIGHT = 56;
/**
 * A small chart by day: one stacked bar a day, scaled to the period's busiest day, which the title row names
 * so the bars mean something. A day that has passed with nothing logged keeps a thin stub, so it reads as none
 * rather than not yet; later days stay empty. Each day's bar opens that day.
 */
function MiniBars({ title, fmt, bars, now, openDay }: { title: string; fmt: (v: number) => string; bars: { day: number; stacks: { value: number; color: string }[] }[]; now: number; openDay: (day: number) => void }) {
  const c = usePalette();
  const totals = bars.map((b) => b.stacks.reduce((t, x) => t + x.value, 0));
  const max = Math.max(0, ...totals);
  if (max === 0) return null;
  const gap = bars.length > 20 ? 2 : 6;
  return (
    <View style={{ paddingBottom: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: 6 }}>
        <Text variant="footnote" tone="secondary">
          {title}
        </Text>
        <Text variant="footnote" tone="secondary" figures>
          {`Most ${fmt(max)}`}
        </Text>
      </View>
      <View style={{ height: MINI_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap }}>
        {bars.map((b, i) => {
          const total = totals[i];
          const label = new Date(b.day).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
          return (
            <Pressable
              key={b.day}
              disabled={b.day > now}
              onPress={() => openDay(b.day)}
              accessibilityRole="button"
              accessibilityLabel={`${label}, ${total > 0 ? fmt(total) : 'none'}`}
              accessibilityHint="Opens the day"
              style={({ pressed }) => ({ flex: 1, height: '100%', justifyContent: 'flex-end', opacity: pressed ? 0.5 : 1 })}
            >
              {b.day <= now &&
                (total === 0 ? (
                  <View style={{ height: 2, borderRadius: 1, backgroundColor: c.hairline }} />
                ) : (
                  <View style={{ height: Math.max(3, (total / max) * MINI_HEIGHT), borderRadius: 3, overflow: 'hidden', flexDirection: 'column-reverse' }}>
                    {b.stacks.map((x, k) => (x.value > 0 ? <View key={k} style={{ flex: x.value, backgroundColor: x.color }} /> : null))}
                  </View>
                ))}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Tiles({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 16 }}>{children}</View>;
}

/**
 * A day in the Log: one line of figures (feeds, pee, poop, asleep) like Today's since strip, each against a
 * usual day (the seven days before, up to the same time while the day is still going), so the timeline
 * under it has the room. Today's own counts are on Today; this adds how the day compares. Each figure
 * opens its topic's details.
 */
export function DayStrip({ log, trends, now, onOpen }: { log: readonly Entry[]; trends: Trends; now: number; onOpen: (group: Group) => void }) {
  const p = usePalette();
  const day = trends.interval.start;
  const s = trends.compare.current.summary;
  const sleep = trends.sleep.current.totalSec;
  const usual = useMemo(() => usualDay(log, day, now), [log, day, now]);
  const ongoing = S.contains(trends.interval, now);
  const count = (v: number, u: number | undefined) => (u === undefined ? null : Math.abs(v - u) < 0.5 ? 'Usual' : `${v > u ? '+' : '−'}${number(Math.abs(v - u))}`);
  const sleepNote = usual?.sleepSec == null ? null : Math.abs(sleep - usual.sleepSec) < 600 ? 'Usual' : `${sleep > usual.sleepSec ? '+' : '−'}${duration(Math.abs(sleep - usual.sleepSec))}`;
  return (
    <View style={{ paddingTop: 16, paddingBottom: 16 }}>
      <View style={{ flexDirection: 'row' }}>
        <Figure value={String(s.feeds)} label={s.feeds === 1 ? 'Feed' : 'Feeds'} note={count(s.feeds, usual?.feeds)} onPress={() => onOpen('feeds')} first />
        <Hairline vertical />
        <Figure value={String(s.pee)} label="Pee" color={p.rain} note={count(s.pee, usual?.pee)} onPress={() => onOpen('diapers')} />
        <Hairline vertical />
        <Figure value={String(s.poop)} label="Poop" color={p.bark} note={count(s.poop, usual?.poop)} onPress={() => onOpen('diapers')} />
        <Hairline vertical />
        <Figure value={sleep > 0 ? duration(sleep) : '–'} label="Asleep" note={sleep > 0 ? sleepNote : null} onPress={() => onOpen('sleep')} wide />
      </View>
      <Text variant="footnote" tone="tertiary" style={{ paddingTop: 10 }}>
        {usual
          ? `Against a usual day: the ${USUAL_DAYS} days before${ongoing ? ', up to this time' : ''}. Tap a figure for more.`
          : 'Not enough days logged before this one to say what’s usual. Tap a figure for more.'}
      </Text>
    </View>
  );
}

function Figure({ value, label, color, note, onPress, first, wide }: { value: string; label: string; color?: string; note: string | null; onPress: () => void; first?: boolean; wide?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}${note ? `, ${note}` : ''}`}
      accessibilityHint={`Shows ${label.toLowerCase()} in full`}
      style={({ pressed }) => ({ flex: wide ? 1.4 : 1, gap: 2, paddingLeft: first ? 0 : 12, opacity: pressed ? 0.6 : 1 })}
    >
      <Text size={26} weight={600} figures numberOfLines={1} adjustsFontSizeToFit color={color}>
        {value}
      </Text>
      <Text variant="footnote" tone="secondary" color={color} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="footnote" tone="secondary" figures numberOfLines={1} adjustsFontSizeToFit>
        {note ?? ' '}
      </Text>
    </Pressable>
  );
}
