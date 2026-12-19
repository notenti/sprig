// What Today's running things show when they unfold in place (ui skill §9): when it started, on the ruler, and for a
// sleep how it's going and where. Everything here saves the moment it's changed.
import { useState } from 'react';
import { View } from 'react-native';
import { Press } from '../../ui/press';
import { HELP_TITLES, placeTitle, QUALITY_TITLES } from '../../data/describe';
import { duration, range, time } from '../../data/format';
import { SLEEP_HELPS, SLEEP_PLACES, SLEEP_QUALITIES, type EventEntry, type SleepHelp } from '../../data/schema';
import * as Tracker from '../../data/tracker';
import { Choices, ManyChoices, TimeRuler } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { solid, Text, usePalette, SPACE, CORNER } from '../../ui/theme';
import type { Surface } from '../../ui/unfold';

const MINUTE = 60_000;
/** How far back the ruler reaches. Further back is in the editor, once it has ended. */
export const RULER_MINUTES = 60;

/**
 * When something running started, on the ruler: its right end is the start as it was when it opened, so dragging back
 * to the right undoes it. `onMove` saves the new start when the marker is let go.
 */
export function StartedRuler({
  at,
  earlier,
  onMove,
  surface,
  max = RULER_MINUTES,
  floor,
}: {
  at: number;
  earlier: string;
  onMove: (at: number) => void;
  surface?: Surface;
  max?: number;
  /** The earliest it can go back to, counted from where the ruler opened (so a drag doesn't shrink it). */
  floor?: number | null;
}) {
  const [origin] = useState(at);
  if (floor) max = Math.min(max, Math.max(0, Math.floor((origin - floor) / 60_000)));
  const [back, setBack] = useState(0);
  return (
    <View>
      <Line
        left={earlier}
        right={back === 0 ? 'As tapped' : `${time(origin - back * MINUTE)} · ${duration(back * 60)} earlier`}
        surface={surface}
      />
      <TimeRuler
        end={origin}
        back={back}
        max={Math.min(RULER_MINUTES, max)}
        onChange={setBack}
        onRelease={(m) => onMove(origin - m * MINUTE)}
        label={earlier}
        surface={surface}
      />
    </View>
  );
}

/** A reveal's label on the left, in the surface's ink a little faint, and what it's set to on the right. */
export function Line({ left, right, surface }: { left: string; right?: string; surface?: Surface }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        gap: SPACE.near,
      }}
    >
      <Text
        variant="footnote"
        weight={600}
        tone="secondary"
        color={surface?.ink}
        style={{ opacity: surface ? 0.75 : 1 }}
      >
        {left}
      </Text>
      {right && (
        <Text variant="subheadline" weight={600} figures color={surface?.ink}>
          {right}
        </Text>
      )}
    </View>
  );
}

/** The running card's lower half, on the card itself with nothing between: when it started, and for a sleep how it's going
 * and where. */
export function TimerUnfold({
  running,
  surface,
  bare,
  floor,
}: {
  running: EventEntry;
  surface: Surface;
  /** The earliest it can have started (when the one before it ended), so the ruler can't make two overlap. */
  floor?: number | null;
  /** Inside a panel that brings its own inset (`UnderPanel`): no padding of its own. */
  bare?: boolean;
}) {
  const sleep = running.kind === 'sleep';
  return (
    <View
      style={
        bare
          ? { gap: SPACE.inset }
          : { paddingHorizontal: SPACE.group, paddingTop: SPACE.part, paddingBottom: SPACE.group, gap: SPACE.inset }
      }
    >
      <StartedRuler
        at={running.at}
        earlier={sleep ? 'Fell asleep earlier' : 'Started earlier'}
        onMove={(at) => Tracker.moveStart(running.id, at)}
        surface={surface}
        floor={floor}
      />
      {sleep && (
        <>
          <ResettlePicker running={running} surface={surface} />
          <View style={{ gap: SPACE.near }}>
            <Line left="How it’s going" surface={surface} />
            <Choices
              surface={surface}
              label="How it’s going"
              optional
              value={running.sleepQuality}
              onChange={(sleepQuality) => {
                Tracker.setSleepDetail(running.id, { sleepQuality });
                haptic.select();
              }}
              options={SLEEP_QUALITIES.map((q) => ({
                value: q,
                title: q === 'wokeOften' ? 'Waking a lot' : QUALITY_TITLES[q],
              }))}
            />
          </View>
          <View style={{ gap: SPACE.near }}>
            <Line left="Where" surface={surface} />
            <Choices
              surface={surface}
              label="Where"
              optional
              value={running.place}
              onChange={(place) => Tracker.setSleepDetail(running.id, { place })}
              options={SLEEP_PLACES.map((p) => ({ value: p, title: placeTitle(p) }))}
            />
          </View>
        </>
      )}
    </View>
  );
}

/** Where the Took ruler starts. */
const RESETTLE_MINUTES = 10;

