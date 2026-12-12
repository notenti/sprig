// Today's lower half: a sleep or tummy-time timer that's running, what's coming up (the next nap, the next
// dose a medicine allows, the household's one-off reminders), and today so far. Everything else is logged from the + sheet.
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { ago, clock, duration, since, time } from '../../data/format';
import { elapsed } from '../../data/model';
import { useReminders } from '../../data/reminders';
import { addDays, startOfDay, type DayCounts } from '../../data/queries';
import type { Entry, EventEntry } from '../../data/schema';
import { lastWake, nextNap, sleepTotals } from '../../data/sleep';
import * as Tracker from '../../data/tracker';
import { medicineGap, nextDoses } from '../../reminders/medicine';
import { Hairline, LineButton, SectionHead, tap, useNow } from '../../ui/components';
import { tint } from '../../ui/palette';
import { Icon, solid, Text, TILE, usePalette, type Glyph } from '../../ui/theme';
import { showEntry } from '../EntryRow';
import { TodayRow } from './TodayRow';

const HOUR = 3600_000;
const WEEK = 7 * 24 * HOUR;

/** A sleep or tummy-time timer that's running: an ink card at the top of Today, with its clock and one tap to stop it. */
export function RunningTimer({ running }: { running: EventEntry }) {
  const c = usePalette();
  const now = useNow(1000);
  const kind = running.kind as 'sleep' | 'tummyTime';
  const title = `${kind === 'sleep' ? 'Asleep' : 'Tummy time'} since ${time(running.at)}`;
  const seconds = elapsed(running, now);
  // At Midnight `solid` is a strong tint, so the card doesn't light the room.
  const card = solid(c, c.ink);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingLeft: 16, paddingRight: 14, borderRadius: 20, backgroundColor: card.fill }}>
      <Icon name={kind} role="lead" text="title3" color={card.ink} />
      <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`${title}, ${duration(seconds)}`}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.ink }} />
          <Text variant="footnote" color={card.ink} style={{ opacity: 0.85 }} numberOfLines={1}>
            {title}
          </Text>
        </View>
        <Text size={30} weight={700} figures color={card.ink} numberOfLines={1}>
          {clock(seconds)}
        </Text>
      </View>
      <Pressable
        onPress={() => {
          Tracker.stopTimer(kind, Date.now());
          tap();
        }}
        onLongPress={() => router.push({ pathname: '/event', params: { id: running.id } })}
        accessibilityRole="button"
        accessibilityLabel={kind === 'sleep' ? 'Baby woke up' : 'Stop tummy time'}
        accessibilityHint="Touch and hold to edit the timer"
        style={({ pressed }) => ({
          minHeight: 48,
          paddingHorizontal: 18,
          borderRadius: 24,
          justifyContent: 'center',
          backgroundColor: c.night ? 'transparent' : c.paper,
          borderWidth: c.night ? 1.5 : 0,
          borderColor: card.ink,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Text variant="body" weight={600} color={c.night ? card.ink : c.ink}>
          {kind === 'sleep' ? 'Woke up' : 'Stop'}
        </Text>
      </Pressable>
    </View>
  );
}

/** A quiet section label, as on the mock-up: small, secondary, with an optional note on the right. */
/** A Today section's heading: its name, a line on where it stands, and an action at the end of the row. */

export function Label({ title, note }: { title: string; note?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 4 }}>
      <Text size={15} weight={600} tone="secondary" accessibilityRole="header">
        {title}
      </Text>
      {note && (
        <Text variant="footnote" tone="secondary">
          {note}
        </Text>
      )}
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
 * is being logged, the next dose of each medicine given lately that has a gap set, and the household's one-off
 * reminders from an hour ago to 12 hours ahead. Hidden when there's nothing.
 */
export function ComingUp({ log, now, sleeping }: { log: Entry[]; now: number; sleeping: boolean }) {
  const c = usePalette();
  const reminders = useReminders();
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
        title: nap ? (nap.to < now ? 'Past the usual nap time' : `Nap around ${time(nap.from)}`) : 'Sleep',
        caption:
          woke !== null && now - woke < 12 * HOUR
            ? `Awake ${since(woke, now)}${nap ? ' · from recent wake windows' : ''}`
            : slept > 0
              ? `Slept ${duration(slept)} today`
              : 'Not logged today',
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
    const gap = medicineGap(d.name) ?? 0;
    items.push({
      key: `medicine:${d.name.toLowerCase()}`,
      glyph: 'medicine',
      title: d.at > now ? `${d.name} from ${time(d.at)}` : `${d.name} allowed now`,
      caption: `Last dose ${time(d.at - gap * HOUR)} · ${gap}h apart`,
      button: 'Gave it',
      label: `Log a dose of ${d.name}`,
      hint: 'Opens the medicine at its last dose',
      onPress: () => router.push({ pathname: '/event', params: { kind: 'medicine', name: d.name } }),
    });
  }

  // A one-off reminder, set on either phone, until it's done or an hour after it went off.
  for (const r of reminders.filter((x) => x.at >= now - HOUR && x.at <= now + 12 * HOUR)) {
    const title = r.title || 'Reminder';
    items.push({
      key: `reminder:${r.id}`,
      glyph: 'bell',
      title,
      caption: r.at > now ? `Reminder at ${time(r.at)}` : `Reminder went off ${ago(r.at, now)}`,
      button: 'Done',
      label: `${title} done`,
      hint: r.at > now ? "Removes the reminder from every phone, so it won't go off" : 'Removes the reminder from every phone',
      onPress: () => {
        Tracker.removeReminder(r.id);
        tap();
      },
    });
  }

  if (!items.length) return null;
  return (
    <View>
      <Hairline />
      <View style={{ height: 18 }} />
      <SectionHead title="Coming up" />
      {items.map((it, i) => (
        <View key={it.key}>
          {i > 0 && <Hairline />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 }}>
            <Icon name={it.glyph} role="lead" text="title3" color={c.ink} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="body" weight={600} numberOfLines={2}>
                {it.title}
              </Text>
              <Text variant="footnote" tone="secondary" figures numberOfLines={1}>
                {it.caption}
              </Text>
            </View>
            <LineButton
              style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22 }}
              onPress={it.onPress}
              onLongPress={it.onLongPress}
              accessibilityLabel={it.label}
              accessibilityHint={it.hint}
            >
              <Text variant="subheadline" weight={600} color={c.ink}>
                {it.button}
              </Text>
            </LineButton>
          </View>
        </View>
      ))}
      <View style={{ height: 10 }} />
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
    <View style={{ gap: 6 }}>
      <Hairline />
      <View style={{ height: 12 }} />
      <SectionHead title="Today so far" sub="Since midnight" />
      <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 6 }}>
        <Stat value={String(counts.feeds)} label={counts.feeds === 1 ? 'Feed' : 'Feeds'} />
        <Stat value={String(counts.pee)} label="Pee" color={c.rain} />
        <Stat value={String(counts.poop)} label="Poop" color={c.bark} />
        <Stat value={slept > 0 ? duration(slept) : '–'} label="Sleep" wide />
      </View>
      {latest.length === 0 ? (
        <Text variant="footnote" tone="secondary" style={{ paddingVertical: 12 }}>
          Nothing logged today yet.
        </Text>
      ) : (
        latest.map((e, i) => (
          <View key={e.id}>
            {i > 0 && <Hairline />}
            <TodayRow e={e} now={now} open={showEntry} />
          </View>
        ))
      )}
      <Pressable
        onPress={() => router.push('/log')}
        accessibilityRole="button"
        accessibilityHint="Opens the log at today"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, opacity: pressed ? 0.6 : 1 })}
      >
        <Text variant="subheadline" weight={600} color={c.ink}>
          Whole day in the Log
        </Text>
        <Icon name="chevron" text="footnote" color={c.ink} />
      </Pressable>
    </View>
  );
}

/** A day's count as a tile, like the feed block's: tinted in its color (pee, poop), else a quiet wash. */
function Stat({ value, label, color, wide }: { value: string; label: string; color?: string; wide?: boolean }) {
  const c = usePalette();
  return (
    <View
      style={{ flex: wide ? 1.5 : 1, minHeight: 76, borderRadius: TILE, padding: 12, justifyContent: 'space-between', backgroundColor: color ? tint(color) : c.wash }}
      accessible
      accessibilityLabel={`${value} ${label.toLowerCase()}`}
    >
      <Text variant="footnote" weight={600} color={color ?? c.secondary} numberOfLines={1}>
        {label}
      </Text>
      <Text size={28} weight={600} color={color ?? c.ink} figures numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

/** The last time of a kind, for the + sheet. */
export const lastCaption = (last: EventEntry | undefined, now: number) => (last ? ago(last.at, now) : 'Not yet');
