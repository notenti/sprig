// Today's lower half: a sleep or tummy-time timer that's running, To do (medicine doses, checked off once given,
// the household's one-off reminders and the next well-child checkup), and today so far. Everything else is logged from the + sheet.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { ago, duration, time, timeOnDay } from '../../data/format';
import { elapsed } from '../../data/model';
import { findMedicine, lastDoseOf, useMedicines } from '../../data/medicines';
import { useBabies } from '../../data/babies';
import { useReminders } from '../../data/reminders';
import { dueWellVisit } from '../../data/wellVisits';
import { addDays, lastEvent, startOfDay, type DayCounts } from '../../data/queries';
import type { Entry, EventEntry, EventKind } from '../../data/schema';
import { questionsCaption } from '../../data/questions';
import { sleepTotals } from '../../data/sleep';
import * as Tracker from '../../data/tracker';
import { dueCaption, medicineGap, nextDoses, scheduledMedicines } from '../../reminders/medicine';
import { Hairline, LineButton, SectionHead, success, tap, useNow } from '../../ui/components';
import { tint } from '../../ui/palette';
import { Icon, solid, Text, TILE, usePalette, type Glyph } from '../../ui/theme';
import { TimerFace } from './TimerFace';
import { TimerUnfold } from './Unfolds';
import { Roll, Unfold, useHold } from '../../ui/unfold';
import { showEntry } from '../EntryRow';
import { TodayRow } from './TodayRow';

const HOUR = 3600_000;

/** A sleep or tummy-time timer that's running: an ink card at the top of Today, with its clock and one tap to stop it.
 * Touch and hold it to change it as it happens: the card unfolds in place (when it started, and how the sleep is going
 * and where), and Woke up rolls to Done, which folds it back. */
export function RunningTimer({ running, ended = false, onEnd }: { running: EventEntry; ended?: boolean; onEnd?: () => void }) {
  const c = usePalette();
  const now = useNow(1000);
  const [open, setOpen] = useState(false);
  // Just ended (Today keeps it a beat, then folds it away): its half folds first.
  if (ended && open) setOpen(false);
  const kind = running.kind as 'sleep' | 'tummyTime';
  const title = ended
    ? `${kind === 'sleep' ? 'Slept' : 'Tummy time'} from ${time(running.at)}`
    : `${kind === 'sleep' ? 'Asleep' : 'Tummy time'} since ${time(running.at)}`;
  const seconds = elapsed(running, now);
  // At Midnight `solid` is a strong tint, so the card doesn't light the room.
  const card = solid(c, c.ink);
  const [pressed, setPressed] = useState(false);
  const hold = useHold(() => !ended && setOpen((o) => !o), { charging: !open && !ended, onPressIn: () => setPressed(true), onPressOut: () => setPressed(false) });
  const stop = kind === 'sleep' ? 'Woke up' : 'Stop';
  return (
    <View style={{ borderRadius: TILE, backgroundColor: card.fill, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 }}>
        <Pressable
          {...hold}
          accessible
          accessibilityLabel={`${title}, ${duration(seconds)}`}
          accessibilityHint={open ? 'Touch and hold to fold it away' : 'Touch and hold to change it'}
          accessibilityState={{ expanded: open }}
          accessibilityActions={[{ name: 'longpress', label: open ? 'Fold it away' : 'Change it' }]}
          onAccessibilityAction={() => setOpen((o) => !o)}
          style={{ flex: 1 }}
        >
          <TimerFace glyph={kind} title={title} seconds={seconds} ink={card.ink} />
        </Pressable>
        <Pressable
          onPress={() => {
            if (ended) return;
            if (open) {
              // Done: everything in the half saved as it was changed.
              success();
              return setOpen(false);
            }
            // Saved now; the card stays a beat to say how long, then folds away (Today, FoldAway).
            onEnd?.();
            Tracker.stopTimer(kind, Date.now());
            success();
          }}
          {...hold}
          accessibilityRole="button"
          accessibilityLabel={ended ? `${title}, ${duration(seconds)}` : open ? 'Done' : kind === 'sleep' ? 'Baby woke up' : 'Stop tummy time'}
          accessibilityHint={open ? 'Folds it away. Changes are already saved' : 'Touch and hold to change it'}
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
          <Roll
            index={ended ? 2 : open ? 1 : 0}
            items={[
              ...[stop, 'Done'].map((w) => (
                <Text key={w} variant="body" weight={600} color={c.night ? card.ink : c.ink}>
                  {w}
                </Text>
              )),
              // How long it was, once it has ended.
              <View key="ended" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon name="check" role="lead" text="body" color={c.night ? card.ink : c.ink} />
                <Text variant="body" weight={600} figures color={c.night ? card.ink : c.ink}>
                  {duration(seconds)}
                </Text>
              </View>,
            ]}
          />
        </Pressable>
      </View>
      <Unfold open={open} pressed={pressed}>
        <TimerUnfold running={running} surface={card} />
      </Unfold>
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
  /** Checked off: no action, listed after what's still to do, and the row opens what took care of it. */
  done?: boolean;
  button?: string;
  label: string;
  hint?: string;
  onPress: () => void;
  onLongPress?: () => void;
  at: number;
};

/** A medicine given about once a day reads by the day ("Not yet today"); a shorter gap reads by the clock. */
const DAILY_GAP = 20;
/** How long a dose given from To do can be taken back with Undo. */
const UNDO_MS = 8000;

/** An item's glyph in a round badge on wash, like Today so far's rows; a faded check once it's done. */
function Badge({ glyph, done }: { glyph: Glyph; done?: boolean }) {
  const c = usePalette();
  return (
    <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.wash }}>
      <Icon name={done ? 'check' : glyph} role="lead" text="body" color={done ? c.tertiary : c.ink} />
    </View>
  );
}

