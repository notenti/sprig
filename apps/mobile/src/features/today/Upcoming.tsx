// Today's lower half: a sleep or tummy-time timer that's running, To do (medicine doses, checked off once given,
// the household's one-off reminders and the next well-child checkup), and today so far. Everything else is logged from the + sheet.
import { router } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Press } from '../../ui/press';
import { ago, duration, time, timeOnDay } from '../../data/format';
import { elapsed } from '../../data/model';
import { findMedicine, lastDoseOf, useMedicines } from '../../data/medicines';
import { pickForNow, shortNames, useBabies, type Baby } from '../../data/babies';
import { forBaby, useBabiesEntries } from '../../data/log';
import { babyTitle } from '../babies/BabySwitcher';
import { BabyMark } from '../babies/BabyMark';
import { useReminders } from '../../data/reminders';
import { hasDoctor, useDoctor } from '../../data/doctor';
import { useSettings } from '../../data/settings';
import { dueWellVisit } from '../../data/wellVisits';
import { addDays, lastEvent, lastOther, startOfDay, type CountedView, type DayCounts } from '../../data/queries';
import type { Entry, EventEntry, EventKind } from '../../data/schema';
import { questionsCaption } from '../../data/questions';
import { nameOf, type ShortcutKind } from '../../data/shortcuts';
import { sleepTotals } from '../../data/sleep';
import * as Tracker from '../../data/tracker';
import { dueCaption, medicineGap, nextDoses, scheduledMedicines } from '../../reminders/medicine';
import { Hairline, LineButton, SectionHead, useNow } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { tint } from '../../ui/palette';
import { Icon, solid, Text, TILE, usePalette, useReduceMotion, type Glyph, SPACE, PILL, PANEL } from '../../ui/theme';
import { TimerFace } from './TimerFace';
import { CountdownRing, useCountdown, UNDO_MS } from '../../ui/countdown';
import { Rolling } from '../../ui/rolling';
import { Arrive, ROW_LAYOUT, useArrivals } from '../../ui/arrive';
import { PRESS_SCALE, SPRINGS } from '../../ui/physics';
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { TimerUnfold } from './Unfolds';
import { Roll, Unfold, useHold } from '../../ui/unfold';
import { showEntry } from '../EntryRow';
import { TodayRow } from './TodayRow';
import { useOpenRows } from '../OpenRow';

const HOUR = 3600_000;
/** How long a sleep ended by a feed, a diaper or tummy time (or set going again) can be taken back with Undo on its card. */
export const WOKE_UNDO_MS = UNDO_MS;
/** How long after Undo goes away its button ignores a tap, so one aimed at Undo doesn't land on Woke up. */
const UNDO_GRACE_MS = 1000;

/** A sleep or tummy-time timer that's running: an ink card at the top of Today, with its clock and one tap to stop it.
 * Touch and hold it to change it as it happens: the card unfolds in place (when it started, and how the sleep is going
 * and where), and Woke up rolls to Done, which folds it back. A sleep ended by a feed or a diaper (Tracker.wake) stays
 * ended for a few seconds with Undo (`onUndo`), which sets it running again. A sleep set going again from Today so far
 * (Tracker.resumeSleep) runs with Undo for those seconds instead of Woke up, which ends it where it had. */
