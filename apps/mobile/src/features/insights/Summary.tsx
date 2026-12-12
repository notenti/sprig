// The top of the Log: Today's sections (Feed, Diaper, Sleep, and Care and Health when there are
// any) for the day, week or month shown, as count tiles. A day shows its totals; a week or month
// shows a day's average over the days so far. Each heading opens that topic's figures and charts.
import { Pressable, View } from 'react-native';
import { duration } from '../../data/format';
import { inGroup, type Group } from '../../data/groups';
import type { Entry } from '../../data/schema';
import { Hairline } from '../../ui/components';
import { Icon, Text, usePalette } from '../../ui/theme';
import { Stat } from '../today/Upcoming';
import { number } from './charts';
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

  return (
    <View>
      <Head title="Feed" sub={status(c.perDayDelta(s.feeds, ps.feeds, ps.feeds > 0))} onPress={() => onOpen('feeds')} />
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

      <Head title="Diaper" sub={status(c.perDayDelta(s.diapers, ps.diapers, ps.diapers > 0))} onPress={() => onOpen('diapers')} />
      <Tiles>
        <Stat value={number(per(s.pee))} label="Pee" color={p.rain} />
        <Stat value={number(per(s.poop))} label="Poop" color={p.bark} />
        <Stat value={number(per(s.diapers))} label={s.diapers === 1 && period === 'day' ? 'Diaper' : 'Diapers'} />
      </Tiles>

      <Head title="Sleep" sub={status(slept ? c.durationDelta(per(sleep.totalSec), psleep.totalSec / c.pdiv, psleep.sleeps > 0) : 'Not logged')} onPress={() => onOpen('sleep')} />
      <Tiles>
        <Stat value={slept ? duration(per(sleep.totalSec)) : '–'} label="Asleep" wide />
        <Stat value={slept ? number(per(sleep.naps)) : '–'} label={sleep.naps === 1 && period === 'day' ? 'Nap' : 'Naps'} />
        <Stat value={slept ? duration(sleep.longestSec) : '–'} label="Longest" wide />
      </Tiles>

      {care.tummySessions + care.baths + pcare.tummySessions + pcare.baths > 0 && (
        <>
          <Head title="Care" sub={status(null)} onPress={() => onOpen('care')} />
          <Tiles>
            <Stat value={care.tummySec > 0 ? duration(per(care.tummySec)) : '–'} label="Tummy time" wide />
            {/* A count for the whole period: "0.3 baths a day" reads oddly. */}
            <Stat value={String(care.baths)} label={period === 'day' ? (care.baths === 1 ? 'Bath' : 'Baths') : `Baths this ${period}`} wide />
          </Tiles>
        </>
      )}

      {health.length > 0 && <Head title="Health" sub={healthLine(health)} onPress={() => onOpen('health')} />}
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

/** A section heading that opens its topic: hairline, title, status line, chevron. */
function Head({ title, sub, onPress }: { title: string; sub?: string; onPress: () => void }) {
  const c = usePalette();
  return (
    <View>
      <Hairline />
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityHint={`Shows ${title.toLowerCase()} in full`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingTop: 16, paddingBottom: 10, opacity: pressed ? 0.6 : 1 })}
      >
        <View style={{ flex: 1, gap: 1 }}>
          <Text variant="title2" weight={700} accessibilityRole="header">
            {title}
          </Text>
          {sub && (
            <Text variant="subheadline" tone="secondary" figures numberOfLines={2}>
              {sub}
            </Text>
          )}
        </View>
        <Icon name="chevron" color={c.tertiary} />
      </Pressable>
    </View>
  );
}

function Tiles({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 16 }}>{children}</View>;
}