/**
 * During this sleep: the baby stirred and was settled back down, logged once they're down again. Tap Resettled, pick
 * what helped (any of them) and how long it took, ending now (it can't reach back past when the sleep began); one tap
 * logs it into the sleep.
 */
function ResettlePicker({ running, surface }: { running: EventEntry; surface: Surface }) {
  const c = usePalette();
  const [open, setOpen] = useState(false);
  const [helped, setHelped] = useState<SleepHelp[]>([]);
  const [end, setEnd] = useState(() => Date.now());
  const most = Math.max(1, Math.min(RULER_MINUTES, Math.floor((end - running.at) / MINUTE)));
  const [minutes, setMinutes] = useState(RESETTLE_MINUTES);
  const back = Math.min(most, minutes);
  const start = end - back * MINUTE;
  const look = surface.ink === c.paper ? { fill: c.paper, ink: surface.fill } : solid(c, surface.ink);
  const title = `Log resettled ${duration(back * 60)}`;
  return (
    <View style={{ gap: SPACE.near }}>
      <Line left="During this sleep" surface={surface} />
      <Choices
        surface={surface}
        label="During this sleep"
        optional
        value={open ? 'resettled' : null}
        onChange={(v) => {
          setOpen(v !== null);
          if (v === null) return;
          setEnd(Date.now());
          setMinutes(RESETTLE_MINUTES);
          setHelped([]);
          haptic.select();
        }}
        options={[{ value: 'resettled', title: 'Resettled' }]}
      />
      {open && (
        <View style={{ gap: SPACE.inset, marginTop: SPACE.near }}>
          <View style={{ gap: SPACE.near }}>
            <Line left="What helped" surface={surface} />
            <ManyChoices
              surface={surface}
              label="What helped"
              value={helped}
              onChange={(h) => {
                setHelped(h);
                haptic.select();
              }}
              options={SLEEP_HELPS.map((h) => ({ value: h, title: HELP_TITLES[h] }))}
            />
          </View>
          <View>
            <Line left="Took" right={`${duration(back * 60)} · ${range(time(start), time(end))}`} surface={surface} />
            <TimeRuler end={end} back={back} min={1} max={most} onChange={setMinutes} label="Took" surface={surface} />
          </View>
          <Press
            onPress={() => {
              Tracker.addResettle(running.id, { start, end, helped });
              haptic.logged();
              setOpen(false);
            }}
            accessibilityRole="button"
            accessibilityLabel={title}
            accessibilityHint={`Logs it in this sleep, from ${time(start)} to ${time(end)}`}
            style={{
              minHeight: 52,
              borderRadius: CORNER,
              backgroundColor: look.fill,
              borderWidth: c.night ? 1.5 : 0,
              borderColor: surface.ink,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text variant="body" weight={600} figures color={look.ink}>
              {title}
            </Text>
          </Press>
        </View>
      )}
    </View>
  );
}

/** An earlier half's ruler, held by its section: when the half opened, and how many minutes back from then. */
export type Pick = { end: number; back: number; setBack: (back: number) => void };

/**
 * A resting tile's half: do it a few minutes ago, for something that began before it was tapped. The ruler counts
 * back from when it opened, and the button says the time it will use ("Start right at 2:18 PM"). On a solid half
 * the button is paper with the half's color, as Woke up is on the sleep card; otherwise it's solid in the ink.
 */
export function EarlierPanel({
  surface,
  label,
  button,
  run,
  max = RULER_MINUTES,
  pick,
}: {
  surface: Surface;
  label: string;
  button: (at: string) => string;
  run: (at: number) => void;
  max?: number;
  /** The ruler's pick, held by the section so it stays put while the half folds: when the half opened, and how many
   * minutes back from then. Without it the half keeps its own. */
  pick?: Pick;
}) {
  const c = usePalette();
  const [ownEnd] = useState(() => Date.now());
  const most = Math.min(RULER_MINUTES, max);
  const [ownBack, setOwnBack] = useState(Math.min(5, most));
  const end = pick?.end ?? ownEnd;
  const back = Math.min(most, pick?.back ?? ownBack);
  const setBack = pick?.setBack ?? setOwnBack;
  const at = end - back * MINUTE;
  const onSolid = surface.ink === c.paper;
  const look = onSolid ? { fill: c.paper, ink: surface.fill } : solid(c, surface.ink);
  const title = button(time(at));
  const go = () => {
    run(at);
    haptic.logged();
  };
  return (
    <>
      <View>
        <Line left={label} right={`${time(at)} · ${duration(back * 60)} ago`} surface={surface} />
        <TimeRuler end={end} back={back} min={1} max={most} onChange={setBack} label={label} surface={surface} />
      </View>
      <Press
        onPress={go}
        accessibilityRole="button"
        accessibilityLabel={title}
        style={{
          minHeight: 52,
          borderRadius: CORNER,
          backgroundColor: look.fill,
          borderWidth: c.night ? 1.5 : 0,
          borderColor: surface.ink,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text variant="body" weight={600} figures color={look.ink}>
          {title}
        </Text>
      </Press>
    </>
  );
}
