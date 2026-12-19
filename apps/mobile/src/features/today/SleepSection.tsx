// Today's Sleep, under Diaper. Feed knows which side is next and Diaper what was in it; Sleep knows whether the next
// sleep is a nap or the night, and when a nap is likely, from this baby's own last week (data/sleep.ts).
//
// Awake, the big tile starts it now: Start nap by day, Bedtime in the evening, Back to sleep after a night waking (the
// same nap-or-night rule History uses; the entry is an ordinary sleep either way). Held, it unfolds a ruler to say the
// baby fell asleep a few minutes ago, as Feed's sides do. Asleep, the sleep lives here, as a running feed does: its clock
// in an outlined tile with Woke up beside it, where Feed has Done; a tap or hold on the clock unfolds when it began, how
// it's going and where. Just ended (here, or by a feed or a diaper), for a few seconds the clock stops and Woke up
// becomes Keep sleeping.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { interpolateColor, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { clock, duration, since, sinceFigure, time, range } from '../../data/format';
import { elapsed } from '../../data/model';
import type { Entry, EventEntry } from '../../data/schema';
import { placeTitle } from '../../data/describe';
import { isNight, isNightSleep, lastWake, nextNap, typicalDay, clockTime, isSleep, lastSleep } from '../../data/sleep';
import { entryTime, instantOf, otherZone, shiftOf, shortZone } from '../../data/zone';
import * as Tracker from '../../data/tracker';
import { SectionHead, TrashButton, useNow, HeadButton, type HeadMark } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { opaque, over, pressedSolid, tint } from '../../ui/palette';
import { CountdownRing, UNDO_MS, useCountdown } from '../../ui/countdown';
import { Press } from '../../ui/press';
import { BELT_GAP, beltWidths } from '../../ui/belt';
import { Box, FoldGlyph, JoinedTo, Roll, UnderPanel, useHold, useLinger } from '../../ui/unfold';
import { Icon, solid, Text, TILE, TILE_H, usePalette, useReduceMotion, SPACE } from '../../ui/theme';
import type { Since } from './Sections';
import { EarlierPanel, TimerUnfold } from './Unfolds';
import { confirm } from '../../ui/confirm';

/** The big tap tiles' height, as Feed's and Diaper's. */
/** How long ago a night sleep can have ended and still make this "back to sleep" rather than bedtime. */
const NIGHT_WAKING_MS = 4 * 3600_000;
/** How far back to look for tonight's bedtime. */
const TONIGHT_MS = 12 * 3600_000;

/** How long a just-ended sleep keeps its Keep sleeping tile: 5 minutes, long enough for a baby who stirred and settled
 *  again (Feed's Keep feeding is only seconds: a feed ended by mistake is noticed at once). */
export const KEEP_SLEEPING_MS = 5 * 60_000;

