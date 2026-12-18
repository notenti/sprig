// The pieces the day timeline and the rhythm share: the screen's header, the night shading, the
// rail, the hour labels and the line at now.
import { router } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { pressedSolid } from '../../ui/palette';
import { Press } from '../../ui/press';
import Reanimated, { LayoutAnimationConfig, withSpring, withTiming } from 'react-native-reanimated';
import { MS, SPRINGS } from '../../ui/physics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Line, Rect } from 'react-native-svg';
import { time } from '../../data/format';
import {
  glyphSize,
  Icon,
  scaleFor,
  SIZES,
  solid,
  Text,
  usePalette,
  useReduceMotion,
  type Glyph,
  SPACE,
} from '../../ui/theme';
import { CLOCK, hourLabel, railX } from './model';

/** The clock's sizes, grown with the text size like @ScaledMetric. */
export function useClockSizes() {
  const { fontScale } = useWindowDimensions();
  return useMemo(() => {
    const k = Math.max(1, scaleFor(SIZES.body, fontScale));
    return {
      hourHeight: CLOCK.hourHeight * k,
      shortRow: CLOCK.shortRow * k,
      tallRow: CLOCK.tallRow * k,
      subRow: CLOCK.subRow * k,
      // Room for a row's lead glyph, beside body text.
      iconSlot: Math.max(24 * k, glyphSize({ role: 'lead' }, fontScale)),
      gutter: CLOCK.gutter * Math.min(k, 1.6),
    };
  }, [fontScale]);
}

/** A round button in a screen header. */
export function HeaderIcon({
  glyph,
  label,
  onPress,
  disabled,
  selected,
}: {
  glyph: Glyph;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
}) {
  const c = usePalette();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? { disabled } : { disabled, selected }}
      hitSlop={4}
      fill={
        selected
          ? { rest: solid(c, c.ink).fill, pressed: pressedSolid(c, c.ink) }
          : { rest: c.wash, pressed: c.hairline }
      }
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: selected ? solid(c, c.ink).fill : c.wash,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Icon name={glyph} role="solo" color={selected ? solid(c, c.ink).ink : c.ink} />
    </Press>
  );
}

/** A labelled button in the header, for anything a glyph alone wouldn't explain. */
/** A pill coming into the header (History's Today, once you've stepped off it) pops up from small; going, it shrinks away. */
const pillIn = () => {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.6 }] },
    animations: {
      opacity: withTiming(1, { duration: MS.fade }),
      transform: [{ scale: withSpring(1, SPRINGS.release) }],
    },
  };
};
const pillOut = () => {
  'worklet';
  return {
    initialValues: { opacity: 1, transform: [{ scale: 1 }] },
    animations: {
      opacity: withTiming(0, { duration: MS.fade }),
      transform: [{ scale: withSpring(0.6, SPRINGS.fold) }],
    },
  };
};

export function HeaderPill({ title, glyph, onPress }: { title: string; glyph: Glyph; onPress: () => void }) {
  const c = usePalette();
  const reduce = useReduceMotion();
  return (
    <Reanimated.View entering={reduce ? undefined : pillIn} exiting={reduce ? undefined : pillOut}>
      <Press
        onPress={onPress}
        accessibilityRole="button"
        fill={{ rest: c.wash, pressed: c.hairline }}
        style={{
          height: 44,
          paddingHorizontal: SPACE.group,
          borderRadius: 22,
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.near,
        }}
      >
        <Icon name={glyph} text="subheadline" color={c.ink} />
        <Text variant="subheadline" weight={600} color={c.ink}>
          {title}
        </Text>
      </Press>
    </Reanimated.View>
  );
}

/** Back and any buttons on the top row; the title under them, with `beside` on its right. */
/** A hairline under ScreenHeader once the content under it has scrolled, so rows aren't cut off flush against the title. */
export function useHeaderDivider() {
  const [divider, setDivider] = useState(false);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const scrolled = e.nativeEvent.contentOffset.y > 0;
    setDivider((was) => (was === scrolled ? was : scrolled));
  }, []);
  return { divider, scrollProps: { onScroll, scrollEventThrottle: 32 } };
}