export function RunningTimer({
  running,
  ended = false,
  onEnd,
  onUndo,
}: {
  running: EventEntry;
  ended?: boolean;
  onEnd?: () => void;
  onUndo?: () => void;
}) {
  const c = usePalette();
  const now = useNow(1000);
  const [open, setOpen] = useState(false);
  // Just ended (Today keeps it a beat, then folds it away): its half folds first.
  if (ended && open) setOpen(false);
  const kind = running.kind as 'sleep' | 'tummyTime' | 'pump';
  const name = kind === 'sleep' ? 'Asleep' : kind === 'pump' ? 'Pumping' : 'Tummy time';
  const title = ended
    ? `${kind === 'sleep' ? 'Slept' : kind === 'pump' ? 'Pumped' : 'Tummy time'} from ${time(running.at)}`
    : `${name} since ${time(running.at)}`;
  const seconds = elapsed(running, now);
  // At Midnight `solid` is a strong tint, so the card doesn't light the room.
  const card = solid(c, c.ink);
  const [pressed, setPressed] = useState(false);
  const hold = useHold(() => !ended && !onUndo && setOpen((o) => !o), {
    charging: !open && !ended && !onUndo,
    onPressIn: () => setPressed(true),
    onPressOut: () => setPressed(false),
  });
  const stop = kind === 'sleep' ? 'Woke up' : kind === 'pump' ? 'Done' : 'Stop';
  const reduce = useReduceMotion();
  const undoLeft = useCountdown(WOKE_UNDO_MS, !!onUndo);
  // The button's middle word: Undo while it's offered, Done while the card is open. It keeps the last of them as it
  // rolls away, so Undo never turns into Done on its way out.
  const [middle, setMiddle] = useState<'undo' | 'done'>(onUndo ? 'undo' : 'done');
  const wanted = onUndo ? 'undo' : open ? 'done' : middle;
  if (wanted !== middle) setMiddle(wanted);
  // Undo and Woke up share the button: a tap meant for Undo that lands just after it went away mustn't end the sleep.
  const undoGoneAt = useRef(0);
  const hadUndo = useRef(!!onUndo);
  useEffect(() => {
    if (hadUndo.current && !onUndo) undoGoneAt.current = Date.now();
    hadUndo.current = !!onUndo;
  }, [onUndo]);
  return (
    <View style={{ borderRadius: PANEL, backgroundColor: card.fill, overflow: 'hidden' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.inset,
          paddingVertical: SPACE.inset,
          paddingHorizontal: SPACE.group,
        }}
      >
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
        <Press
          give="fade"
          dim={0.8}
          onPress={() => {
            if (onUndo) {
              haptic.undo();
              return onUndo();
            }
            if (ended || Date.now() - undoGoneAt.current < UNDO_GRACE_MS) return;
            if (open) {
              // Done: everything in the half saved as it was changed.
              haptic.act();
              return setOpen(false);
            }
            // Pumping ends in its sheet: how much, from each side, ending now (Save stops it).
            if (kind === 'pump') {
              haptic.act();
              return router.push({ pathname: '/event', params: { id: running.id } });
            }
            // Saved now; the card stays a beat to say how long, then folds away (Today, FoldAway).
            onEnd?.();
            Tracker.stopTimer(kind, Date.now());
            haptic.logged();
          }}
          {...hold}
          accessibilityRole="button"
          accessibilityLabel={
            onUndo
              ? `${title}, ${duration(seconds)}. Undo`
              : ended
                ? `${title}, ${duration(seconds)}`
                : open
                  ? 'Done'
                  : kind === 'sleep'
                    ? 'Baby woke up'
                    : kind === 'pump'
                      ? 'Done pumping'
                      : 'Stop tummy time'
          }
          accessibilityHint={
            onUndo
              ? ended
                ? 'Baby is still asleep: the sleep keeps going'
                : 'The sleep ends where it had'
              : open
                ? 'Folds it away. Changes are already saved'
                : 'Touch and hold to change it'
          }
          style={{
            minHeight: 48,
            paddingHorizontal: SPACE.screen,
            borderRadius: PILL,
            justifyContent: 'center',
            backgroundColor: c.night ? 'transparent' : c.paper,
            borderWidth: c.night ? 1.5 : 0,
            borderColor: card.ink,
          }}
        >
          <Roll
            index={onUndo ? 1 : ended ? 2 : open ? 1 : 0}
            items={[
              <Text key="stop" variant="body" weight={600} color={c.night ? card.ink : c.ink}>
                {stop}
              </Text>,
              middle === 'undo' ? (
                // Undo, with a ring unwinding over the seconds it's there for.
                <View key="undo" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
                  {!reduce && <CountdownRing left={undoLeft} ink={c.night ? card.ink : c.ink} track={c.hairline} />}
                  <Text variant="body" weight={600} color={c.night ? card.ink : c.ink}>
                    Undo
                  </Text>
                </View>
              ) : (
                <Text key="done" variant="body" weight={600} color={c.night ? card.ink : c.ink}>
                  Done
                </Text>
              ),
              // How long it was, once it has ended.
              <View key="ended" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
                <Icon name="check" role="lead" text="body" color={c.night ? card.ink : c.ink} />
                <Text variant="body" weight={600} figures color={c.night ? card.ink : c.ink}>
                  {duration(seconds)}
                </Text>
              </View>,
            ]}
          />
        </Press>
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
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        marginBottom: SPACE.part,
      }}
    >
      <Text variant="subheadline" weight={600} tone="secondary" accessibilityRole="header">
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
  /** The button goes away by itself (Undo): a ring shows it running out. */
  ring?: boolean;
  label: string;
  hint?: string;
  onPress: () => void;
  onLongPress?: () => void;
  at: number;
  /** With twins together: whose it is, shown as their mark beside the title. */
  baby?: Baby;
  letters?: string;
};

