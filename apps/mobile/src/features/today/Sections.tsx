// Today's smaller sections: the since strip, Diaper, and one-action rows. Port of TodayView.swift.
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, View } from 'react-native';
import { eventSummary, KIND_TITLES } from '../../data/describe';
import { ago, clock, duration, since, time } from '../../data/format';
import { entries } from '../../data/log';
import { lastWake, nextNap, sleepTotals } from '../../data/sleep';
import { addDays, startOfDay } from '../../data/queries';
import { nextDoses } from '../../reminders/medicine';
import { DIAPER_KINDS, diaperKind, diaperShortTitle, diaperTitle, elapsed, isFever, totalSeconds, type DiaperKind } from '../../data/model';
import type { DiaperEntry, EventEntry, EventKind, FeedEntry, Side } from '../../data/schema';
import * as Tracker from '../../data/tracker';
import { DiaperGlyph, Hairline, LineButton, SectionHeader, SideHeart, tap, useNow } from '../../ui/components';
import { Icon, kindColor, solid, Text, usePalette, useReduceMotion } from '../../ui/theme';

/** Time since the last feed, pee and poop. While feeding, the first column is the feed's clock. */
export function SinceStrip(p: {
  lastFeed: FeedEntry | undefined;
  lastBottle: EventEntry | undefined;
  runningBottle: EventEntry | undefined;
  activeFeed: FeedEntry | undefined;
  lastPee: number | undefined;
  lastPoop: number | undefined;
}) {
  const c = usePalette();
  const feeding = !!(p.activeFeed || p.runningBottle);
  const now = useNow(feeding ? 1000 : 30_000);
  // A bottle counts as a feed for "since", but doesn't change which breast is next.
  const bottleIsLatest = !p.activeFeed && !!p.lastBottle && p.lastBottle.at > (p.lastFeed?.at ?? 0);
  const lastFedAt = bottleIsLatest ? p.lastBottle!.at : p.lastFeed?.at;
  const value = p.activeFeed
    ? clock(totalSeconds(p.activeFeed, now))
    : p.runningBottle
      ? clock(elapsed(p.runningBottle, now))
      : since(lastFedAt, now);
  const label = p.activeFeed ? 'Feeding' : p.runningBottle ? 'Bottle' : bottleIsLatest ? 'Since bottle' : 'Since feed';
  let side: Side | null = null;
  if (!bottleIsLatest && (!p.runningBottle || p.activeFeed)) {
    side = p.activeFeed
      ? (p.activeFeed.segments.find((s) => s.end === null)?.side ?? p.activeFeed.segments.at(-1)?.side ?? null)
      : (p.lastFeed?.segments.at(-1)?.side ?? null);
  }
  return (
    <View style={{ flexDirection: 'row' }}>
      <Column value={value} color={feeding ? c.berry : c.ink}>
        <Text variant="footnote" tone="secondary">
          {label}
        </Text>
        {side && (
          <>
            <Text variant="footnote" tone="secondary">
              ·
            </Text>
            <SideHeart side={side} text="footnote" />
          </>
        )}
      </Column>
      <Hairline vertical />
      <Column value={since(p.lastPee, now)}>
        <Icon name="pee" text="footnote" color={c.rain} />
        <Text variant="footnote" tone="secondary">
          Since pee
        </Text>
      </Column>
      <Hairline vertical />
      <Column value={since(p.lastPoop, now)}>
        <Icon name="poop" text="footnote" color={c.bark} />
        <Text variant="footnote" tone="secondary">
          Since poop
        </Text>
      </Column>
    </View>
  );
}

function Column({ value, color, children }: { value: string; color?: string; children: ReactNode }) {
  return (
    <View style={{ flex: 1, gap: 4, paddingHorizontal: 12 }} accessible>
      <Text size={22} weight={500} figures color={color} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{children}</View>
    </View>
  );
}

/** Pee, poop or both, with the last diaper under the title. */
export function DiaperSection({ last }: { last: DiaperEntry | undefined }) {
  const c = usePalette();
  const now = useNow(60_000);
  const looks: Record<DiaperKind, string[]> = { pee: [c.rain], poop: [c.bark], both: [c.rain, c.bark] };
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        <SectionHeader title="Diaper" glyph="pee" tint={c.rain} />
        <Text variant="footnote" tone="secondary" figures>
          {last ? `${diaperTitle(diaperKind(last))} · ${ago(last.at, now)}` : 'Not logged yet'}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {DIAPER_KINDS.map((k) => (
          <LineButton
            key={k}
            look={{ kind: 'tinted', colors: looks[k] }}
            style={{ flex: 1, minHeight: 68, alignItems: 'center' }}
            onPress={() => router.push({ pathname: '/diaper', params: { type: k } })}
            accessibilityLabel={`Log ${diaperTitle(k).toLowerCase()}`}
            accessibilityHint="Opens a sheet to set the time and amount"
          >
            <View style={{ alignItems: 'center', gap: 8 }}>
              <DiaperGlyph kind={k} role="solo" text="subheadline" />
              <Text variant="subheadline" weight={500}>
                {diaperShortTitle(k)}
              </Text>
            </View>
          </LineButton>
        ))}
      </View>
    </View>
  );
}