type Props = {
  log: Entry[];
  running: EventEntry | undefined;
  /** A sleep that just ended (Woke up here, or a feed or diaper ended it): its clock stops in the row, with Keep sleeping. */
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
  const endedSleep = ended && ended.kind === 'sleep' ? ended : undefined;
  // Asleep, or just woken: the row is the clock and, where Feed has Done, Woke up (then Keep sleeping).
  const side = !!p.running || !!endedSleep;
  const s = sleepState(p.log, now);
  // Keep sleeping's ring unwinds over its 5 minutes, then the row goes back to Start nap.
  const keepLeft = useCountdown(KEEP_SLEEPING_MS, !!endedSleep);
  const resumeLeft = useCountdown(UNDO_MS, !!p.resumed);
  const reduce = useReduceMotion();

  const woke = () => {
    if (!p.running) return;
    const at = Date.now();
    Tracker.stopTimer('sleep', at);
    haptic.logged();
    p.onWoke({ id: p.running.id, at });
  };

  // Asleep: the time so far, as Feed's heading has it while nursing, with Discard (or Undo, just after a resume)
  // beside it, so the two sections' figures and trash line up. Just woken: the plain heading; the frozen clock in the
  // row says how long it was.
  const asleepSec = p.running ? Math.max(0, Math.floor(elapsed(p.running, now))) : 0;
  const heading = p.running ? (
    <SectionHead
      title={isNightSleep(p.running) ? 'Night sleep' : 'Napping'}
      sub={asleepLine(p.running, lastWake(p.log))}
      mark={{ glyph: isNightSleep(p.running) ? 'sleep' : 'nap', hue: 'dusk', live: true }}
      since={{
        // Seconds only in the first minute, as Feed's, so it doesn't tick all nap.
        value: asleepSec < 60 ? `${asleepSec}s` : since(now - asleepSec * 1000, now),
        n: asleepSec * 1000,
        word: 'asleep',
      }}
      beside={
        p.resumed ? (
          <HeadButton
            title="Undo"
            ring={resumeLeft}
            onPress={() => {
              haptic.undo();
              p.onUnresume();
            }}
            hint="The sleep ends where it had"
          />
        ) : (
          <TrashButton
            label="Discard sleep"
            onPress={() => {
              const id = p.running?.id;
              if (!id) return;
              confirm({
                title: 'Discard this sleep?',
                message: 'It won’t be saved.',
                action: 'Discard sleep',
                onConfirm: () => Tracker.remove(id),
              });
            }}
          />
        )
      }
      inline
    />
  ) : (
    <SectionHead title="Sleep" sub={s.line} since={s.since} mark={s.mark} inline />
  );

  // One tile takes the row, as the running sleep does. Held, its half grows out of it as one shape, as Feed's do
  // (UnderPanel): awake, when the baby fell asleep (Feed's sides do the same for a feed); asleep, when it began, how it's
  // going and where. A tap on the running clock opens it too; while a half is open, a tap folds it.
  const joined = useLinger(opened);
  // A sleep can't start before the last one ended: the rulers stop there.
  const lastEnd = lastWake(p.log);
  const [pressing, setPressing] = useState(false);
  const [row, setRow] = useState(0);
  const clockW = side ? row - beltWidths([1, 1, 0.9], row)[2] - BELT_GAP : row;
  const growth = useSharedValue(0);
  const kind: 'earlier' | 'change' = p.running ? 'change' : 'earlier';
  const toggle = () => setOpened((o) => (o ? null : kind));
  const hold = useHold(toggle, {
    charging: opened === null,
    onPressIn: () => setPressing(true),
    onPressOut: () => setPressing(false),
  });
  const look = p.running ? { fill: tint(c.dusk), ink: c.dusk } : solid(c, c.dusk);
  // The outline says it's live; as the half grows out of it, it fades on the frames the corners square off, so the two
  // end as one tinted shape. It fades into the tile's own fill, as one opaque color, not to clear: a clear border
  // leaves the tile's edge a hairline lighter than the half under it (Android draws the fill inside the border).
  const running = !!p.running;
  const blended = opaque(look.fill, c.paper);
  const outline = useAnimatedStyle(() => ({
    borderColor: interpolateColor(running ? growth.value : 0, [0, TILE], [c.dusk, blended]),
  }));
  const glyph = (
    <Roll
      index={opened ? 1 : 0}
      items={[
        <Icon key="sleep" name="sleep" role="lead" text="title3" color={look.ink} />,
        <FoldGlyph key="fold" role="lead" text="title3" color={look.ink} />,
      ]}
    />
  );

  return (
    <View>
      {heading}
      <View onLayout={(e) => setRow(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', gap: BELT_GAP }}>
        <View style={{ width: side ? clockW : row }}>
          <JoinedTo growth={growth}>
            {endedSleep ? (
              <Box key="ended" style={{ height: TILE_H, borderRadius: TILE, backgroundColor: tint(c.dusk) }}>
                <View
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: SPACE.inset,
                    paddingHorizontal: SPACE.group,
                  }}
                >
                  <Icon name="sleep" role="lead" text="title3" color={c.dusk} />
                  <View style={{ flexShrink: 1 }}>
                    <Text variant="title" weight={600} figures color={c.dusk} numberOfLines={1}>
                      {clock((endedSleep.durationSeconds ?? 0) || elapsed(endedSleep, now))}
                    </Text>
                    <Text variant="footnote" numberOfLines={1}>
                      {range(
                        time(endedSleep.at),
                        time(endedSleep.at + ((endedSleep.durationSeconds ?? 0) || elapsed(endedSleep, now)) * 1000),
                      )}
                    </Text>
                  </View>
                </View>
              </Box>
            ) : p.running ? (
              <Box
                key="running"
                style={[{ height: TILE_H, borderRadius: TILE, borderWidth: 2, backgroundColor: look.fill }, outline]}
              >
                <Pressable
                  onPress={toggle}
                  {...hold}
                  accessibilityRole="button"
                  accessibilityLabel={`${isNightSleep(p.running) ? 'Night sleep' : 'Napping'}, ${duration(elapsed(p.running, now))}`}
                  accessibilityHint={
                    opened
                      ? 'Folds it away. Changes are already saved'
                      : 'Changes when it began, how it’s going and where'
                  }
                  accessibilityState={{ expanded: opened !== null }}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: SPACE.inset,
                    paddingHorizontal: SPACE.group,
                  }}
                >
                  {glyph}
                  <View style={{ flexShrink: 1 }}>
                    <Text variant="title" weight={600} figures color={c.dusk} numberOfLines={1}>
                      {clock(elapsed(p.running, now))}
                    </Text>
                    {/* Where only: the heading says when it began, and the unfold and Today so far say how often it
                        resettled. */}
                    {p.running.place && (
                      <Text variant="footnote" numberOfLines={1}>
                        {placeTitle(p.running.place)}
                      </Text>
                    )}
                  </View>
                </Pressable>
              </Box>
            ) : (
              <Box key="rest" style={{ height: TILE_H, borderRadius: TILE, backgroundColor: look.fill }}>
                <Pressable
                  onPress={() => {
                    if (opened) return setOpened(null);
                    Tracker.startTimer('sleep', Date.now());
                    haptic.logged();
                  }}
                  {...hold}
                  accessibilityRole="button"
                  accessibilityLabel={s.start}
                  accessibilityValue={s.sub ? { text: s.sub } : undefined}
                  accessibilityHint={
                    opened
                      ? 'Folds it away'
                      : 'Starts the sleep timer now. Touch and hold if the baby fell asleep earlier'
                  }
                  accessibilityActions={[{ name: 'longpress', label: 'Fell asleep earlier' }]}
                  onAccessibilityAction={toggle}
                  style={({ pressed }) => ({
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: SPACE.near,
                    paddingHorizontal: SPACE.group,
                    opacity: pressed && !opened ? 0.85 : 1,
                  })}
                >
                  {glyph}
                  <View style={{ flexShrink: 1 }}>
                    <Text variant="title3" weight={600} color={look.ink} numberOfLines={1}>
                      {s.start}
                    </Text>
                    {s.sub && (
                      <Text
                        variant="footnote"
                        figures
                        color={look.ink}
                        style={{ opacity: c.night ? 1 : 0.8 }}
                        numberOfLines={1}
                      >
                        {s.sub}
                      </Text>
                    )}
                  </View>
                </Pressable>
              </Box>
            )}
          </JoinedTo>
        </View>
        {side && (
          // Where Feed has Done: Woke up while asleep, then for a few seconds Keep sleeping, for a tap by mistake.
          <Press
            give="scale"
            fill={{ rest: solid(c, c.ink).fill, pressed: pressedSolid(c, c.ink) }}
            onPress={() => {
              if (p.running) return woke();
              haptic.undo();
              p.onKeepSleeping();
            }}
            accessibilityRole="button"
            accessibilityLabel={p.running ? 'Baby woke up' : 'Keep sleeping'}
            accessibilityHint={
              p.running
                ? `Ends the sleep, started ${time(p.running.at)}`
                : 'Baby is still asleep: the sleep keeps going'
            }
            style={{
              width: row - clockW - BELT_GAP,
              height: TILE_H,
              borderRadius: TILE,
              alignItems: 'center',
              justifyContent: 'center',
              gap: SPACE.part,
            }}
          >
            {p.running || reduce ? (
              <Icon name={p.running ? 'check' : 'sleep'} role="solo" text="subheadline" color={solid(c, c.ink).ink} />
            ) : (
              <CountdownRing
                left={keepLeft}
                ink={solid(c, c.ink).ink}
                track={over(solid(c, c.ink).ink, 0.3, solid(c, c.ink).fill)}
              />
            )}
            <Text
              variant="subheadline"
              weight={600}
              color={solid(c, c.ink).ink}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {p.running ? 'Woke up' : 'Keep sleeping'}
            </Text>
          </Press>
        )}
      </View>
      <UnderPanel
        open={opened !== null}
        pressed={pressing && opened === null}
        growth={growth}
        fill={look.fill}
        left={0}
        width={side ? clockW : row}
        row={row}
      >
        {joined === 'earlier' && !p.running && (
          <EarlierPanel
            surface={look}
            label="Fell asleep"
            button={(at) => `Asleep since ${at}`}
            max={lastEnd !== null ? Math.max(0, Math.floor((now - lastEnd) / 60_000)) : undefined}
            run={(at) => {
              Tracker.startTimer('sleep', at);
              setOpened(null);
            }}
          />
        )}
        {joined === 'change' && p.running && <TimerUnfold running={p.running} surface={look} bare floor={lastEnd} />}
      </UnderPanel>
    </View>
  );
}

