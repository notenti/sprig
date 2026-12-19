// The log, looked back on: a day, or a range of days. A day is mostly the day itself: one line of figures
// against a usual day (Today already has the counts), then the timeline drawn to scale, with the rhythm button
// to lay the newborn rhythm beside the hours (remembered on this phone). A range is the last 7, 14 or 30 days,
// since birth, or dates picked (the phone opens on the last one used): Today's sections as count tiles with small
// charts by day (by week past 60 days), then the range added up, a typical day and the nights. Tapping a day's
// bar or a night opens that day here; the arrows step a whole day or range at a time. Opens on today.
import { haptic } from '../ui/haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  type ComponentRef,
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Reanimated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { ScrollView, StyleSheet, View } from 'react-native';
import { MS } from '../ui/physics';
import { Turn } from '../ui/arrive';
import { pressedSolid } from '../ui/palette';
import { Press } from '../ui/press';
import { useBabies } from '../data/babies';
import type { Group } from '../data/groups';
import { useEntries } from '../data/log';
import { useOnClocks } from '../data/zone';
import { loggedDays, startOfDay } from '../data/queries';
import { updateSettings, useSettings } from '../data/settings';
import * as S from '../features/insights/stats';
import { Summary } from '../features/insights/Summary';
import { useTrends } from '../features/insights/Topics';
import { WhoDidWhat } from '../features/insights/WhoDidWhat';
import { HeaderPill, ScreenHeader } from '../features/timeline/Clock';
import { AddButton, AddPanel, Ghost, useAdding } from '../features/timeline/AddTray';
import { DayStrip } from '../features/calendar/DayStrip';
import { DayList } from '../features/timeline/DayList';
import { PeriodRhythm } from '../features/timeline/PeriodRhythm';
import { Hairline, RoundButton, Segmented, useNow } from '../ui/components';
import { useKeyboardRoom } from '../ui/keyboard';
import { Icon, solid, Text, usePalette, useReduceMotion, SPACE, PILL } from '../ui/theme';

