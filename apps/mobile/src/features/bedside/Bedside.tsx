// Bedside: one dark screen for a feed in the night, opened from Today's menu. Always in Midnight, whatever
// Appearance says, and the screen stays awake while it's open. Between feeds it shows how long since the last
// feed and the side up next, and a tap anywhere starts that side (or, fed only bottles lately, opens a bottle). While a feed runs it shows its clock, with
// the other side and Done. Starting, switching and finishing go through the tracker like Today's Feed block,
// so the widgets, the Live Activity and Android's feed notification follow.
import { router } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useMemo, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { MS, PRESS_SCALE } from '../../ui/physics';
import { Press } from '../../ui/press';
import Reanimated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clock, sinceFigure, time } from '../../data/format';
import { useEntries } from '../../data/log';
import { feedingLabel, lastSide, nextStartSide, other, runningSide, sideName, totalSeconds } from '../../data/model';
import { activeFeed, lastEvent, lastFinishedFeed, recentFeeding, runningEvent } from '../../data/queries';
import { useSettings } from '../../data/settings';
import type { EventEntry, FeedEntry, Side } from '../../data/schema';
import * as Tracker from '../../data/tracker';
import { ButtonLabel, LineButton, useNow } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { tint } from '../../ui/palette';
import {
  BEDSIDE_FIGURE,
  Icon,
  MidnightScope,
  sideColor,
  solid,
  Text,
  TILE,
  usePalette,
  useReduceMotion,
  SPACE,
} from '../../ui/theme';

export function Bedside() {
  return (
    <MidnightScope>
      <Screen />
    </MidnightScope>
  );
}

const FIGURE = BEDSIDE_FIGURE;

function Screen() {
  useKeepAwake();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const log = useEntries();
  const said = useSettings().feeding;
  const now = useNow(60_000);
  const t = useMemo(
    () => ({
      feed: activeFeed(log),
      lastFeed: lastFinishedFeed(log),
      lastBottle: lastEvent(log, 'bottle'),
      bottle: runningEvent(log, 'bottle'),
      bottles: recentFeeding(log, now, said) === 'bottles',
    }),
    [log, said, now],
  );
  // Opened by a link, nothing is under it: go to Today.
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const state = t.feed ? 'feed' : t.bottle ? 'bottle' : 'idle';

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.paper,
        paddingTop: insets.top + SPACE.near,
        paddingBottom: insets.bottom + SPACE.group,
        paddingHorizontal: SPACE.screen,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <LineButton
          onPress={close}
          style={{ paddingHorizontal: SPACE.group }}
          accessibilityLabel="Close bedside"
          accessibilityHint="Back to Today"
        >
          <ButtonLabel title="Close" glyph="close" />
        </LineButton>
      </View>
      <Fade key={state}>
        {t.feed ? (
          <Feeding feed={t.feed} />
        ) : t.bottle ? (
          <Bottle bottle={t.bottle} />
        ) : (
          <Idle lastFeed={t.lastFeed} lastBottle={t.lastBottle} bottles={t.bottles} />
        )}
      </Fade>
    </View>
  );
}

/** A small fade as the screen goes from idle to feeding and back; none under Reduce Motion. */
function Fade({ children }: { children: ReactNode }) {
  const reduce = useReduceMotion();
  return (
    <Reanimated.View entering={reduce ? undefined : FadeIn.duration(MS.fade)} style={{ flex: 1 }}>
      {children}
    </Reanimated.View>
  );
}

/** The big figure, with a line over it and one under it. */
function Figure({
  over,
  overColor,
  figure,
  under,
}: {
  over: string;
  overColor?: string;
  figure: string;
  under: string;
}) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE.part }}>
      <Text variant="title3" weight={600} color={overColor} numberOfLines={1}>
        {over}
      </Text>
      <Text size={FIGURE} weight={600} figures numberOfLines={1} adjustsFontSizeToFit>
        {figure}
      </Text>
      <Text variant="subheadline" tone="secondary" figures numberOfLines={1}>
        {under}
      </Text>
    </View>
  );
}

// MARK: Between feeds

/**
 * Since the last feed or bottle (a bottle counts as a feed but doesn't change the side), and a tap anywhere starts the
 * side up next; fed only bottles lately (recentFeeding), a tap anywhere opens a bottle instead.
 */