/**
 * What the Sleep section says while the baby is awake: the big tile's word and, under it, what's worth knowing next
 * (a likely nap, the usual bedtime, how long tonight's sleep has gone); how long the baby has been up as the heading's
 * figure, and the heading's line on when the baby woke and from what.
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
  // The heading's figure: how long the baby has been awake (or, in the night, up).
  const since: Since | null =
    upFor === null ? null : { value: sinceFigure(woke!, now), n: upFor, word: waking ? 'up' : 'awake' };
  // What's worth knowing next, under the big tile's word: how long tonight's sleep has gone, a likely nap, the usual
  // bedtime.
  let sub: string | null = null;
  if (waking) {
    const slept = tonight.reduce((sum, e) => sum + (e.durationSeconds ?? 0), 0);
    sub = slept >= 60 ? `Asleep ${duration(slept)} tonight` : `Down at ${time(bed)}`;
  } else if (night) {
    const usual = typicalDay(log, now).bedtime;
    sub = usual !== null ? `Usually ${clockTime(usual)}` : null;
  } else {
    const nap = nextNap(log, now);
    if (nap && now <= nap.to) sub = `Likely ${range(time(nap.from), time(nap.to))}`;
    else if (nap) sub = `Usually ${range(time(nap.from), time(nap.to))}`;
  }
  // The heading's line: when the baby woke and from what, as Feed's says when and what the last feed was.
  // Only while the figure counts from it: a wake days ago would read as today's.
  const line = last && upFor !== null ? wokeLine(last) : '';
  // The heading's badge: the last sleep, a nap or the night, in sleep's color.
  const mark: HeadMark = last ? { glyph: isNightSleep(last) ? 'sleep' : 'nap', hue: 'dusk' } : { glyph: 'nap' };
  return { start, since, line, sub, mark };
}

/** Under a running sleep's title: when it began and how long the baby was awake before it ("Since 8:56 PM, after 2h
 * 10m awake"): short enough for one line beside Discard. */
const asleepLine = (e: EventEntry, woke: number | null) =>
  woke !== null && woke < e.at && e.at - woke < TONIGHT_MS
    ? `Since ${entryTime(e)}, after ${duration((e.at - woke) / 1000)} awake`
    : `Since ${entryTime(e)}`;

/** When the last sleep ended and what it was: "Woke at 7:28 PM from a 1h 12m nap", "Woke at 6:40 AM after 10h 5m
 * asleep". The time on the clock where it was logged, as Feed's and Diaper's lines have theirs (`entryTime`). */
const wokeLine = (e: EventEntry) => {
  const sec = e.durationSeconds ?? 0;
  const z = otherZone(e);
  const end = instantOf(e) + sec * 1000;
  const at = z ? `${time(end + shiftOf(z, end))} ${shortZone(z, end)}` : time(e.at + sec * 1000);
  return isNightSleep(e) ? `Woke at ${at} after ${duration(sec)} asleep` : `Woke at ${at} from a ${duration(sec)} nap`;
};