export default function Log() {
  const c = usePalette();
  // Every entry on the clock it was logged on, so a day stays the day it was where the baby was (data/zone.ts).
  const log = useOnClocks(useEntries());
  const now = useNow(60_000);
  const { current: baby } = useBabies();
  const { logRange, whoDidWhat } = useSettings();
  const [mode, setMode] = useState<S.Mode>('day');
  const [dayStart, setDayStart] = useState(() => startOfDay(Date.now()));
  // How many whole ranges back from the chosen one: 0 is the latest.
  const [back, setBack] = useState(0);
  // History's week strip open into its month, whose pages swipe sideways.
  const [monthOpen, setMonthOpen] = useState(false);
  const logged = useMemo(() => loggedDays(log), [log]);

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
    for (let k = log.length - 1; k >= 0; k--)
      if (log[k].kind === 'feed' || log[k].kind === 'diaper' || log[k].kind === 'sleep') return log[k].at;
    return null;
  }, [log]);
  const latest = useMemo(
    () => S.rangeOf(logRange, now, baby?.birth ?? null, first),
    [logRange, now, baby?.birth, first],
  );
  const range = useMemo(() => (back === 0 ? latest : S.shiftRange(latest, -back)), [latest, back]);
  const day = useMemo(() => S.dayInterval(dayStart), [dayStart]);
  const interval = mode === 'day' ? day : range;
  // Day and Range are both kept built, one over the other, and switching between them is a fade on the UI thread:
  // nothing is rebuilt. Range is built once the Log has opened, in the background, so opening stays quick.
  const [rangeBuilt, setRangeBuilt] = useState(mode === 'range');
  useEffect(() => {
    if (rangeBuilt) return;
    const t = setTimeout(() => startTransition(() => setRangeBuilt(true)), 250);
    return () => clearTimeout(t);
  }, [rangeBuilt]);
  // A new range follows a step behind its chip, so the chip answers at once; its charts then move to their new
  // values on the UI thread (`ui/motion.ts`). Totals are worked out once per range (`insights/cache.ts`).
  const shownRange = useDeferredValue(range);
  const shownDay = useDeferredValue(dayStart);
  const trends = useTrends(log, shownRange, now);
  const reduce = useReduceMotion();
  const showing = useSharedValue(mode === 'range' ? 1 : 0);
  useEffect(() => {
    showing.value = withTiming(mode === 'range' ? 1 : 0, { duration: reduce ? 0 : MS.fade });
  }, [mode, reduce, showing]);
  const dayStyle = useAnimatedStyle(() => ({ opacity: 1 - showing.value }));
  const rangeStyle = useAnimatedStyle(() => ({ opacity: showing.value }));
  const since = 'since' in logRange;
  const isCurrent = S.contains(interval, now) || (mode === 'range' && (since || S.shiftRange(interval, 1).start > now));

  function choose(choice: S.RangeChoice) {
    updateSettings({ logRange: choice });
    setBack(0);
    setMode('range');
  }
  const step = (n: number) => {
    if (n > 0 && isCurrent) return;
    haptic.select();
    if (mode === 'day') setDayStart(S.shiftRange(day, n).start);
    else setBack(back - n);
  };
  const openDay = useCallback((d: number) => {
    haptic.select();
    setMode('day');
    setDayStart(startOfDay(d));
  }, []);
  const openRange = useCallback((start: number, end: number) => {
    haptic.select();
    updateSettings({ logRange: { start, end } });
    setBack(0);
    setMode('range');
  }, []);
  const openTopic = useCallback(
    (group: Group) =>
      router.push({
        pathname: '/trends',
        params: { group, start: String(shownRange.start), end: String(shownRange.end) },
      }),
    [shownRange],
  );

  // Each page redraws only when what it shows changes, not on the tap that asks for it (useDeferredValue's first,
  // urgent render): the chip or arrow answers at once, and the page follows with one redraw.
  // The + at the top of a day: carry what was missed onto it (`AddTray.tsx`).
  const add = useAdding(shownDay, now);
  const { setBox, setScroll } = add;
  // Android makes room for the keyboard here; iOS does it itself (`automaticallyAdjustKeyboardInsets`).
  const list = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const keepScroll = useCallback(
    (v: ComponentRef<typeof ScrollView> | null) => {
      list.current = v;
      setScroll(v);
    },
    [setScroll],
  );
  const listY = useRef(0);
  const keyboard = useKeyboardRoom(
    useCallback(() => list.current, []),
    useCallback(() => listY.current, []),
  );
  // Range has nothing to add onto: leaving the day folds the panel away, so it isn't still open on coming back.
  const { setOpen } = add;
  useEffect(() => {
    if (mode !== 'day') setOpen(false);
  }, [mode, setOpen]);
  const dayPage = useMemo(
    () => <DayList log={log} day={shownDay} now={now} adding={add.adding} />,
    [log, shownDay, now, add.adding],
  );
  const rangePage = useMemo(
    () =>
      rangeBuilt && (
        <>
          <Summary
            log={log}
            first={first}
            birth={baby?.birth ?? null}
            trends={trends}
            onOpen={openTopic}
            openDay={openDay}
            openRange={openRange}
          />
          {whoDidWhat && <WhoDidWhat log={log} interval={shownRange} />}
          <Hairline />
          <View style={{ height: SPACE.section }} />
          <PeriodRhythm log={log} interval={shownRange} now={now} openDay={openDay} />
        </>
      ),
    [rangeBuilt, log, first, baby?.birth, trends, shownRange, now, openTopic, openDay, openRange, whoDidWhat],
  );

  const days = S.rangeDays(range);
  const title =
    mode === 'day'
      ? S.logDayTitle(day)
      : back === 0 && 'last' in logRange
        ? `Last ${logRange.last} days`
        : since
          ? baby?.birth && startOfDay(baby.birth) === range.start
            ? 'Since birth'
            : `Since ${new Date(range.start).toLocaleDateString([], { month: 'short', day: 'numeric' })}`
          : S.rangeTitle(range, now);
  const unit = mode === 'day' ? 'day' : `${days} days`;

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      {/* iOS 26 goes back on a swipe right from anywhere, which would take a sleep's ruler (or a carried chip) out from
          under the finger: while one is being set, only the edge swipe goes back. */}
      <Stack.Screen options={{ fullScreenGestureEnabled: !(add.draft || add.still || monthOpen) }} />
      <ScreenHeader
        title={title}
        beside={
          // Since birth has nothing to step to; the space keeps the row as tall as the arrows, so nothing below moves.
          since && mode === 'range' ? (
            <View style={{ height: 44 }} />
          ) : (
            <>
              <RoundButton glyph="previous" label={`Previous ${unit}`} onPress={() => step(-1)} />
              <RoundButton glyph="chevron" label={`Next ${unit}`} onPress={() => step(1)} disabled={isCurrent} />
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
        {mode === 'day' && <AddButton s={add} />}
      </ScreenHeader>
      <View style={{ paddingHorizontal: SPACE.screen, paddingTop: SPACE.inset, paddingBottom: SPACE.part }}>
        <Segmented label="Show" options={S.MODES} value={mode} onChange={setMode} />
      </View>
      <View style={{ flex: 1 }}>
        <Reanimated.View
          style={[StyleSheet.absoluteFill, dayStyle]}
          pointerEvents={mode === 'day' ? 'auto' : 'none'}
          accessibilityElementsHidden={mode !== 'day'}
          importantForAccessibility={mode === 'day' ? 'auto' : 'no-hide-descendants'}
        >
          <DayStrip day={dayStart} now={now} logged={logged} onPick={(d) => setDayStart(d)} onOpen={setMonthOpen} />
          {/* A day stepped to comes in from the side it's on: earlier from the left. */}
          <View ref={setBox} collapsable={false} style={{ flex: 1 }}>
            <Turn at={shownDay} style={{ flex: 1 }}>
              {/* An entry opened in its row has a note to type: the keyboard makes room for it. While something is
                  carried onto the day the list holds still, and scrolls only under it at the edges. */}
              <ScrollView
                ref={keepScroll}
                scrollEnabled={!add.still}
                onScroll={(e) => {
                  listY.current = e.nativeEvent.contentOffset.y;
                  add.onScroll(e.nativeEvent.contentOffset.y);
                }}
                scrollEventThrottle={16}
                onContentSizeChange={(_w, h) => add.onContent(h)}
                onLayout={(e) => add.onFrame(e.nativeEvent.layout.height)}
                automaticallyAdjustKeyboardInsets
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                  paddingHorizontal: SPACE.screen,
                  paddingTop: SPACE.near,
                  paddingBottom: SPACE.end + keyboard,
                }}
              >
                {dayPage}
              </ScrollView>
            </Turn>
            <AddPanel s={add} day={shownDay} now={now} />
            <Ghost s={add} day={shownDay} />
          </View>
        </Reanimated.View>
        <Reanimated.View
          style={[StyleSheet.absoluteFill, rangeStyle]}
          pointerEvents={mode === 'range' ? 'auto' : 'none'}
          accessibilityElementsHidden={mode !== 'range'}
          importantForAccessibility={mode === 'range' ? 'auto' : 'no-hide-descendants'}
        >
          <RangeChips
            choice={logRange}
            birth={baby?.birth != null}
            onChoose={(ch) => {
              haptic.select();
              choose(ch);
            }}
            onPick={() =>
              router.push({ pathname: '/pick-dates', params: { start: String(range.start), end: String(range.end) } })
            }
            dates={
              title === S.rangeTitle(range, now)
                ? `${days} days`
                : `${S.rangeTitle(range, now)}, ${days} ${days === 1 ? 'day' : 'days'}`
            }
          />
          <ScrollView contentContainerStyle={{ paddingHorizontal: SPACE.screen, paddingBottom: SPACE.end }}>
            {rangePage}
          </ScrollView>
        </Reanimated.View>
      </View>
    </View>
  );
}