/** A medicine given about once a day reads by the day ("Not yet today"); a shorter gap reads by the clock. */
const DAILY_GAP = 20;
/** How long a dose given from To do can be taken back with Undo. */

/** An item's glyph in a round badge on wash, like Today so far's rows; a faded check once it's done. */
function Badge({ glyph, done }: { glyph: Glyph; done?: boolean }) {
  const c = usePalette();
  return (
    <View
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.wash,
      }}
    >
      {/* Given: the glyph rolls up and out, and the check rolls up in its place. */}
      <Roll
        index={done ? 1 : 0}
        items={[
          <Icon key="glyph" name={glyph} role="lead" text="body" color={c.ink} />,
          <Icon key="check" name="check" role="lead" text="body" color={c.tertiary} />,
        ]}
      />
    </View>
  );
}

/**
 * A done item's name, struck through. Checked off here, the line draws across it from the left as the check rolls in;
 * taken back, it draws back. Already done when Today opens, it's simply there.
 */
function Struck({ done, children }: { done: boolean; children: ReactNode }) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const drawn = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    drawn.set(reduce ? (done ? 1 : 0) : withSpring(done ? 1 : 0, SPRINGS.row));
  }, [done, reduce, drawn]);
  const line = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0, drawn.value) }] }));
  return (
    <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
      {children}
      <Reanimated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            top: '52%',
            height: 1.5,
            borderRadius: 1,
            backgroundColor: c.tertiary,
            transformOrigin: 'left center',
          },
          line,
        ]}
      />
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
export function ToDo({ log, now, babies }: { log: Entry[]; now: number; babies?: Baby[] }) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const reminders = useReminders();
  const { current } = useBabies();
  const twins = babies && babies.length > 1 ? babies : null;
  const logs = useBabiesEntries(twins ? twins.map((b) => b.id) : []);
  const short = twins ? shortNames(twins, babyTitle) : [];
  useMedicines(); // Their hours between doses decide what's here.
  const { setupUntil } = useSettings();
  const doctor = useDoctor();
  // The dose just logged here, which its row can take back for a few seconds.
  const [given, setGiven] = useState<{ key: string; id: string } | null>(null);
  useEffect(() => {
    if (!given) return;
    const t = setTimeout(() => setGiven(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [given]);
  const givenLeft = useCountdown(UNDO_MS, !!given);
  const items: Item[] = [];
  const today = startOfDay(now);

  // Each baby's own: their medicines and their next checkup. With twins together, every row carries the baby's mark
  // and name, and its buttons write to (and its editors open for) that baby.
  const forEach: { baby: Baby; log: Entry[]; name?: string; letters?: string }[] = twins
    ? twins.map((b, i) => ({ baby: b, log: logs[i], name: babyTitle(b, i), letters: short[i].slice(0, 2) }))
    : [{ baby: current, log }];
  for (const { baby, log, name, letters } of forEach) {
    const pre = twins ? `${baby.id ?? 'first'}:` : '';
    const birth = baby.birth;
    const act = <T,>(fn: () => T) => forBaby(baby.id, fn);
    // An editor opened from here is for this baby, until Today is back (`endPickFor`).
    const go = (fn: () => void) => {
      if (twins) pickForNow(baby.id);
      fn();
    };
    const add = (it: Item) => items.push(twins && name ? { ...it, baby, letters, label: `${it.label}, ${name}` } : it);
    forBaby(baby.id, () => {
      for (const d of nextDoses(log)) {
        const gap = medicineGap(d.name) ?? 0;
        const last = d.last.at;
        const allowed = d.at <= now;
        const base = { key: `${pre}medicine:${d.name.toLowerCase()}`, title: d.name, at: d.at };
        const give = (caption: string) =>
          add({
            ...base,
            glyph: 'medicine',
            caption,
            button: 'Gave it',
            label: `Gave ${d.name}`,
            hint: 'Logs a dose now. Touch and hold for another time or dose',
            onPress: () => {
              const id = act(() => {
                const m = findMedicine(d.name);
                return Tracker.giveDose({ name: m?.name ?? d.name, dose: m?.dose ?? d.last.dose });
              });
              haptic.logged();
              setGiven({ key: base.key, id });
            },
            onLongPress: () =>
              go(() => router.push({ pathname: '/event', params: { kind: 'medicine', name: d.name } })),
          });
        const justGiven = given?.key === base.key && given.id === d.last.id ? given : null;
        const markGiven = (caption: string) =>
          add({
            ...base,
            glyph: 'medicine',
            done: true,
            caption,
            label: justGiven ? `Undo ${d.name}` : `${d.name}, ${caption}`,
            hint: justGiven ? 'Takes back the dose just logged' : 'Opens the dose',
            ...(justGiven && { button: 'Undo', ring: true }),
            onPress: () => {
              if (!justGiven) return go(() => showEntry(d.last));
              act(() => Tracker.remove(justGiven.id));
              setGiven(null);
              haptic.undo();
            },
          });

        if (gap >= DAILY_GAP) {
          // By the day: checked off from the dose until midnight, then "Not yet today" until the day after; then it drops off.
          if (last >= today) markGiven(`Given at ${time(last)}, again tomorrow`);
          else if (last >= addDays(today, -1))
            give(allowed ? `Not yet today, last ${time(last)}` : `Not yet today, okay after ${time(d.at)}`);
        } else if (!allowed) {
          // By the clock: checked off until the next dose is allowed, then it can be given until 6 hours past that.
          markGiven(`Given at ${time(last)}, again after ${time(d.at)}`);
        } else if (d.at >= now - 6 * HOUR) {
          give(`Okay to give now, last ${time(last)}`);
        }
      }

      // On a schedule: the dose to give, or the one just given with when the next is due. A course that hasn't started
      // shows from 2 hours before its first dose, as a dose due does.
      for (const { medicine: m, state } of scheduledMedicines(log, now)) {
        if (state.kind === 'starts' && state.due > now + 2 * HOUR) continue;
        const key = `${pre}medicine:${m.name.toLowerCase()}`;
        const caption = dueCaption(state, now);
        const last = lastDoseOf(log, m.name);
        if (state.kind === 'given' && last) {
          const justGiven = given?.key === key && given.id === last.id ? given : null;
          add({
            key,
            glyph: 'medicine',
            title: m.name,
            caption,
            done: true,
            label: justGiven ? `Undo ${m.name}` : `${m.name}, ${caption}`,
            hint: justGiven ? 'Takes back the dose just logged' : 'Opens the dose',
            ...(justGiven && { button: 'Undo', ring: true }),
            onPress: () => {
              if (!justGiven) return go(() => showEntry(last));
              act(() => Tracker.remove(justGiven.id));
              setGiven(null);
              haptic.undo();
            },
            at: state.next ?? state.at,
          });
        } else {
          add({
            key,
            glyph: 'medicine',
            title: m.name,
            caption,
            button: 'Gave it',
            label: `Gave ${m.name}`,
            hint: 'Logs a dose now. Touch and hold for another time or dose',
            onPress: () => {
              const id = act(() => Tracker.giveDose({ name: m.name, dose: m.dose }));
              haptic.logged();
              setGiven({ key, id });
            },
            onLongPress: () =>
              go(() => router.push({ pathname: '/event', params: { kind: 'medicine', name: m.name } })),
            at: state.kind === 'given' ? state.at : state.due,
          });
        }
      }
      // The next well-child checkup, from a week before its age until a well visit is logged (from here or + › Growth).
      const visit = dueWellVisit(log, birth, now);
      if (visit) {
        const day = new Date(visit.at).toLocaleDateString([], { month: 'short', day: 'numeric' });
        add({
          key: `${pre}visit:${visit.name}`,
          glyph: 'doctor',
          title: visit.name,
          caption: visit.at >= today ? `Around ${day}, by age` : `Was around ${day}, by age`,
          button: 'Log visit',
          label: `Log the ${visit.name}`,
          hint: 'Opens growth, marked as a well visit, for what was measured',
          onPress: () => go(() => router.push({ pathname: '/event', params: { kind: 'growth', visit: '1' } })),
          at: visit.at,
        });
      }
    });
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
      hint:
        r.at > now
          ? 'Removes the reminder from every phone, so it won’t go off'
          : 'Removes the reminder from every phone',
      onPress: () => {
        Tracker.removeReminder(r.id);
        haptic.act();
      },
      at: r.at,
    });
  }

  // What Welcome left for a quiet minute: the pediatrician, for a week after it, until they're added.
  if (setupUntil !== null && now < setupUntil && !hasDoctor(doctor))
    items.push({
      key: 'setup:doctor',
      glyph: 'doctor',
      title: 'Add the pediatrician',
      caption: 'For a one-tap call and directions',
      button: 'Add',
      label: 'Add the pediatrician',
      hint: 'Opens the pediatrician’s details',
      onPress: () => router.push('/pediatrician'),
      at: setupUntil,
    });

  // What's still to do first, soonest first; what's checked off after it.
  items.sort((a, b) => Number(!!a.done) - Number(!!b.done) || a.at - b.at);

  if (!items.length) return null;
  return (
    <View>
      <Hairline />
      <View style={{ height: SPACE.section }} />
      <SectionHead title="To do" />
      {items.map((it, i) => {
        const body = (
          <>
            <Badge glyph={it.glyph} done={it.done} />
            <View style={{ flex: 1, gap: SPACE.part }}>
              {/* Done: the name is struck and faded so what's left stands out; the caption stays
                  readable, since when it was given is what you come looking for. */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
                {it.baby && <BabyMark baby={it.baby} letters={it.letters} role="lead" text="footnote" />}
                <View style={{ flexShrink: 1 }}>
                  <Struck done={!!it.done}>
                    <Text
                      variant="subheadline"
                      weight={600}
                      tone={it.done ? 'tertiary' : 'ink'}
                      figures
                      numberOfLines={1}
                    >
                      {it.title}
                    </Text>
                  </Struck>
                </View>
              </View>
              <Text variant="footnote" tone="secondary" figures numberOfLines={1}>
                {it.caption}
              </Text>
            </View>
          </>
        );
        return (
          // Checked off, a row slides down to join what's done, and the rest move up into its place.
          <Reanimated.View key={it.key} layout={reduce ? undefined : ROW_LAYOUT}>
            {i > 0 && <Hairline />}
            {it.button ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: SPACE.inset,
                  paddingVertical: SPACE.inset,
                }}
              >
                {body}
                <LineButton
                  style={{
                    minHeight: 44,
                    paddingHorizontal: SPACE.group,
                    borderRadius: PILL,
                  }}
                  onPress={it.onPress}
                  onLongPress={it.onLongPress}
                  accessibilityLabel={it.label}
                  accessibilityHint={it.hint}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
                    {it.ring && !reduce && <CountdownRing left={givenLeft} ink={c.ink} track={c.hairline} />}
                    <Text variant="subheadline" weight={600} color={c.ink}>
                      {it.button}
                    </Text>
                  </View>
                </LineButton>
              </View>
            ) : (
              // Checked off: no action; the row opens what took care of it.
              <Press
                give="fade"
                onPress={it.onPress}
                accessibilityRole="button"
                accessibilityLabel={it.label}
                accessibilityHint={it.hint}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: SPACE.inset,
                  paddingVertical: SPACE.inset,
                }}
              >
                {body}
              </Press>
            )}
          </Reanimated.View>
        );
      })}
      <View style={{ height: SPACE.inset }} />
    </View>
  );
}

