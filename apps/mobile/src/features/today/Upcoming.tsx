// Today's lower half: a sleep or tummy-time timer that's running, what's coming up (the next nap, the next
// dose a medicine allows), and today so far. Everything else is logged from the + sheet.
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { ago, clock, duration, since, time } from '../../data/format';
import { elapsed } from '../../data/model';
import { addDays, startOfDay, type DayCounts } from '../../data/queries';
import type { Entry, EventEntry } from '../../data/schema';
import { lastWake, nextNap, sleepTotals } from '../../data/sleep';
import * as Tracker from '../../data/tracker';
import { nextDoses } from '../../reminders/medicine';
import { tint } from '../../ui/palette';
import { Hairline, LineButton, SectionHeader, tap, useNow } from '../../ui/components';
import { CORNER, Icon, solid, Text, usePalette, type Glyph } from '../../ui/theme';
import { EntryRow, showEntry } from '../EntryRow';

const HOUR = 3600_000;
const WEEK = 7 * 24 * HOUR;

/** A sleep or tummy-time timer that's running: the top of Today, with its clock and one tap to stop it. */
export function RunningTimer({ running }: { running: EventEntry }) {
  const c = usePalette();
  const now = useNow(1000);
  const kind = running.kind as 'sleep' | 'tummyTime';
  const title = `${kind === 'sleep' ? 'Asleep' : 'Tummy time'} since ${time(running.at)}`;
  const seconds = elapsed(running, now);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: CORNER, backgroundColor: tint(c.berry, false) }}>
      <Icon name={kind} role="lead" text="title3" color={c.berry} />
      <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`${title}, ${duration(seconds)}`}>
        <Text variant="footnote" tone="secondary" numberOfLines={1}>
          {title}
        </Text>
        <Text size={30} weight={500} figures color={c.berry} numberOfLines={1}>
          {clock(seconds)}
        </Text>
      </View>
      <LineButton
        look={{ kind: 'solid', color: c.berry }}
        style={{ minHeight: 56, paddingHorizontal: 20 }}
        onPress={() => {
          Tracker.stopTimer(kind, Date.now());
          tap();
        }}
        onLongPress={() => router.push({ pathname: '/event', params: { id: running.id } })}
        accessibilityLabel={kind === 'sleep' ? 'Baby woke up' : 'Stop tummy time'}
        accessibilityHint="Touch and hold to edit the timer"
      >
        <Text variant="body" weight={600} color={solid(c, c.berry).ink}>
          {kind === 'sleep' ? 'Woke up' : 'Stop'}
        </Text>
      </LineButton>
    </View>
  );
}

type Item = {
  key: string;
  glyph: Glyph;
  title: string;
  caption: string;
  button: string;
  label: string;
  hint?: string;
  onPress: () => void;
  onLongPress?: () => void;
};

/**
 * Coming up: the next nap (from the baby's own wake windows), or just how long the baby has been awake while sleep
 * is being logged, and the next dose of each medicine given lately that has a gap set. Hidden when there's nothing.
 */