/**
 * The range presets, one row of short chips (the chosen one solid ink), and a calendar button pinned at
 * the end that opens the Pick dates sheet: it never scrolls away, and goes solid when picked dates are shown.
 */
function RangeChips({
  choice,
  birth,
  dates,
  onChoose,
  onPick,
}: {
  choice: S.RangeChoice;
  birth: boolean;
  dates: string;
  onChoose: (c: S.RangeChoice) => void;
  onPick: () => void;
}) {
  const c = usePalette();
  const chips: { title: string; label: string; selected: boolean; onPress: () => void }[] = [
    ...S.LAST_DAYS.map((n) => ({
      title: `${n}d`,
      label: `Last ${n} days`,
      selected: 'last' in choice && choice.last === n,
      onPress: () => onChoose({ last: n }),
    })),
    {
      title: birth ? 'Since birth' : 'Everything',
      label: birth ? 'Since birth' : 'Everything',
      selected: 'since' in choice,
      onPress: () => onChoose({ since: 'birth' }),
    },
  ];
  const picked = 'start' in choice;
  const on = solid(c, c.ink);
  return (
    <View style={{ paddingBottom: SPACE.near }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: SPACE.screen }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingLeft: SPACE.screen,
            paddingRight: SPACE.near,
            gap: SPACE.near,
            paddingVertical: SPACE.near,
          }}
          accessibilityRole="radiogroup"
          accessibilityLabel="Range"
        >
          {chips.map((ch) => (
            <Chip key={ch.title} {...ch} />
          ))}
        </ScrollView>
        <Press
          onPress={onPick}
          accessibilityRole="button"
          accessibilityLabel="Pick dates"
          accessibilityState={{ selected: picked }}
          accessibilityHint="Opens a calendar to choose the first and last day"
          hitSlop={4}
          fill={picked ? { rest: on.fill, pressed: pressedSolid(c, c.ink) } : { rest: c.wash, pressed: c.hairline }}
          style={{
            minWidth: 44,
            minHeight: 44,
            paddingHorizontal: SPACE.inset,
            borderRadius: PILL,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: picked ? on.fill : c.wash,
          }}
        >
          <Icon name="calendar" role="solo" text="subheadline" color={picked ? on.ink : c.ink} />
        </Press>
      </View>
      <Text variant="footnote" tone="secondary" figures style={{ paddingHorizontal: SPACE.screen }}>
        {dates}
      </Text>
    </View>
  );
}

function Chip({
  title,
  label,
  selected,
  onPress,
}: {
  title: string;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const c = usePalette();
  const on = solid(c, c.ink);
  return (
    <Press
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      fill={selected ? { rest: on.fill, pressed: pressedSolid(c, c.ink) } : { rest: c.wash, pressed: c.hairline }}
      style={{
        minHeight: 44,
        paddingHorizontal: SPACE.group,
        borderRadius: PILL,
        justifyContent: 'center',
        backgroundColor: selected ? on.fill : c.wash,
      }}
    >
      <Text variant="subheadline" weight={selected ? 600 : 500} figures color={selected ? on.ink : c.ink}>
        {title}
      </Text>
    </Press>
  );
}
