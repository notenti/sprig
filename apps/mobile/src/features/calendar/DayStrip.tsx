// History's day has its week over it: seven days, the one shown solid ink, a dot under each day something was logged.
// Tap a day to open it. Pull the handle under the week down (or tap it) and the week unfolds in place into its whole
// month, the week sliding to its row as the rows around it are uncovered (ui skill §9); swipe or the arrows for
// another month, tap a day, and it folds back to that day's week. Days still to come can't be picked.
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { startOfDay } from '../../data/queries';
import { haptic } from '../../ui/haptics';
import { SPRINGS } from '../../ui/physics';
import { SPACE, usePalette, useReduceMotion } from '../../ui/theme';
import { DayGrid, ROW, Weekdays } from './DayGrid';
import { firstWeekday, monthDays, monthOf, rowOf, weekdayNames, weeksIn } from './days';
import { MonthPager, TITLE } from './MonthPager';

/** The handle's touch target, and the line drawn in it. */
const HANDLE = 24;

export function DayStrip({
  day,
  now,
  logged,
  onPick,
  onOpen,
}: {
  /** The day History shows. */
  day: number;
  now: number;
  logged: Set<number>;
  onPick: (day: number) => void;
  /** The month is open: History keeps a sideways swipe for the months, not for going back. */
  onOpen?: (open: boolean) => void;
}) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const fw = firstWeekday();
  const names = useMemo(() => weekdayNames(fw), [fw]);
  const today = startOfDay(now);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => monthOf(day));
  const home = monthOf(day);
  const row = rowOf(home, day, fw);

  // 0 is the week, 1 the month. Opening rides the tiles' spring; folding the fold's, so nothing bounces back.
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = reduce ? (open ? 1 : 0) : withSpring(open ? 1 : 0, open ? SPRINGS.tile : SPRINGS.fold);
  }, [open, reduce, p]);
  // The month's height follows the month shown: a four-week February is shorter than a six-week month.
  const full = useSharedValue(weeksIn(month, fw) * ROW + SPACE.near + TITLE);
  const shown = open ? month : home;
  useEffect(() => {
    const to = weeksIn(shown, fw) * ROW + SPACE.near + TITLE;
    full.value = reduce ? to : withSpring(to, SPRINGS.tile);
  }, [shown, fw, reduce, full]);
  const clip = useAnimatedStyle(() => ({ height: ROW + Math.max(0, p.value) * (full.value - ROW) }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: -row * ROW * (1 - Math.min(1, p.value)) }] }));

  const toggle = (to: boolean) => {
    if (to === open) return;
    haptic.select();
    if (to) setMonth(home);
    setOpen(to);
    onOpen?.(to);
  };
  const pick = (d: number) => {
    haptic.select();
    onPick(d);
    if (open) toggle(false);
  };
  const look = (m: number) => (d: number) => {
    const future = d > today;
    return {
      fill: d === day ? ('solid' as const) : undefined,
      dot: logged.has(d),
      today: d === today,
      muted: future || (open && monthOf(d) !== m),
      disabled: future,
    };
  };

  // The handle: a tap, or a pull down to open and up to close.
  const pull = useRef<number | null>(null);

  return (
    <View style={{ paddingHorizontal: SPACE.screen, paddingTop: SPACE.near }}>
      <Weekdays names={names} />
      <Reanimated.View style={[{ overflow: 'hidden' }, clip]}>
        {/* The week is its month's row, slid up to the top; opening slides it back down to its place. */}
        <Reanimated.View style={slide}>
          {open ? (
            <MonthPager month={month} onMonth={setMonth} latest={monthOf(today)} below>
              {(m) => <DayGrid days={monthDays(m, fw)} look={look(m)} onTap={pick} />}
            </MonthPager>
          ) : (
            <DayGrid days={monthDays(home, fw)} look={look(home)} onTap={pick} shownRows={[row, row]} />
          )}
        </Reanimated.View>
      </Reanimated.View>
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={open ? 'Show the week' : 'Show the month'}
        onAccessibilityTap={() => toggle(!open)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => {
          pull.current = e.nativeEvent.pageY;
        }}
        onResponderRelease={(e) => {
          const dy = pull.current === null ? 0 : e.nativeEvent.pageY - pull.current;
          pull.current = null;
          toggle(Math.abs(dy) < 12 ? !open : dy > 0);
        }}
        style={{ height: HANDLE, alignItems: 'center', justifyContent: 'center' }}
      >
        <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: c.hairline }} />
      </View>
    </View>
  );
}