function Idle({
  lastFeed,
  lastBottle,
  bottles,
}: {
  lastFeed: FeedEntry | undefined;
  lastBottle: EventEntry | undefined;
  bottles: boolean;
}) {
  const c = usePalette();
  const now = useNow(15_000);
  const next = nextStartSide(lastFeed);
  const color = bottles ? c.heather : sideColor(c, next);
  const { fill, ink } = solid(c, color);
  const bottleIsLatest = !!lastBottle && lastBottle.at > (lastFeed?.at ?? 0);
  const at = bottleIsLatest ? lastBottle.at : lastFeed?.at;
  const under = at === undefined ? 'No feeds yet' : `${bottleIsLatest ? 'Bottle' : 'Last fed'} at ${time(at)}`;
  const start = () => {
    if (bottles) return router.push({ pathname: '/event', params: { kind: 'bottle' } });
    Tracker.start(next);
    haptic.act();
  };
  return (
    <Pressable
      onPress={start}
      accessibilityRole="button"
      accessibilityLabel={bottles ? 'Log a bottle' : `Start ${sideName(next).toLowerCase()} side`}
      accessibilityHint={at === undefined ? 'First feed' : `${sinceFigure(at, now)} since the last feed`}
      style={{ flex: 1 }}
    >
      <Figure over="Since feed" figure={at === undefined ? '—' : sinceFigure(at, now)} under={under} />
      <View style={{ gap: SPACE.near }}>
        <View
          style={{
            height: 96,
            borderRadius: TILE,
            backgroundColor: fill,
            borderWidth: 1.5,
            borderColor: color,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: SPACE.near,
          }}
        >
          <Icon name={bottles ? 'bottle' : 'play'} role="lead" color={ink} />
          <Text variant="title2" weight={600} color={ink}>
            {bottles ? 'Bottle' : `Start ${sideName(next)}`}
          </Text>
        </View>
        <Text variant="footnote" tone="secondary" style={{ textAlign: 'center' }}>
          {bottles ? 'Tap anywhere to log a bottle' : 'Tap anywhere to start'}
        </Text>
      </View>
    </Pressable>
  );
}

// MARK: While a feed runs

/** The feed's clock, with the other side (or Resume, when paused) and Done. */
function Feeding({ feed }: { feed: FeedEntry }) {
  const c = usePalette();
  const now = useNow(1000);
  const running = runningSide(feed);
  // Paused: resume where it stopped. Running: switch to the other side.
  const to: Side = running ? other(running) : (lastSide(feed) ?? 'left');
  const toColor = sideColor(c, to);
  const done = () => {
    Tracker.finish();
    haptic.logged();
  };
  return (
    <View style={{ flex: 1 }}>
      <Figure
        over={feedingLabel(feed)}
        overColor={running ? sideColor(c, running) : undefined}
        figure={clock(totalSeconds(feed, now))}
        under={`Started ${time(feed.at)}`}
      />
      <View style={{ flexDirection: 'row', gap: SPACE.near }}>
        <Big
          onPress={() => {
            Tracker.start(to);
            haptic.act();
          }}
          background={tint(toColor)}
          label={running ? `Switch to ${sideName(to)}` : `Resume ${sideName(to)}`}
          color={toColor}
          glyph={running ? 'switchSides' : 'play'}
          hint={
            running ? `Pauses ${sideName(running).toLowerCase()} and starts ${sideName(to).toLowerCase()}` : undefined
          }
        />
        <Big
          onPress={done}
          background={solid(c, c.ink).fill}
          label="Done"
          color={solid(c, c.ink).ink}
          glyph="check"
          hint={`Saves the feed, started ${time(feed.at)}`}
        />
      </View>
    </View>
  );
}

/** A bottle timer is running (started from Today): its clock, and Done opens its sheet for the amount. */
function Bottle({ bottle }: { bottle: EventEntry }) {
  const c = usePalette();
  const now = useNow(1000);
  return (
    <View style={{ flex: 1 }}>
      <Figure
        over="Bottle"
        overColor={c.heather}
        figure={clock((now - bottle.at) / 1000)}
        under={`Started ${time(bottle.at)}`}
      />
      <Big
        onPress={() => router.push({ pathname: '/event', params: { id: bottle.id } })}
        background={solid(c, c.ink).fill}
        label="Done"
        color={solid(c, c.ink).ink}
        glyph="check"
        hint="Stops the timer and asks how much was fed"
      />
    </View>
  );
}

function Big(p: {
  onPress: () => void;
  background: string;
  label: string;
  color: string;
  glyph: 'check' | 'play' | 'switchSides';
  hint?: string;
}) {
  return (
    <Press
      scale={PRESS_SCALE.tile}
      onPress={p.onPress}
      accessibilityRole="button"
      accessibilityLabel={p.label}
      accessibilityHint={p.hint}
      style={{
        flex: 1,
        height: 96,
        borderRadius: TILE,
        backgroundColor: p.background,
        alignItems: 'center',
        justifyContent: 'center',
        gap: SPACE.near,
      }}
    >
      <Icon name={p.glyph} role="solo" text="subheadline" color={p.color} />
      <Text variant="body" weight={600} color={p.color} numberOfLines={1}>
        {p.label}
      </Text>
    </Press>
  );
}