/**
 * To do: the day's jobs, each with its one action, checked off once done: each medicine on a schedule (due, late, or
 * given with the next time), each given as needed lately that has a gap set, and the household's one-off reminders
 * from an hour ago to 12 hours ahead. Hidden when there's nothing. A dose
 * given on either phone checks its medicine off (a daily one until midnight, others until the next dose is allowed),
 * so nobody gives it twice. Gave it logs the medicine's usual dose at once, with Undo for a few seconds; touch and
 * hold it for another time or dose.
 * (Sleep isn't here: it starts from the + sheet or a shortcut, and how long the baby's been awake is in Since last.)
 */
export function ToDo({ log, now }: { log: Entry[]; now: number }) {
  const c = usePalette();
  const reminders = useReminders();
  const { birth } = useBabies().current;
  useMedicines(); // Their hours between doses decide what's here.
  // The dose just logged here, which its row can take back for a few seconds.
  const [given, setGiven] = useState<{ key: string; id: string } | null>(null);
  useEffect(() => {
    if (!given) return;
    const t = setTimeout(() => setGiven(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [given]);
  const items: Item[] = [];
  const today = startOfDay(now);

  for (const d of nextDoses(log)) {
    const gap = medicineGap(d.name) ?? 0;
    const last = d.last.at;
    const allowed = d.at <= now;
    const base = { key: `medicine:${d.name.toLowerCase()}`, title: d.name, at: d.at };
    const give = (caption: string) =>
      items.push({
        ...base,
        glyph: 'medicine',
        caption,
        button: 'Gave it',
        label: `Gave ${d.name}`,
        hint: 'Logs a dose now. Touch and hold for another time or dose',
        onPress: () => {
          const m = findMedicine(d.name);
          const id = Tracker.giveDose({ name: m?.name ?? d.name, dose: m?.dose ?? d.last.dose });
          success();
          setGiven({ key: base.key, id });
        },
        onLongPress: () => router.push({ pathname: '/event', params: { kind: 'medicine', name: d.name } }),
      });
    const justGiven = given?.key === base.key && given.id === d.last.id ? given : null;
    const markGiven = (caption: string) =>
      items.push({
        ...base,
        glyph: 'medicine',
        done: true,
        caption,
        label: justGiven ? `Undo ${d.name}` : `${d.name}, ${caption}`,
        hint: justGiven ? 'Takes back the dose just logged' : 'Opens the dose',
        ...(justGiven && { button: 'Undo' }),
        onPress: () => {
          if (!justGiven) return showEntry(d.last);
          Tracker.remove(justGiven.id);
          setGiven(null);
          tap();
        },
      });

    if (gap >= DAILY_GAP) {
      // By the day: checked off from the dose until midnight, then "Not yet today" until the day after; then it drops off.
      if (last >= today) markGiven(`Given at ${time(last)} · again tomorrow`);
      else if (last >= addDays(today, -1)) give(allowed ? `Not yet today · last ${time(last)}` : `Not yet today · okay after ${time(d.at)}`);
    } else if (!allowed) {
      // By the clock: checked off until the next dose is allowed, then it can be given until 6 hours past that.
      markGiven(`Given at ${time(last)} · again after ${time(d.at)}`);
    } else if (d.at >= now - 6 * HOUR) {
      give(`Okay to give now · last ${time(last)}`);
    }
  }

  // On a schedule: the dose to give, or the one just given with when the next is due. A course that hasn't started
  // shows from 2 hours before its first dose, as a dose due does.
  for (const { medicine: m, state } of scheduledMedicines(log, now)) {
    if (state.kind === 'starts' && state.due > now + 2 * HOUR) continue;
    const key = `medicine:${m.name.toLowerCase()}`;
    const caption = dueCaption(state, now);
    const last = lastDoseOf(log, m.name);
    if (state.kind === 'given' && last) {
      const justGiven = given?.key === key && given.id === last.id ? given : null;
      items.push({
        key,
        glyph: 'medicine',
        title: m.name,
        caption,
        done: true,
        label: justGiven ? `Undo ${m.name}` : `${m.name}, ${caption}`,
        hint: justGiven ? 'Takes back the dose just logged' : 'Opens the dose',
        ...(justGiven && { button: 'Undo' }),
        onPress: () => {
          if (!justGiven) return showEntry(last);
          Tracker.remove(justGiven.id);
          setGiven(null);
          tap();
        },
        at: state.next ?? state.at,
      });
    } else {
      items.push({
        key,
        glyph: 'medicine',
        title: m.name,
        caption,
        button: 'Gave it',
        label: `Gave ${m.name}`,
        hint: 'Logs a dose now. Touch and hold for another time or dose',
        onPress: () => {
          const id = Tracker.giveDose({ name: m.name, dose: m.dose });
          success();
          setGiven({ key, id });
        },
        onLongPress: () => router.push({ pathname: '/event', params: { kind: 'medicine', name: m.name } }),
        at: state.kind === 'given' ? state.at : state.due,
      });
    }
  }
  // A one-off reminder, set on either phone, until it's done or an hour after it went off.
  for (const r of reminders.filter((x) => x.at >= now - HOUR && x.at <= now + 12 * HOUR)) {
    const title = r.title || 'Reminder';
    items.push({
      key: `reminder:${r.id}`,
      glyph: 'bell',
      title,
      caption: r.at > now ? `At ${timeOnDay(r.at, now)}` : `Went off ${ago(r.at, now)}`,
      button: 'Done',
      label: `${title} done`,
      hint: r.at > now ? "Removes the reminder from every phone, so it won't go off" : 'Removes the reminder from every phone',
      onPress: () => {
        Tracker.removeReminder(r.id);
        tap();
      },
      at: r.at,
    });
  }

  // The next well-child checkup, from a week before its age until a well visit is logged (from here or + › Growth).
  const visit = dueWellVisit(log, birth, now);
  if (visit) {
    const day = new Date(visit.at).toLocaleDateString([], { month: 'short', day: 'numeric' });
    items.push({
      key: `visit:${visit.name}`,
      glyph: 'growth',
      title: visit.name,
      caption: visit.at >= today ? `Around ${day}, by age` : `Was around ${day}, by age`,
      button: 'Log visit',
      label: `Log the ${visit.name}`,
      hint: 'Opens growth, marked as a well visit, for what was measured',
      onPress: () => router.push({ pathname: '/event', params: { kind: 'growth', visit: '1' } }),
      at: visit.at,
    });
  }

  // What's still to do first, soonest first; what's checked off after it.
  items.sort((a, b) => Number(!!a.done) - Number(!!b.done) || a.at - b.at);

  if (!items.length) return null;
  return (
    <View>
      <Hairline />
      <View style={{ height: 18 }} />
      <SectionHead title="To do" />
      {items.map((it, i) => {
        const body = (
          <>
            <Badge glyph={it.glyph} done={it.done} />
            <View style={{ flex: 1, gap: 2 }}>
              {/* Done: the name is struck and faded so what's left stands out; the caption stays
                  readable, since when it was given is what you come looking for. */}
              <Text
                variant="subheadline"
                weight={600}
                tone={it.done ? 'tertiary' : 'ink'}
                figures
                numberOfLines={1}
                style={it.done && { textDecorationLine: 'line-through' }}
              >
                {it.title}
              </Text>
              <Text variant="footnote" tone="secondary" figures numberOfLines={1}>
                {it.caption}
              </Text>
            </View>
          </>
        );
        return (
          <View key={it.key}>
            {i > 0 && <Hairline />}
            {it.button ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11 }}>
                {body}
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
            ) : (
              // Checked off: no action; the row opens what took care of it.
              <Pressable
                onPress={it.onPress}
                accessibilityRole="button"
                accessibilityLabel={it.label}
                accessibilityHint={it.hint}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11, opacity: pressed ? 0.6 : 1 })}
              >
                {body}
              </Pressable>
            )}
          </View>
        );
      })}
      <View style={{ height: 10 }} />
    </View>
  );
}