/** A Today so far tile opens what it counted (`app/counted.tsx`). */
const openCounted = (what: CountedView) => router.push({ pathname: '/counted', params: { what } });

/** Today so far: the day's counts since midnight and its latest few entries, then the whole day in the Log. */
export function SoFar({
  log,
  today,
  counts,
  now,
  potty,
}: {
  log: Entry[];
  today: Entry[];
  counts: DayCounts;
  now: number;
  potty: boolean;
}) {
  const c = usePalette();
  const day = startOfDay(now);
  const slept = sleepTotals(log, day, addDays(day, 1), now).totalSec;
  // What the baby did today: a question for the doctor is in its own list (+ › Ask the doctor), not here.
  const shown = today.filter((e) => e.kind !== 'question');
  // Rows open in place (`OpenRow`).
  const opens = useOpenRows();
  const latest = shown.slice(0, 3);
  // A row logged here or on the other phone grows in at the top, and the oldest folds away (src/ui/arrive.tsx).
  const rows = useArrivals(latest, (e) => e.id);
  return (
    <View style={{ gap: SPACE.near }}>
      <Hairline />
      <View style={{ height: SPACE.inset }} />
      <SectionHead title="Today so far" />
      <View style={{ flexDirection: 'row', gap: SPACE.near, paddingBottom: SPACE.near }}>
        <Stat
          value={String(counts.feeds)}
          n={counts.feeds}
          label={counts.feeds === 1 ? 'Feed' : 'Feeds'}
          onPress={() => openCounted('feeds')}
          hint="Shows today’s feeds"
        />
        <Stat
          value={String(counts.pee)}
          n={counts.pee}
          label="Pee"
          color={c.rain}
          onPress={() => openCounted('pee')}
          hint="Shows today’s pee"
        />
        <Stat
          value={String(counts.poop)}
          n={counts.poop}
          label="Poop"
          color={c.bark}
          onPress={() => openCounted('poop')}
          hint="Shows today’s poop"
        />
        <Stat
          value={slept > 0 ? duration(slept) : '–'}
          n={slept}
          label="Sleep"
          color={c.dusk}
          wide
          onPress={() => openCounted('sleep')}
          hint="Shows today’s sleep"
        />
      </View>
      {/* While potty training (or on a day with a potty entry): how the trips went. Pee and Poop above count them too. */}
      {potty && (
        <View style={{ flexDirection: 'row', gap: SPACE.near, paddingBottom: SPACE.near }}>
          <Stat
            value={String(counts.inPotty)}
            n={counts.inPotty}
            label="In the potty"
            color={c.iris}
            onPress={() => openCounted('inPotty')}
            hint="Shows today’s trips that came to something in the potty"
          />
          <Stat
            value={String(counts.accidents)}
            n={counts.accidents}
            label={counts.accidents === 1 ? 'Accident' : 'Accidents'}
            onPress={() => openCounted('accidents')}
            hint="Shows today’s accidents"
          />
        </View>
      )}
      {latest.length === 0 ? (
        <Text variant="footnote" tone="secondary" style={{ paddingVertical: SPACE.inset }}>
          Nothing logged yet today.
        </Text>
      ) : (
        rows.map(({ item: e, key, arrival }, i) => (
          <Arrive key={key} arrival={arrival}>
            {i > 0 && <Hairline />}
            <TodayRow e={e} log={log} now={now} open={opens.openId === e.id} onToggle={() => opens.toggle(e.id)} />
          </Arrive>
        ))
      )}
      <Press
        give="fade"
        onPress={() => router.push('/log')}
        accessibilityRole="button"
        accessibilityHint="Opens History at today"
        style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part, minHeight: 44 }}
      >
        <Text variant="subheadline" weight={600} color={c.ink}>
          Whole day in History
        </Text>
        <Icon name="chevron" text="footnote" color={c.ink} />
      </Press>
    </View>
  );
}