/** The shared layout of a one-action section: its name and last entry, the button on the right. */
function QuickRow({ kind, caption, alert, glyphStyle, children }: { kind: EventKind; caption: string; alert?: boolean; glyphStyle?: object; children: ReactNode }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 18 }}>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Animated.View style={glyphStyle}>
            <Icon name={kind} role="lead" text="title3" color={alert ? c.berry : kindColor(c, kind)} />
          </Animated.View>
          <Text variant="title3" weight={600} accessibilityRole="header">
            {KIND_TITLES[kind]}
          </Text>
        </View>
        <Text variant="footnote" color={alert ? c.berry : c.secondary} figures numberOfLines={1}>
          {caption}
        </Text>
      </View>
      {children}
    </View>
  );
}

export function QuickSection({ kind, last }: { kind: EventKind; last: EventEntry | undefined }) {
  const c = usePalette();
  const now = useNow(60_000);
  let caption = last ? eventSummary(last, now) : 'Not logged yet';
  let alert = !!last && isFever(last);
  if (kind === 'medicine' && last) {
    // With a gap set for the last medicine given: when its next dose is allowed.
    const next = nextDoses(entries()).find((d) => d.name.toLowerCase() === last.name.toLowerCase());
    if (next && next.at > now) {
      caption = `${caption} · next ${time(next.at)}`;
      alert = false;
    } else if (next) caption = `${caption} · next dose allowed`;
  }
  return (
    <QuickRow kind={kind} caption={caption} alert={alert}>
      <LineButton
        look={{ kind: 'tinted', colors: [kind === 'pump' ? c.clay : c.moss] }}
        onPress={() => router.push({ pathname: '/event', params: { kind } })}
        accessibilityLabel={`Log ${KIND_TITLES[kind].toLowerCase()}`}
      >
        <Text variant="subheadline" weight={500}>
          Log
        </Text>
      </LineButton>
    </QuickRow>
  );
}

/** Tummy time runs as a timer: Start, then Stop. Touch and hold to add one from earlier. */
export function TummyTimeSection({ running, today }: { running: EventEntry | undefined; today: EventEntry[] }) {
  let caption: string | undefined;
  if (!running) {
    const done = today.filter((e) => e.durationSeconds !== null);
    const total = done.reduce((t, e) => t + elapsed(e), 0);
    caption = done.length ? `${duration(total)} today · ${done.length} ${done.length === 1 ? 'time' : 'times'}` : 'None today';
  }
  return (
    <TimerSection
      kind="tummyTime"
      running={running}
      caption={caption}
      start={{ title: 'Start', label: 'Start tummy time' }}
      stop={{ title: 'Stop', label: 'Stop tummy time' }}
    />
  );
}

/**
 * Sleep runs as a timer too: Asleep, then Woke up. Awake, it says how long the baby has been up, and the next nap
 * from the baby's own recent wake windows once there are enough of them.
 */
export function SleepSection({ running }: { running: EventEntry | undefined }) {
  const now = useNow(60_000);
  let caption: string | undefined;
  if (!running) {
    const log = entries();
    const woke = lastWake(log);
    const nap = nextNap(log, now);
    const today = sleepTotals(log, startOfDay(now), addDays(startOfDay(now), 1), now);
    if (nap) caption = nap.to < now ? `Awake ${since(woke, now)} · past the usual nap time` : `Awake ${since(woke, now)} · nap around ${time(nap.from)}–${time(nap.to)}`;
    else if (woke !== null && now - woke < 12 * 3600_000) caption = `Awake ${since(woke, now)}${today.totalSec > 0 ? ` · slept ${duration(today.totalSec)} today` : ''}`;
    else caption = today.totalSec > 0 ? `Slept ${duration(today.totalSec)} today` : 'Not logged yet';
  }
  return (
    <TimerSection
      kind="sleep"
      running={running}
      caption={caption}
      start={{ title: 'Asleep', label: 'Baby fell asleep' }}
      stop={{ title: 'Woke up', label: 'Baby woke up' }}
    />
  );
}

/** A timer row: the kind, its caption (the running clock while it runs), and Start or Stop. */
function TimerSection({
  kind,
  running,
  caption: idle,
  start,
  stop,
}: {
  kind: 'tummyTime' | 'sleep';
  running: EventEntry | undefined;
  caption: string | undefined;
  start: { title: string; label: string };
  stop: { title: string; label: string };
}) {
  const c = usePalette();
  const now = useNow(running ? 1000 : 60_000);
  // Still with Reduce Motion, and at Midnight: nothing pulses in a dark room.
  const reduce = useReduceMotion() || c.night;
  const [breathe] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!running || reduce) {
      breathe.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1.18, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [running, reduce, breathe]);

  const caption = running ? (kind === 'sleep' ? `Asleep · ${clock(elapsed(running, now))}` : clock(elapsed(running, now))) : (idle ?? '');
  return (
    <QuickRow kind={kind} caption={caption} alert={!!running} glyphStyle={{ transform: [{ scale: breathe }] }}>
      <LineButton
        look={running ? { kind: 'solid', color: c.berry } : { kind: 'tinted', colors: [c.moss] }}
        onPress={() => {
          if (running) Tracker.stopTimer(kind);
          else Tracker.startTimer(kind);
          tap();
        }}
        onLongPress={() => router.push({ pathname: '/event', params: running ? { id: running.id } : { kind } })}
        accessibilityLabel={running ? stop.label : start.label}
        accessibilityHint={running ? 'Touch and hold to edit the timer' : 'Touch and hold to add one from earlier'}
      >
        <Text variant="subheadline" weight={500} color={running ? solid(c, c.berry).ink : c.ink}>
          {running ? stop.title : start.title}
        </Text>
      </LineButton>
    </QuickRow>
  );
}
