// Today's Sleep, under Diaper. Feed knows which side is next and Diaper what was in it; Sleep knows whether the next
// sleep is a nap or the night, and when a nap is likely, from this baby's own last week (data/sleep.ts).
//
// Awake, the big tile starts it now: Start nap by day, Bedtime in the evening, Back to sleep after a night waking (the
// same nap-or-night rule History uses; the entry is an ordinary sleep either way). Earlier unfolds a ruler under the
// row to say it began a few minutes ago. Asleep, the sleep lives here, as a running feed does: its clock in an outlined
// tile, Woke up on the heading where Feed has Done, and Change unfolds when it began, how it's going and where. Just
// ended (here, or by a feed or a diaper), the heading says how long for a few seconds, with Keep sleeping.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { interpolateColor, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { clock, duration, time } from '../../data/format';
import { elapsed } from '../../data/model';
import type { Entry, EventEntry } from '../../data/schema';
import { sleepName, placeTitle } from '../../data/describe';
import { isNight, lastWake, nextNap, typicalDay, clockTime, isSleep, lastSleep } from '../../data/sleep';
import * as Tracker from '../../data/tracker';
import { ButtonLabel, LineButton, SectionHead, useNow } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { pressedSolid, tint } from '../../ui/palette';
import { Press } from '../../ui/press';
import { Box, FoldGlyph, JoinedTo, Roll, UnderPanel, useHold, useLinger } from '../../ui/unfold';
import { Icon, solid, Text, TILE, TILE_H, usePalette, SPACE } from '../../ui/theme';
import { EarlierPanel, TimerUnfold } from './Unfolds';

/** The big tap tiles' height, as Feed's and Diaper's. */
/** How long ago a night sleep can have ended and still make this "back to sleep" rather than bedtime. */
const NIGHT_WAKING_MS = 4 * 3600_000;
/** How far back to look for tonight's bedtime. */
const TONIGHT_MS = 12 * 3600_000;

type Props = {
  log: Entry[];
  running: EventEntry | undefined;
  /** A sleep that just ended (Woke up here, or a feed or diaper ended it): the heading says how long, with Keep sleeping. */
  woke: Tracker.Woke | null;
  onKeepSleeping: () => void;
  /** Woke up was tapped here. */
  onWoke: (w: Tracker.Woke) => void;
  /** A sleep set going again from Today so far: Undo on the heading for a few seconds. */
  resumed: Tracker.Resumed | null;
  onUnresume: () => void;
};

