// The log, looked back on: a day, or a range of days. A day is mostly the day itself: one line of figures
// against a usual day (Today already has the counts), then the timeline drawn to scale, with the rhythm button
// to lay the newborn rhythm beside the hours (remembered on this phone). A range is the last 7, 14 or 30 days,
// since birth, or dates picked (the phone opens on the last one used): Today's sections as count tiles with small
// charts by day (by week past 60 days), then the range added up, a typical day and the nights. Tapping a day's
// bar or a night opens that day here; the arrows step a whole day or range at a time. Opens on today.
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import Reanimated, { Easing, FadeIn, FadeOut, LinearTransition, withDelay, withTiming, type EntryAnimationsValues } from 'react-native-reanimated';
import { MOTION } from '../ui/motion';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useBabies } from '../data/babies';
import type { Group } from '../data/groups';
import { useEntries } from '../data/log';
import { startOfDay } from '../data/queries';
import { updateSettings, useSettings } from '../data/settings';
import type { Entry } from '../data/schema';
import * as S from '../features/insights/stats';
import { DayStrip, Summary } from '../features/insights/Summary';
import { useTrends } from '../features/insights/Topics';
import { HeaderIcon, HeaderPill, ScreenHeader } from '../features/timeline/Clock';
import { DayCanvas } from '../features/timeline/DayCanvas';
import { dayModel } from '../features/timeline/model';
import { PeriodRhythm } from '../features/timeline/PeriodRhythm';
import { Hairline, SectionHead, Segmented, useNow } from '../ui/components';
import { solid, Text, usePalette, useReduceMotion } from '../ui/theme';