export function ScreenHeader({
  title,
  children,
  beside,
  divider,
  onBack,
}: {
  title: string;
  children?: ReactNode;
  beside?: ReactNode;
  divider?: boolean;
  onBack?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const c = usePalette();
  return (
    <View style={{ paddingTop: insets.top + SPACE.near, paddingHorizontal: SPACE.screen, gap: SPACE.near }}>
      {divider && (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: StyleSheet.hairlineWidth,
            backgroundColor: c.hairline,
          }}
        />
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
        <HeaderIcon glyph="back" label="Back" onPress={onBack ?? (() => router.back())} />
        <View style={{ flex: 1 }} />
        {/* What's there when the screen opens is simply there; a pill that comes later pops in. */}
        <LayoutAnimationConfig skipEntering>{children}</LayoutAnimationConfig>
      </View>
      {/* No title: the page heads itself (a baby's details lead with their face and name). */}
      {(title !== '' || beside) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
          <Text
            variant="largeTitle"
            weight={700}
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ flex: 1 }}
          >
            {title}
          </Text>
          {beside}
        </View>
      )}
    </View>
  );
}

/** Night shading and the rail (solid up to `solidTo`, dashed after), as SVG. */
export function ClockBackdrop({
  width,
  y,
  gutter,
  solidTo,
  dayEnd,
}: {
  width: number;
  y: (hour: number) => number;
  gutter: number;
  solidTo: number;
  dayEnd: number;
}) {
  const c = usePalette();
  const x = railX(gutter);
  return (
    <>
      {CLOCK.night.map(([a, b]) => (
        <Rect
          key={a}
          x={x - 14}
          y={y(a)}
          width={Math.max(0, width - x + 14)}
          height={y(b) - y(a)}
          rx={6}
          fill={c.wash}
          fillOpacity={0.45}
        />
      ))}
      <Rect x={x - 0.75} y={0} width={1.5} height={solidTo} fill={c.hairline} />
      {solidTo < dayEnd && (
        <Line x1={x} y1={solidTo} x2={x} y2={dayEnd} stroke={c.hairline} strokeWidth={1.5} strokeDasharray="3 4" />
      )}
    </>
  );
}

/** The berry line at now, across the gutter to the rail. */
export function NowLine({ y, gutter }: { y: number; gutter: number }) {
  const c = usePalette();
  return <Rect x={gutter + 2} y={y - 1} width={railX(gutter) - gutter + 6} height={2} rx={1} fill={c.ink} />;
}

/** "12 am" to "12 am" down the gutter; the one under the now label hides. */
export function HourLabels({
  y,
  gutter,
  nowY,
  now,
  dimAfterNow,
}: {
  y: (hour: number) => number;
  gutter: number;
  nowY: number | null;
  now: number;
  dimAfterNow?: boolean;
}) {
  const c = usePalette();
  return (
    <>
      {Array.from({ length: 25 }, (_, h) => {
        const top = y(h);
        if (nowY !== null && Math.abs(top - nowY) < 14) return null;
        const future = dimAfterNow && nowY !== null && top > nowY;
        return (
          <Text
            key={h}
            variant="caption"
            weight={500}
            figures
            color={future ? c.tertiary : c.secondary}
            importantForAccessibility="no"
            accessibilityElementsHidden
            style={{
              position: 'absolute',
              left: 0,
              width: gutter,
              top: top - 8,
              textAlign: 'right',
            }}
          >
            {hourLabel(h)}
          </Text>
        );
      })}
      {nowY !== null && (
        <Text
          variant="caption"
          weight={700}
          figures
          color={c.ink}
          numberOfLines={1}
          adjustsFontSizeToFit
          accessibilityLabel={`Now, ${time(now)}`}
          style={{
            position: 'absolute',
            left: 0,
            width: gutter,
            top: nowY - 8,
            textAlign: 'right',
            backgroundColor: c.paper,
          }}
        >
          {time(now).replace(/\s?[AP]M$/i, '')}
        </Text>
      )}
    </>
  );
}