/** Today so far: the day's counts since midnight and its latest few entries, then the whole day in the Log. */
export function SoFar({ log, today, counts, now, potty }: { log: Entry[]; today: Entry[]; counts: DayCounts; now: number; potty: boolean }) {
  const c = usePalette();
  const day = startOfDay(now);
  const slept = sleepTotals(log, day, addDays(day, 1), now).totalSec;
  // What the baby did today: a question for the doctor is in its own list (+ › Ask the doctor), not here.
  const latest = today.filter((e) => e.kind !== 'question').slice(0, 3);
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
      {/* While potty training (or on a day with a potty entry): how the trips went. Pee and Poop above count them too. */}
      {potty && (
        <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 6 }}>
          <Stat value={String(counts.inPotty)} label="In the potty" color={c.iris} />
          <Stat value={String(counts.accidents)} label={counts.accidents === 1 ? 'Accident' : 'Accidents'} />
        </View>
      )}
      {latest.length === 0 ? (
        <Text variant="footnote" tone="secondary" style={{ paddingVertical: 12 }}>
          Nothing logged yet today.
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
        accessibilityHint="Opens History at today"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, opacity: pressed ? 0.6 : 1 })}
      >
        <Text variant="subheadline" weight={600} color={c.ink}>
          Whole day in History
        </Text>
        <Icon name="chevron" text="footnote" color={c.ink} />
      </Pressable>
    </View>
  );
}

/** A day's count as a tile, like the feed block's: tinted in its color (pee, poop), else a quiet wash. */
export function Stat({ value, label, color, wide }: { value: string; label: string; color?: string; wide?: boolean }) {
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

/** A + sheet item's or shortcut's line: when it was last logged, or for Ask the doctor how many are still to ask. */
export const kindCaption = (log: readonly Entry[], kind: EventKind, now: number) =>
  kind === 'question' ? questionsCaption(log) : lastCaption(lastEvent(log as Entry[], kind), now);