export function SleepSection(p: Props) {
  const c = usePalette();
  const now = useNow(p.running ? 1000 : 30_000);
  const [opened, setOpened] = useState<'earlier' | 'change' | null>(null);
  // Starting or ending a sleep folds whatever was open.
  const runningId = p.running?.id ?? null;
  const [openFor, setOpenFor] = useState(runningId);
  if (openFor !== runningId) {
    setOpenFor(runningId);
    setOpened(null);
  }

  const ended = p.woke && !p.running ? p.log.find((e) => e.id === p.woke!.id) : undefined;
  const s = sleepState(p.log, now);

  const woke = () => {
    if (!p.running) return;
    const at = Date.now();
    Tracker.stopTimer('sleep', at);
    haptic.logged();
    p.onWoke({ id: p.running.id, at });
  };

  const heading = p.running ? (
    <SectionHead title={isNight(p.running.at) ? 'Night sleep' : 'Napping'} inline>
      <View style={{ flexDirection: 'row', gap: SPACE.near }}>
        {p.resumed && (
          <LineButton
            style={{ height: 44, paddingVertical: 0, paddingHorizontal: SPACE.group, borderRadius: 10 }}
            onPress={() => {
              haptic.undo();
              p.onUnresume();
            }}
            accessibilityHint="The sleep ends where it had"
          >
            <ButtonLabel title="Undo" />
          </LineButton>
        )}
        <LineButton
          look={{ kind: 'solid', color: c.ink }}
          style={{ height: 44, paddingVertical: 0, paddingHorizontal: SPACE.group, borderRadius: 10 }}
          onPress={woke}
          accessibilityLabel="Baby woke up"
          accessibilityHint={`Ends the sleep, started ${time(p.running.at)}`}
        >
          <ButtonLabel title="Woke up" color={solid(c, c.ink).ink} />
        </LineButton>
      </View>
    </SectionHead>
  ) : ended && ended.kind === 'sleep' ? (
    <SectionHead
      title={`${sleepName(ended)} · ${duration((ended.durationSeconds ?? 0) || elapsed(ended, now))}`}
      inline
    >
      <LineButton
        style={{ height: 44, paddingVertical: 0, paddingHorizontal: SPACE.group, borderRadius: 10 }}
        onPress={() => {
          haptic.undo();
          p.onKeepSleeping();
        }}
        accessibilityHint="Baby is still asleep: the sleep keeps going"
      >
        <ButtonLabel title="Keep sleeping" />
      </LineButton>
    </SectionHead>
  ) : (
    <SectionHead title="Sleep" sub={s.line} inline />
  );

  // What's open grows out of its tile as one shape, as Feed's halves do (UnderPanel): Change out of the running clock,
  // Earlier out of its own tile. The running clock and Earlier also open on a touch and hold, the old sleep card's way.
  const joined = useLinger(opened);
  const [pressing, setPressing] = useState<'clock' | 'earlier' | null>(null);
  const [row, setRow] = useState(0);
  const [bigW, setBigW] = useState(0);
  const growth = useSharedValue(0);
  const toggle = (k: 'earlier' | 'change') => setOpened((o) => (o === k ? null : k));
  const clockHold = useHold(() => toggle('change'), {
    charging: opened === null,
    onPressIn: () => setPressing('clock'),
    onPressOut: () => setPressing(null),
  });
  const earlierHold = useHold(() => toggle('earlier'), {
    charging: opened === null,
    onPressIn: () => setPressing('earlier'),
    onPressOut: () => setPressing(null),
  });
  const joinedAt =
    joined === 'earlier' || (!joined && pressing === 'earlier') ? 'earlier' : joined || pressing ? 'clock' : null;
  const smallLeft = bigW + SPACE.near;
  const smallW = Math.max(0, row - smallLeft);
  // Its controls take the sleep's color, as Feed's half takes its side's.
  const half = { fill: tint(c.dusk), ink: c.dusk };
  // The outline says it's live; as the clock's half grows out of it, it fades on the frames the corners square off, so
  // the two end as one tinted shape.
  const clockJoined = joinedAt === 'clock';
  const outline = useAnimatedStyle(() => ({
    borderColor: interpolateColor(clockJoined ? growth.value : 0, [0, TILE], [c.dusk, c.dusk + '00']),
  }));

  return (
    <View>
      {heading}
      <View style={{ flexDirection: 'row', gap: SPACE.near }} onLayout={(e) => setRow(e.nativeEvent.layout.width)}>
        {p.running ? (
          <>
            <View key="running" style={{ flex: 2.2 }} onLayout={(e) => setBigW(e.nativeEvent.layout.width)}>
              <JoinedTo growth={joinedAt === 'clock' ? growth : null}>
                <Box
                  style={[
                    { height: TILE_H, borderRadius: TILE, borderWidth: 2, backgroundColor: tint(c.dusk) },
                    outline,
                  ]}
                >
                  <Pressable
                    onPress={() => toggle('change')}
                    {...clockHold}
                    accessibilityRole="button"
                    accessibilityLabel={`${isNight(p.running.at) ? 'Night sleep' : 'Napping'}, ${duration(elapsed(p.running, now))}`}
                    accessibilityHint="Tap or touch and hold to change when it began, how it's going and where"
                    accessibilityState={{ expanded: opened === 'change' }}
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: SPACE.inset,
                      paddingHorizontal: SPACE.group,
                    }}
                  >
                    {/* The moon rolls to the fold chevron while its half is open, as Feed's play does. */}
                    <Roll
                      index={opened === 'change' ? 1 : 0}
                      items={[
                        <Icon key="sleep" name="sleep" role="lead" text="title3" color={c.dusk} />,
                        <FoldGlyph key="fold" role="lead" text="title3" color={c.dusk} />,
                      ]}
                    />
                    <View style={{ flexShrink: 1 }}>
                      <Text size={28} weight={600} figures color={c.dusk} numberOfLines={1}>
                        {clock(elapsed(p.running, now))}
                      </Text>
                      <Text variant="footnote" numberOfLines={1}>
                        {`Since ${time(p.running.at)}${p.running.place ? ` · ${placeTitle(p.running.place).toLowerCase()}` : ''}`}
                      </Text>
                    </View>
                  </Pressable>
                </Box>
              </JoinedTo>
            </View>
            <SmallTile
              glyph="edit"
              title={opened === 'change' ? 'Done' : 'Change'}
              onPress={() => toggle('change')}
              hint="Changes when it began, how it's going and where"
            />
          </>
        ) : (
          <>
            <View key="rest" style={{ flex: 2.2 }} onLayout={(e) => setBigW(e.nativeEvent.layout.width)}>
              <Press
                give="scale"
                fill={{ rest: solid(c, c.dusk).fill, pressed: pressedSolid(c, c.dusk) }}
                onPress={() => {
                  Tracker.startTimer('sleep', Date.now());
                  haptic.logged();
                }}
                accessibilityRole="button"
                accessibilityLabel={s.start}
                accessibilityValue={s.awake ? { text: s.awake } : undefined}
                accessibilityHint="Starts the sleep timer now"
                style={{
                  height: TILE_H,
                  borderRadius: TILE,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: SPACE.near,
                  paddingHorizontal: SPACE.group,
                }}
              >
                <Icon name="sleep" role="lead" color={solid(c, c.dusk).ink} />
                <View style={{ flexShrink: 1 }}>
                  <Text size={19} weight={600} color={solid(c, c.dusk).ink} numberOfLines={1}>
                    {s.start}
                  </Text>
                  {s.awake && (
                    <Text
                      variant="footnote"
                      figures
                      color={solid(c, c.dusk).ink}
                      style={{ opacity: c.night ? 1 : 0.8 }}
                      numberOfLines={1}
                    >
                      {s.awake}
                    </Text>
                  )}
                </View>
              </Press>
            </View>
            <View style={{ flex: 1 }}>
              <JoinedTo growth={joinedAt === 'earlier' ? growth : null}>
                <Box style={{ height: TILE_H, borderRadius: TILE, backgroundColor: tint(c.dusk) }}>
                  <Pressable
                    onPress={() => {
                      haptic.act();
                      toggle('earlier');
                    }}
                    {...earlierHold}
                    accessibilityRole="button"
                    accessibilityLabel={opened === 'earlier' ? 'Cancel' : 'Earlier'}
                    accessibilityHint="Picks how many minutes ago the baby fell asleep"
                    accessibilityState={{ expanded: opened === 'earlier' }}
                    style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE.part }}
                  >
                    <Icon
                      name={opened === 'earlier' ? 'close' : 'history'}
                      role="solo"
                      text="subheadline"
                      color={c.dusk}
                    />
                    <Text variant="subheadline" color={c.night ? c.dusk : c.ink} numberOfLines={1}>
                      {opened === 'earlier' ? 'Cancel' : 'Earlier'}
                    </Text>
                  </Pressable>
                </Box>
              </JoinedTo>
            </View>
          </>
        )}
      </View>
      <UnderPanel
        open={opened !== null}
        pressed={!!pressing && opened === null}
        growth={growth}
        fill={half.fill}
        left={joinedAt === 'earlier' ? smallLeft : 0}
        width={joinedAt === 'earlier' ? smallW : joinedAt ? bigW : 0}
        row={row}
      >
        {joined === 'earlier' && !p.running && (
          <EarlierPanel
            surface={half}
            label="Fell asleep"
            button={(at) => `Asleep since ${at}`}
            run={(at) => {
              Tracker.startTimer('sleep', at);
              setOpened(null);
            }}
          />
        )}
        {joined === 'change' && p.running && <TimerUnfold running={p.running} surface={half} bare />}
      </UnderPanel>
    </View>
  );
}