export default function Log() {
  const c = usePalette();
  const log = useEntries();
  const now = useNow(60_000);
  const { current: baby } = useBabies();
  const { rhythmOnDay, logRange } = useSettings();
  const [mode, setMode] = useState<S.Mode>('day');
  const [dayStart, setDayStart] = useState(() => startOfDay(Date.now()));
  // How many whole ranges back from the chosen one: 0 is the latest.
  const [back, setBack] = useState(0);

  // A topic sends a day back here to open; the Pick dates sheet saves its range and says so.
  const params = useLocalSearchParams<{ day?: string; picked?: string }>();
  const sent = `${params.day}-${params.picked}`;
  const [opened, setOpened] = useState<string | undefined>(undefined);
  if (sent !== opened) {
    setOpened(sent);
    if (Number(params.day)) {
      setMode('day');
      setDayStart(startOfDay(Number(params.day)));
    } else if (params.picked) {
      setMode('range');
      setBack(0);
    }
  }

  // The first feed, diaper or sleep: a birth weight logged on the day isn't the start of the log.
  const first = useMemo(() => {
    for (let k = log.length - 1; k >= 0; k--) if (log[k].kind === 'feed' || log[k].kind === 'diaper' || log[k].kind === 'sleep') return log[k].at;
    return null;
  }, [log]);
  const latest = useMemo(() => S.rangeOf(logRange, now, baby?.birth ?? null, first), [logRange, now, baby?.birth, first]);
  const range = useMemo(() => (back === 0 ? latest : S.shiftRange(latest, -back)), [latest, back]);
  const day = useMemo(() => S.dayInterval(dayStart), [dayStart]);
  const interval = mode === 'day' ? day : range;
  // The page below the chips follows a step behind, so the chip or arrow answers at once. Its figures and
  // charts then move to their new values (`ui/motion.ts`); only Day and Range, different pages, swap (`settle`).
  const shown = useDeferredValue(useMemo(() => ({ mode, interval }), [mode, interval]));
  const trends = useTrends(log, shown.interval, now);
  const reduce = useReduceMotion();
  const since = 'since' in logRange;
  const isCurrent = S.contains(interval, now) || (mode === 'range' && (since || S.shiftRange(interval, 1).start > now));

  function choose(choice: S.RangeChoice) {
    updateSettings({ logRange: choice });
    setBack(0);
    setMode('range');
  }
  const step = (n: number) => {
    if (n > 0 && isCurrent) return;
    Haptics.selectionAsync().catch(() => undefined);
    if (mode === 'day') setDayStart(S.shiftRange(day, n).start);
    else setBack(back - n);
  };
  const openDay = useCallback((d: number) => {
    Haptics.selectionAsync().catch(() => undefined);
    setMode('day');
    setDayStart(startOfDay(d));
  }, []);
  const openRange = useCallback((start: number, end: number) => {
    Haptics.selectionAsync().catch(() => undefined);
    updateSettings({ logRange: { start, end } });
    setBack(0);
    setMode('range');
  }, []);
  const openTopic = useCallback(
    (group: Group) => router.push({ pathname: '/trends', params: { group, start: String(shown.interval.start), end: String(shown.interval.end) } }),
    [shown.interval],
  );

  // The page itself redraws only when what it shows changes, not on the tap that asks for it (useDeferredValue's
  // first, urgent render): the chip answers at once, and the page follows with one redraw.
  const page = useMemo(
    () => (
      <>
        {shown.mode === 'day' ? (
          <DayStrip log={log} trends={trends} now={now} onOpen={openTopic} />
        ) : (
          <Summary log={log} trends={trends} onOpen={openTopic} openDay={openDay} openRange={openRange} />
        )}
        <Hairline />
        <View style={{ height: 18 }} />
        {shown.mode === 'day' ? <Day log={log} day={shown.interval.start} now={now} guide={rhythmOnDay} /> : <PeriodRhythm log={log} interval={shown.interval} now={now} openDay={openDay} />}
      </>
    ),
    [shown, log, trends, now, rhythmOnDay, openTopic, openDay, openRange],
  );

  const days = S.rangeDays(range);
  const title =
    mode === 'day' ? S.dayTitle(day, now) : back === 0 && 'last' in logRange ? `Last ${logRange.last} days` : since ? (baby?.birth && startOfDay(baby.birth) === range.start ? 'Since birth' : `Since ${new Date(range.start).toLocaleDateString([], { month: 'short', day: 'numeric' })}`) : S.rangeTitle(range, now);
  const unit = mode === 'day' ? 'day' : `${days} days`;

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader
        title={title}
        beside={
          // Since birth has nothing to step to; the space keeps the row as tall as the arrows, so nothing below moves.
          since && mode === 'range' ? <View style={{ height: 44 }} /> : (
            <>
              <HeaderIcon glyph="previous" label={`Previous ${unit}`} onPress={() => step(-1)} />
              <HeaderIcon glyph="chevron" label={`Next ${unit}`} onPress={() => step(1)} disabled={isCurrent} />
            </>
          )
        }
      >
        {(mode === 'day' ? !isCurrent : back !== 0) && (
          <HeaderPill
            title={mode === 'day' ? 'Today' : 'Now'}
            glyph="today"
            onPress={() => (mode === 'day' ? setDayStart(startOfDay(Date.now())) : setBack(0))}
          />
        )}
      </ScreenHeader>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4 }}>
        <Segmented label="Show" options={S.MODES} value={mode} onChange={setMode} />
      </View>
      {/* Day and Range cross over: the chips fade in or out while the page below slides to make room, and the old
          page fades as the new one rises into its place. */}
      {mode === 'range' && (
        <Reanimated.View entering={reduce ? undefined : FadeIn.duration(260).delay(80)} exiting={reduce ? undefined : FadeOut.duration(140)}>
        <RangeChips
          choice={logRange}
          birth={baby?.birth != null}
          onChoose={(ch) => {
            Haptics.selectionAsync().catch(() => undefined);
            choose(ch);
          }}
          onPick={() => router.push({ pathname: '/pick-dates', params: { start: String(range.start), end: String(range.end) } })}
          dates={title === S.rangeTitle(range, now) ? `${days} days` : `${S.rangeTitle(range, now)} · ${days} ${days === 1 ? 'day' : 'days'}`}
        />
        </Reanimated.View>
      )}
      <Reanimated.View style={{ flex: 1 }} layout={reduce ? undefined : LinearTransition.duration(MOTION.duration).easing(MOTION.easing)}>
        <Reanimated.ScrollView
          key={shown.mode}
          entering={reduce ? undefined : settle}
          exiting={reduce ? undefined : FadeOut.duration(140)}
          style={StyleSheet.absoluteFill}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: shown.mode === 'day' ? 8 : 0, paddingBottom: 32 }}
        >
          {page}
        </Reanimated.ScrollView>
      </Reanimated.View>
    </View>
  );
}