export function ComingUp({ log, now, sleeping }: { log: Entry[]; now: number; sleeping: boolean }) {
  const c = usePalette();
  const items: Item[] = [];

  if (!sleeping) {
    const nap = nextNap(log, now);
    const sleptLately = log.some((e) => e.kind === 'sleep' && e.at >= now - WEEK);
    if (nap || sleptLately) {
      const woke = lastWake(log);
      const day = startOfDay(now);
      const slept = sleepTotals(log, day, addDays(day, 1), now).totalSec;
      items.push({
        key: 'sleep',
        glyph: 'sleep',
        title: nap ? (nap.to < now ? 'Past the usual nap time' : `Nap around ${time(nap.from)}–${time(nap.to)}`) : 'Sleep',
        caption:
          woke !== null && now - woke < 12 * HOUR ? `Awake ${since(woke, now)}` : slept > 0 ? `Slept ${duration(slept)} today` : 'Not logged today',
        button: 'Asleep',
        label: 'Baby fell asleep',
        hint: 'Starts a sleep timer. Touch and hold to add one from earlier',
        onPress: () => {
          Tracker.startTimer('sleep');
          tap();
        },
        onLongPress: () => router.push({ pathname: '/event', params: { kind: 'sleep' } }),
      });
    }
  }

  // A dose stays here until 6 hours after its next one was allowed, then drops off.
  const doses = nextDoses(log)
    .filter((d) => d.at >= now - 6 * HOUR)
    .sort((a, b) => a.at - b.at);
  for (const d of doses) {
    items.push({
      key: `medicine:${d.name.toLowerCase()}`,
      glyph: 'medicine',
      title: d.name,
      caption: d.at > now ? `Next dose allowed at ${time(d.at)}` : 'Next dose allowed now',
      button: 'Log dose',
      label: `Log a dose of ${d.name}`,
      onPress: () => router.push({ pathname: '/event', params: { kind: 'medicine', name: d.name } }),
    });
  }

  if (!items.length) return null;
  return (
    <View style={{ paddingTop: 24 }}>
      <SectionHeader title="Coming up" glyph="clock" tint={c.ink} />
      {items.map((it, i) => (
        <View key={it.key}>
          {i > 0 && <Hairline inset={36} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 }}>
            <Icon name={it.glyph} role="lead" text="body" color={c.ink} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="body" weight={600} numberOfLines={2}>
                {it.title}
              </Text>
              <Text variant="footnote" tone="secondary" figures numberOfLines={1}>
                {it.caption}
              </Text>
            </View>
            <LineButton
              look={{ kind: 'tinted', colors: [c.moss] }}
              style={{ minHeight: 48, paddingHorizontal: 18 }}
              onPress={it.onPress}
              onLongPress={it.onLongPress}
              accessibilityLabel={it.label}
              accessibilityHint={it.hint}
            >
              <Text variant="subheadline" weight={500}>
                {it.button}
              </Text>
            </LineButton>
          </View>
        </View>
      ))}
      <View style={{ paddingTop: 10 }}>
        <Hairline />
      </View>
    </View>
  );
}

/** Today so far: the day's counts since midnight and its latest few entries, then the whole day in the Log. */
export function SoFar({ log, today, counts, now }: { log: Entry[]; today: Entry[]; counts: DayCounts; now: number }) {
  const c = usePalette();
  const day = startOfDay(now);
  const slept = sleepTotals(log, day, addDays(day, 1), now).totalSec;
  const latest = today.slice(0, 3);
  return (
    <View style={{ paddingTop: 24, gap: 6 }}>
      <SectionHeader
        title="Today so far"
        glyph="list"
        tint={c.ink}
        trailing={
          <Text variant="footnote" tone="secondary">
            since midnight
          </Text>
        }
      />
      <View style={{ flexDirection: 'row', paddingVertical: 12 }}>
        <Stat value={String(counts.feeds)} label={counts.feeds === 1 ? 'feed' : 'feeds'} />
        <Hairline vertical />
        <Stat value={String(counts.pee)} label="pee" glyph="pee" color={c.rain} />
        <Hairline vertical />
        <Stat value={String(counts.poop)} label="poop" glyph="poop" color={c.bark} />
        <Hairline vertical />
        <Stat value={slept > 0 ? duration(slept) : '–'} label="sleep" wide />
      </View>
      {latest.length === 0 ? (
        <Text variant="footnote" tone="secondary" style={{ paddingVertical: 12 }}>
          Nothing logged today yet.
        </Text>
      ) : (
        latest.map((e) => (
          <View key={e.id}>
            <Hairline inset={42} />
            <EntryRow e={e} now={now} open={showEntry} />
          </View>
        ))
      )}
      <Hairline />
      <Pressable
        onPress={() => router.push('/log')}
        accessibilityRole="button"
        accessibilityHint="Opens the log at today"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, opacity: pressed ? 0.6 : 1 })}
      >
        <Text variant="subheadline" weight={500} style={{ flex: 1 }}>
          {today.length > latest.length ? `All ${today.length} from today in the Log` : 'Open the Log'}
        </Text>
        <Icon name="chevron" text="footnote" color={c.tertiary} />
      </Pressable>
    </View>
  );
}

function Stat({ value, label, glyph, color, wide }: { value: string; label: string; glyph?: Glyph; color?: string; wide?: boolean }) {
  return (
    <View style={{ flex: wide ? 1.6 : 1, gap: 2, paddingHorizontal: 12 }} accessible accessibilityLabel={`${value} ${label}`}>
      <Text size={20} weight={500} figures numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {glyph && <Icon name={glyph} text="footnote" color={color} />}
        <Text variant="footnote" tone="secondary">
          {label}
        </Text>
      </View>
    </View>
  );
}

/** The last time of a kind, for the + sheet. */
export const lastCaption = (last: EventEntry | undefined, now: number) => (last ? ago(last.at, now) : 'Not yet');