/** Earlier, or Change: the smaller tile beside the big one, tinted sleep blue. */
function SmallTile(p: { glyph: 'history' | 'edit' | 'close'; title: string; onPress: () => void; hint: string }) {
  const c = usePalette();
  return (
    <Press
      give="scale"
      fill={{ rest: tint(c.dusk), pressed: tint(c.dusk, true) }}
      onPress={() => {
        haptic.act();
        p.onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={p.title}
      accessibilityHint={p.hint}
      style={{
        flex: 1,
        height: TILE_H,
        borderRadius: TILE,
        alignItems: 'center',
        justifyContent: 'center',
        gap: SPACE.part,
      }}
    >
      <Icon name={p.glyph} role="solo" text="subheadline" color={c.dusk} />
      <Text variant="subheadline" color={c.night ? c.dusk : c.ink} numberOfLines={1}>
        {p.title}
      </Text>
    </Press>
  );
}

/**
 * What the Sleep section says while the baby is awake: the big tile's word and how long the baby has been up, and the
 * heading's line on what's worth knowing next (a likely nap, the usual bedtime, or when tonight's sleep began).
 */
export function sleepState(log: readonly Entry[], now: number) {
  const woke = lastWake(log);
  const last = lastSleep(log);
  const night = isNight(now);
  // Tonight's first sleep, if the baby went down for the night and has woken since.
  const tonight = log.filter(
    (e): e is EventEntry => isSleep(e) && isNight(e.at) && e.at > now - TONIGHT_MS && e.at <= now,
  );
  const bed = tonight.length ? Math.min(...tonight.map((e) => e.at)) : null;
  const waking = night && bed !== null && woke !== null && now - woke < NIGHT_WAKING_MS;
  const start = waking ? 'Back to sleep' : night ? 'Bedtime' : 'Start nap';
  const upFor = woke !== null && now - woke < TONIGHT_MS ? now - woke : null;
  const awake =
    upFor === null ? null : upFor < 60_000 ? 'Just woke' : `${waking ? 'Up' : 'Awake'} ${duration(upFor / 1000)}`;

  let line: string;
  if (waking) {
    const slept = tonight.reduce((sum, e) => sum + (e.durationSeconds ?? 0), 0);
    line = slept >= 60 ? `Asleep ${duration(slept)} tonight` : `Down at ${time(bed)}`;
  } else if (night) {
    const usual = typicalDay(log, now).bedtime;
    line = usual !== null ? `Bedtime usually ${clockTime(usual)}` : last ? lastLine(last) : 'Not logged yet';
  } else {
    const nap = nextNap(log, now);
    if (nap && now <= nap.to) line = `Nap likely ${time(nap.from)}–${time(nap.to)}`;
    else if (nap) line = `Usually naps ${time(nap.from)}–${time(nap.to)}`;
    else line = last ? lastLine(last) : 'Not logged yet';
  }
  return { start, awake, line };
}

/** The last sleep in a few words: "Last nap 1h 12m", "Slept 2h 23m last night". */
const lastLine = (e: EventEntry) =>
  isNight(e.at)
    ? `Slept ${duration(e.durationSeconds ?? 0)} last night`
    : `Last nap ${duration(e.durationSeconds ?? 0)}`;