/** A day's count as a tile, like the feed block's: tinted in its color (pee, poop), else a quiet wash. */
export function Stat({
  value,
  n,
  label,
  color,
  wide,
  onPress,
  hint,
  sub,
  selected,
}: {
  value: string;
  n?: number;
  label: string;
  color?: string;
  wide?: boolean;
  onPress?: () => void;
  hint?: string;
  /** A line under the figure that qualifies it (History's spread, a share, when): secondary, one line. */
  sub?: string;
  /** A tile that opens something under its row is ringed in ink while that's open (Baby's Growth). */
  selected?: boolean;
}) {
  const c = usePalette();
  const fill = color ? tint(color) : c.wash;
  const inner = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
        <Text variant="footnote" weight={600} color={color ?? c.secondary} numberOfLines={1} style={{ flexShrink: 1 }}>
          {label}
        </Text>
        {/* A tile that opens what it counted says so with a chevron after its label. */}
        {onPress && <Icon name="chevron" text="caption" color={color ?? c.secondary} />}
      </View>
      {/* A count rolls up when something is logged, and down if it's taken back. */}
      <View>
        <Rolling value={value} n={n} variant="title" weight={600} color={color ?? c.ink} figures fit />
        {sub ? (
          <Text
            variant="footnote"
            tone="secondary"
            figures
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            {sub}
          </Text>
        ) : null}
      </View>
    </>
  );
  const style = {
    flex: wide ? 1.5 : 1,
    minHeight: 76,
    borderRadius: TILE,
    padding: SPACE.inset,
    justifyContent: 'space-between' as const,
    ...(selected === undefined ? {} : { borderWidth: 2, borderColor: selected ? c.ink : 'transparent' }),
  };
  if (!onPress)
    return (
      <View
        style={[style, { backgroundColor: fill }]}
        accessible
        accessibilityLabel={`${value} ${label.toLowerCase()}${sub ? `, ${sub}` : ''}`}
      >
        {inner}
      </View>
    );
  return (
    <Press
      onPress={onPress}
      scale={PRESS_SCALE.tile}
      fill={{ rest: fill, pressed: color ? tint(color, true) : c.hairline }}
      accessibilityRole="button"
      accessibilityLabel={`${value} ${label.toLowerCase()}`}
      accessibilityHint={hint}
      accessibilityState={selected === undefined ? undefined : { expanded: selected }}
      style={style}
    >
      {inner}
    </Press>
  );
}

/** The last time of a kind, for the + sheet: nothing until there is one. */
export const lastCaption = (last: EventEntry | undefined, now: number) => (last ? ago(last.at, now) : '');

/** A + sheet item's or shortcut's line: when it was last logged, or for Ask the doctor how many are still to ask. */
export const kindCaption = (log: readonly Entry[], kind: EventKind, now: number) =>
  kind === 'question' ? questionsCaption(log) : lastCaption(lastEvent(log as Entry[], kind), now);

/** Under a shortcut or a + sheet row: when it was last logged. Something else unnamed says what it's for. */
export function shortcutCaption(log: readonly Entry[], kind: ShortcutKind, now: number) {
  const name = nameOf(kind);
  if (name !== null) return lastCaption(lastOther(log, name), now);
  if (kind === 'other') return '';
  return kindCaption(log, kind as EventKind, now);
}
