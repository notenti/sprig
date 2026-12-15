// "While you were away": when the app opens after three hours or more, a sheet rises over Today with what was
// logged meanwhile: the feeds (the last one's time and side), the diapers and the sleep. One row each, like Today
// so far's rows, and Got it. A tap outside it or a swipe down puts it away too (data/away.ts says when it shows).
// It waits for Today: opened on another screen, it shows on coming back.
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Modal, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Reanimated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { SPRINGS } from '../../ui/physics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { awaySummary, dismissAway, useAway, type AwaySummary } from '../../data/away';
import { dateTime, duration, time } from '../../data/format';
import { useEntries } from '../../data/log';
import { diaperKind } from '../../data/model';
import { startOfDay } from '../../data/queries';
import { tint } from '../../ui/palette';
import { DiaperGlyph, Hairline, LineButton } from '../../ui/components';
import { Icon, sideColor, solid, Text, TILE, usePalette, useReduceMotion } from '../../ui/theme';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function AwayNote() {
  const w = useAway();
  const log = useEntries();
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const s = useMemo(() => (w ? awaySummary(log, w) : null), [log, w]);
  if (!w || !s || !focused) return null;
  return <AwaySheet from={w.from} to={w.to} s={s} />;
}

function AwaySheet({ from, to, s }: { from: number; to: number; s: AwaySummary }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  // 0 hidden, 1 shown; the sheet's drag down, in points.
  const shown = useSharedValue(reduce ? 1 : 0);
  const drag = useSharedValue(0);
  const height = useSharedValue(600);
  const since = from >= startOfDay(to) ? time(from) : dateTime(from);
  const rows = [feedRow(s), diaperRow(s), sleepRow(s)].filter((r) => r !== null);

  const close = useCallback(() => {
    if (reduce) return dismissAway();
    shown.set(withTiming(0, { duration: 200 }, (done) => done && runOnJS(dismissAway)()));
  }, [reduce, shown]);

  const onShow = () => {
    if (!reduce) shown.set(withSpring(1, SPRINGS.arrive));
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => {
          drag.set(Math.max(0, g.dy));
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 80 || g.vy > 0.8) close();
          else drag.set(reduce ? 0 : withSpring(0, SPRINGS.slide));
        },
        onPanResponderTerminate: () => drag.set(reduce ? 0 : withSpring(0, SPRINGS.slide)),
      }),
    [close, drag, reduce],
  );

  const scrim = useAnimatedStyle(() => ({ opacity: shown.value }));
  const sheet = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - shown.value) * height.value + drag.value }],
  }));

  return (
    <Modal
      transparent
      visible
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={onShow}
      onRequestClose={close}
    >
      <Reanimated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, scrim]}>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityRole="button" accessibilityLabel="Close" />
      </Reanimated.View>
      <Reanimated.View
        accessibilityViewIsModal
        onLayout={(e) => height.set(e.nativeEvent.layout.height)}
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: c.paper,
            borderTopLeftRadius: TILE * 1.5,
            borderTopRightRadius: TILE * 1.5,
            paddingHorizontal: 20,
            paddingBottom: Math.max(insets.bottom, 16) + 4,
          },
          sheet,
        ]}
      >
        {/* The grabber and heading: drag them down to put the sheet away. */}
        <View {...pan.panHandlers}>
          <View style={{ alignItems: 'center', paddingTop: 8, paddingBottom: 14 }}>
            <View
              style={{
                width: 36,
                height: 5,
                borderRadius: 3,
                backgroundColor: c.hairline,
              }}
            />
          </View>
          <Text variant="title2" weight={700} accessibilityRole="header">
            While you were away
          </Text>
          <Text variant="subheadline" tone="secondary" figures style={{ marginTop: 2, paddingBottom: 10 }}>
            Since {since}
          </Text>
        </View>
        {rows.map((r, i) => (
          <View key={r.key}>
            {i > 0 && <Hairline inset={58} />}
            <View
              accessible
              accessibilityLabel={`${r.title}: ${r.figure}. ${r.spoken}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingVertical: 11,
                gap: 14,
              }}
            >
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: r.badge ? tint(c[r.badge]) : c.wash,
                }}
              >
                {r.glyph}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="subheadline" weight={600}>
                  {r.title}
                </Text>
                <Text variant="footnote" tone="secondary" figures>
                  {r.detail}
                </Text>
              </View>
              <Text variant="title3" weight={600} figures>
                {r.figure}
              </Text>
            </View>
          </View>
        ))}
        <LineButton look={{ kind: 'solid', color: c.ink }} onPress={close} style={{ marginTop: 16, minHeight: 52 }}>
          <Text variant="body" weight={600} color={solid(c, c.ink).ink} style={{ textAlign: 'center' }}>
            Got it
          </Text>
        </LineButton>
      </Reanimated.View>
    </Modal>
  );
}

type Row = {
  key: string;
  badge: 'heather' | 'rain' | 'bark' | 'iris' | null;
  glyph: ReactNode;
  title: string;
  figure: string;
  detail: ReactNode;
  spoken: string;
};

function feedRow(s: AwaySummary): Row | null {
  const last = s.lastFeed;
  if (!last) return null;
  const at = `Last ${last.bottle ? 'a bottle ' : ''}at ${time(last.at)}`;
  return {
    key: 'feed',
    badge: last.bottle ? ('heather' as const) : null,
    glyph: <FeedGlyph bottle={last.bottle} />,
    title: 'Feeds',
    figure: String(s.feeds),
    detail: last.side ? (
      <>
        {at}, ended <SideWord side={last.side} />
      </>
    ) : (
      at
    ),
    spoken: `${at}${last.side ? `, ended ${last.side}` : ''}`,
  };
}

function diaperRow(s: AwaySummary): Row | null {
  if (s.diapers + s.potty === 0) return null;
  const outcome = [s.pee ? `${s.pee} pee` : null, s.poop ? `${s.poop} poop` : null].filter(Boolean).join(', ') || 'Dry';
  const detail = s.potty && s.diapers ? `${outcome} · ${plural(s.potty, 'potty trip')}` : outcome;
  const kind = diaperKind({ pee: s.pee > 0, poop: s.poop > 0 });
  return {
    key: 'diaper',
    badge: (kind === 'poop' ? 'bark' : kind === 'dry' ? 'iris' : 'rain') as Row['badge'],
    glyph: <DiaperGlyph kind={kind} role="lead" text="body" />,
    title: s.diapers ? 'Diapers' : 'Potty',
    figure: String(s.diapers || s.potty),
    detail,
    spoken: detail,
  };
}

function sleepRow(s: AwaySummary): Row | null {
  if (s.sleeps === 0) return null;
  const finished = s.sleeps - (s.asleepSince !== null ? 1 : 0);
  const detail = [
    s.asleepSince !== null
      ? `Asleep since ${time(s.asleepSince)}`
      : s.wokeAt !== null
        ? `Woke at ${time(s.wokeAt)}`
        : null,
    finished > 1 ? `${finished} sleeps` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    key: 'sleep',
    badge: null,
    glyph: <Icon name="sleep" role="lead" text="body" />,
    title: 'Sleep',
    figure: s.sleptSec > 0 ? duration(s.sleptSec) : '—',
    detail,
    spoken: detail,
  };
}

function FeedGlyph({ bottle }: { bottle: boolean }) {
  const c = usePalette();
  return bottle ? (
    <Icon name="bottle" role="lead" text="body" color={c.heather} />
  ) : (
    <Icon name="nursing" role="lead" text="body" />
  );
}

function SideWord({ side }: { side: 'left' | 'right' }) {
  const c = usePalette();
  return (
    <Text variant="footnote" weight={600} color={sideColor(c, side)}>
      {side}
    </Text>
  );
}
