// Months side by side: swipe for the month before or after, or use the arrows, which slide the same way. One swipe is
// one month, however fast: the pages follow the finger, and on letting go they either slide on to the next month
// (past a quarter of the width, or flicked) or back. Only three months are ever built (the one shown and its
// neighbours), each at its own place on one long row. Nothing past `latest` is built, so the next arrow and the swipe
// stop there.
import { type ReactNode, useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { PanResponder, View } from 'react-native';
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { haptic } from '../../ui/haptics';
import { RoundButton } from '../../ui/components';
import { SPRINGS } from '../../ui/physics';
import { SPACE, Text, useReduceMotion } from '../../ui/theme';
import { addMonths } from './days';

/** How many months on from `a` month `b` is. */
const monthsBetween = (a: number, b: number) => {
  const x = new Date(a);
  const y = new Date(b);
  return (y.getFullYear() - x.getFullYear()) * 12 + y.getMonth() - x.getMonth();
};

/** The month's name and arrows: as tall as the arrows. */
export const TITLE = 44;

export function MonthPager({
  month,
  onMonth,
  latest,
  height,
  below,
  above,
  children,
}: {
  /** The first of the month shown. */
  month: number;
  onMonth: (month: number) => void;
  /** The first of the last month there is to show. */
  latest: number;
  /** Room for the days, the same for every month, so the arrows under them never move under a tapping finger. */
  height?: number;
  /** The month's name and arrows under the days (History's strip, near the thumb) instead of over them. */
  below?: boolean;
  /** What sits over the pages and doesn't move with them: the weekday letters. */
  above?: ReactNode;
  children: (month: number) => ReactNode;
}) {
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const hasNext = addMonths(month, 1) <= latest;
  // Every month has its place on one long row, counted from the month the pager opened on, so the row never has to be
  // set back under a new month (which can show a frame of the wrong one). `x` is how far the row is slid.
  const [origin] = useState(month);
  const place = (m: number) => monthsBetween(origin, m);
  const x = useSharedValue(0);
  // The month the row is headed for, as its place: ahead of `month` between a tap and the redraw, so taps in quick
  // succession each count.
  const target = useSharedValue(0);
  const home = -place(month) * width;
  // The width known or changed: sit on the shown month.
  useLayoutEffect(() => {
    x.set(home);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width]);

  /** Slide one month back (-1) or on (1), or back to where it was (0), carrying the finger's speed. */
  const settle = useCallback(
    (n: -1 | 0 | 1, velocity = 0) => {
      // The new month is shown at once (its name, its arrows), and the row slides on to its place behind it: every
      // month keeps its place on the row, so the slide doesn't need to finish first, and a next swipe carries on.
      const t = target.get() + n;
      const next = t === target.get() || addMonths(origin, t) > latest ? target.get() : t;
      target.set(next);
      const to = -next * width;
      x.set(reduce ? to : withSpring(to, { ...SPRINGS.slide, velocity }));
      if (next !== place(month)) {
        haptic.select();
        onMonth(addMonths(origin, next));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [width, reduce, onMonth, month, x, target, origin, latest],
  );

  // Where the row was when the finger took it.
  const start = useSharedValue(0);
  const pan = useMemo(
    () =>
      PanResponder.create({
        // Sideways and clearly so: a tap stays the day's, an up-and-down stays the page's.
        onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        // Picked up from wherever the row is, even mid-slide.
        onPanResponderGrant: () => {
          start.set(x.get());
        },
        onPanResponderTerminationRequest: () => false,
        // Past the latest month the row only gives a little.
        onPanResponderMove: (_e, g) => {
          const at = start.get() + g.dx;
          x.set(!hasNext && at < home ? home + (at - home) / 4 : at);
        },
        // vx is points per millisecond; the spring wants points per second.
        onPanResponderRelease: (_e, g) => {
          const pulled = x.get() - home;
          const far = Math.abs(pulled) > width / 4 || Math.abs(g.vx) > 0.3;
          const toward = g.vx !== 0 && Math.abs(g.vx) > 0.3 ? g.vx : pulled;
          settle(!far ? 0 : toward > 0 ? -1 : hasNext ? 1 : 0, g.vx * 1000);
        },
        onPanResponderTerminate: () => settle(0),
      }),
    [x, start, home, hasNext, width, settle],
  );

  const row = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const pages = [addMonths(month, -1), month, ...(hasNext ? [addMonths(month, 1)] : [])];

  const title = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        height: TITLE,
        ...(below ? { marginTop: SPACE.near } : { marginBottom: SPACE.inset }),
      }}
    >
      <Text variant="body" weight={600} style={{ flex: 1 }} accessibilityRole="header">
        {new Date(month).toLocaleDateString([], { month: 'long', year: 'numeric' })}
      </Text>
      <View style={{ flexDirection: 'row', gap: SPACE.near }}>
        <RoundButton glyph="previous" label="Previous month" onPress={() => settle(-1)} />
        <RoundButton glyph="chevron" label="Next month" onPress={() => settle(1)} disabled={!hasNext} />
      </View>
    </View>
  );
  return (
    <View>
      {!below && title}
      {above}
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ overflow: 'hidden', height }}
        {...pan.panHandlers}
      >
        {/* The shown month lays out the height; its neighbours sit either side of it, out of view. */}
        <Reanimated.View style={row}>
          {pages.map((m) => (
            <View
              key={m}
              style={
                m === month
                  ? { left: place(m) * width }
                  : { position: 'absolute', top: 0, width, left: place(m) * width }
              }
              accessibilityElementsHidden={m !== month}
              importantForAccessibility={m === month ? 'auto' : 'no-hide-descendants'}
            >
              {(m === month || width > 0) && children(m)}
            </View>
          ))}
        </Reanimated.View>
      </View>
      {below && title}
    </View>
  );
}