/** Day or Range comes in as the old page fades: a soft fade and a few points' rise, just after it starts to go. */
function settle(_: EntryAnimationsValues) {
  'worklet';
  const timing = { duration: 420, easing: Easing.bezier(0.22, 1, 0.36, 1) };
  return {
    initialValues: { opacity: 0, transform: [{ translateY: 12 }] },
    animations: { opacity: withDelay(70, withTiming(1, timing)), transform: [{ translateY: withDelay(70, withTiming(0, timing)) }] },
  };
}

/** The range presets, one row of chips: the chosen one solid ink. Pick dates… opens the calendar sheet. */
function RangeChips({ choice, birth, dates, onChoose, onPick }: { choice: S.RangeChoice; birth: boolean; dates: string; onChoose: (c: S.RangeChoice) => void; onPick: () => void }) {
  const chips: { title: string; selected: boolean; onPress: () => void }[] = [
    ...S.LAST_DAYS.map((n) => ({ title: `${n} days`, selected: 'last' in choice && choice.last === n, onPress: () => onChoose({ last: n }) })),
    { title: birth ? 'Since birth' : 'Everything', selected: 'since' in choice, onPress: () => onChoose({ since: 'birth' }) },
    { title: 'Pick dates…', selected: 'start' in choice, onPress: onPick },
  ];
  return (
    <View style={{ paddingBottom: 8 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingVertical: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Range">
        {chips.map((ch) => (
          <Chip key={ch.title} {...ch} />
        ))}
      </ScrollView>
      <Text variant="footnote" tone="secondary" figures style={{ paddingHorizontal: 20 }}>
        {dates}
      </Text>
    </View>
  );
}

function Chip({ title, selected, onPress }: { title: string; selected: boolean; onPress: () => void }) {
  const c = usePalette();
  const on = solid(c, c.ink);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        minHeight: 36,
        paddingHorizontal: 14,
        borderRadius: 18,
        justifyContent: 'center',
        backgroundColor: selected ? on.fill : pressed ? c.hairline : c.wash,
        opacity: pressed && selected ? 0.8 : 1,
      })}
    >
      <Text variant="subheadline" weight={selected ? 600 : 500} figures color={selected ? on.ink : c.ink}>
        {title}
      </Text>
    </Pressable>
  );
}

/** The day itself, to scale, with the rhythm toggle on its heading. */
function Day({ log, day, now, guide }: { log: readonly Entry[]; day: number; now: number; guide: boolean }) {
  const model = useMemo(() => dayModel(log, day, now), [log, day, now]);
  return (
    <>
      <SectionHead title="The day" sub={model.items.length === 0 ? undefined : `${model.items.length} ${model.items.length === 1 ? 'entry' : 'entries'}`}>
        <HeaderIcon
          glyph="rhythm"
          label="Rhythm guide"
          selected={guide}
          onPress={() => {
            Haptics.selectionAsync().catch(() => undefined);
            updateSettings({ rhythmOnDay: !guide });
          }}
        />
      </SectionHead>
      {guide && <GuideNote />}
      <View style={{ paddingTop: 8 }}>
        <DayCanvas model={model} guide={guide} />
      </View>
    </>
  );
}

/** Says what the strip beside the hours is, and opens the rhythm in full. */
function GuideNote() {
  const c = usePalette();
  return (
    <Pressable onPress={() => router.push('/rhythm')} accessibilityRole="link" accessibilityHint="Opens the rhythm in full" style={({ pressed }) => ({ paddingBottom: 8, opacity: pressed ? 0.6 : 1 })}>
      <Text variant="footnote" tone="secondary">
        Beside the hours: a newborn’s rhythm. <Text variant="footnote" color={c.ink}>See it ›</Text>
      </Text>
    </Pressable>
  );
}
