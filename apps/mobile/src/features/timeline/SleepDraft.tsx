// A sleep being added to a day in History, before it's saved: it sits in the list at its start, as Today's running
// sleep card does, and unfolds in place to show both ends on one ruler. Drag either end, or the bar between them to
// move the whole sleep. A quick drag goes in 15 minutes, an ordinary one in 5, and slowing right down gives single
// minutes (a firm tap says it's gone fine). The arrows step an end by 5 minutes. Nothing is saved until Save.
import { useRef, useState, type ComponentRef } from 'react';
import { View } from 'react-native';
import { duration, time } from '../../data/format';
import { haptic } from '../../ui/haptics';
import { pressedSolid, tint } from '../../ui/palette';
import { Press } from '../../ui/press';
import { Icon, solid, Text, TILE, usePalette } from '../../ui/theme';
import { Unfold, type Surface } from '../../ui/unfold';
import { SHORTEST_SLEEP } from './adding';
import type { Draft } from './AddTray';

const MIN = 60_000;
const HOUR = 60 * MIN;
const KNOB = 26;

/** The ruler's reach for a sleep: two hours either side of it, on the hour, never past now. */
function reachFor(d: Draft, now: number): [number, number] {
  const w0 = Math.floor((d.start - 2 * HOUR) / HOUR) * HOUR;
  const last = Math.ceil(now / HOUR) * HOUR;
  const w1 = Math.min(last, Math.max(w0 + 4 * HOUR, Math.ceil((d.end + 2 * HOUR) / HOUR) * HOUR));
  return [w0, Math.max(w1, w0 + HOUR)];
}

export function SleepDraftCard({
  draft,
  day,
  now,
  onChange,
  onSave,
  onDiscard,
  onHold,
}: {
  draft: Draft;
  day: number;
  now: number;
  onChange: (d: Draft) => void;
  onSave: () => void;
  onDiscard: () => void;
  /** The ruler is held, or let go: the list holds still meanwhile, or its scrolling would take the finger. */
  onHold: (held: boolean) => void;
}) {
  const c = usePalette();
  const card = solid(c, c.ink);
  // While a handle is held the card shows where it is without moving in the list; it moves when let go.
  const [live, setLive] = useState(draft);
  const [seen, setSeen] = useState(draft);
  if (seen !== draft) {
    setSeen(draft);
    setLive(draft);
  }
  const step = (end: 'start' | 'end', by: number) => {
    const next =
      end === 'start'
        ? {
            ...draft,
            start: Math.min(draft.end - SHORTEST_SLEEP, draft.start + by),
          }
        : {
            ...draft,
            end: Math.max(draft.start + SHORTEST_SLEEP, Math.min(now, draft.end + by)),
          };
    if (next.start === draft.start && next.end === draft.end) haptic.edge();
    else haptic.notch();
    onChange(next);
  };
  const long = duration((live.end - live.start) / 1000);
  const saveLabel = `Save sleep from ${time(live.start)} to ${time(live.end)}`;
  return (
    <View
      style={{
        marginVertical: 4,
        borderRadius: TILE,
        backgroundColor: card.fill,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 10,
          paddingLeft: 10,
          paddingRight: 10,
        }}
      >
        <View style={{ width: 56 }}>
          <Text variant="subheadline" weight={700} figures numberOfLines={1} adjustsFontSizeToFit color={card.ink}>
            {time(live.start)}
          </Text>
          {live.start < day && (
            <Text variant="caption" color={card.ink} style={{ opacity: 0.75 }}>
              Yesterday
            </Text>
          )}
        </View>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: tint(card.ink),
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="sleep" role="solo" text="subheadline" color={card.ink} filled />
        </View>
        <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`Sleep from ${time(live.start)} to ${time(live.end)}, ${long}, not saved yet`}>
          <Text variant="subheadline" weight={600} figures color={card.ink}>
            Sleep, {long}
          </Text>
          <Text variant="footnote" color={card.ink} style={{ opacity: 0.75 }}>
            Not saved yet
          </Text>
        </View>
        <Press
          give="scale"
          onPress={onSave}
          accessibilityRole="button"
          accessibilityLabel={saveLabel}
          fill={{
            rest: c.night ? 'transparent' : c.paper,
            pressed: c.night ? tint(card.ink) : pressedSolid(c, c.paper),
          }}
          style={{
            minHeight: 44,
            paddingHorizontal: 18,
            borderRadius: 22,
            justifyContent: 'center',
            backgroundColor: c.night ? 'transparent' : c.paper,
            borderWidth: c.night ? 1.5 : 0,
            borderColor: card.ink,
          }}
        >
          <Text variant="body" weight={600} color={c.night ? card.ink : c.ink}>
            Save
          </Text>
        </Press>
      </View>
      <Unfold open>
        <View
          style={{
            paddingHorizontal: 14,
            paddingTop: 2,
            paddingBottom: 14,
            gap: 10,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
            }}
          >
            <End title="Fell asleep" at={live.start} surface={card} earlier={() => step('start', -5 * MIN)} later={() => step('start', 5 * MIN)} />
            <End title="Woke up" at={live.end} surface={card} earlier={() => step('end', -5 * MIN)} later={() => step('end', 5 * MIN)} right />
          </View>
          <SleepRange draft={live} now={now} surface={card} onChange={setLive} onRelease={onChange} onHold={onHold} />
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Text variant="footnote" color={card.ink} style={{ flex: 1, opacity: 0.75 }}>
              Drag an end or the bar. Slow down for single minutes.
            </Text>
            <Press
              give="scale"
              onPress={onDiscard}
              accessibilityRole="button"
              accessibilityLabel="Discard this sleep"
              fill={{
                rest: tint(card.ink),
                pressed: tint(card.ink, true),
              }}
              style={{
                minHeight: 40,
                paddingHorizontal: 14,
                borderRadius: 20,
                justifyContent: 'center',
                backgroundColor: tint(card.ink),
              }}
            >
              <Text variant="subheadline" weight={600} color={card.ink}>
                Discard
              </Text>
            </Press>
          </View>
        </View>
      </Unfold>
    </View>
  );
}

/** One end of the sleep: what it is, its time, and arrows a step either way. */
function End({
  title,
  at,
  surface,
  earlier,
  later,
  right,
}: {
  title: string;
  at: number;
  surface: Surface;
  earlier: () => void;
  later: () => void;
  right?: boolean;
}) {
  return (
    <View style={{ gap: 4, alignItems: right ? 'flex-end' : 'flex-start' }}>
      <Text variant="footnote" weight={600} color={surface.ink} style={{ opacity: 0.75 }}>
        {title}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Arrow glyph="previous" label={`${title} 5 minutes earlier`} onPress={earlier} surface={surface} />
        <Text variant="callout" weight={700} figures color={surface.ink} style={{ minWidth: 76, textAlign: 'center' }}>
          {time(at)}
        </Text>
        <Arrow glyph="chevron" label={`${title} 5 minutes later`} onPress={later} surface={surface} />
      </View>
    </View>
  );
}

function Arrow({ glyph, label, onPress, surface }: { glyph: 'previous' | 'chevron'; label: string; onPress: () => void; surface: Surface }) {
  return (
    <Press
      give="scale"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      fill={{ rest: tint(surface.ink), pressed: tint(surface.ink, true) }}
      hitSlop={6}
      style={{
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: tint(surface.ink),
      }}
    >
      <Icon name={glyph} role="solo" text="footnote" color={surface.ink} />
    </Press>
  );
}

type Held = 'start' | 'end' | 'both';
type Drag = {
  held: Held;
  off: number;
  v: number;
  x: number;
  t: number;
  speed: number;
  step: number;
  pressing: boolean;
  cur: Draft;
};

/** How finely a handle moves for how fast it's dragged (points a millisecond): quick 15 minutes, ordinary 5, slow 1. */
function stepFor(speed: number, was: number) {
  // A little apart going up and coming down, so a steady hand doesn't flicker between two.
  if (was === 1) return speed > 0.13 ? (speed > 0.55 ? 15 : 5) : 1;
  if (was === 15) return speed < 0.4 ? (speed < 0.08 ? 1 : 5) : 15;
  return speed > 0.55 ? 15 : speed < 0.08 ? 1 : 5;
}

/**
 * Both ends of a sleep on one ruler: earlier to the left, a mark on each hour, some of them labelled. The stretch
 * asleep is filled between a solid handle (fell asleep) and a ringed one (woke up). `onChange` follows the finger,
 * `onRelease` hears where it was let go; the ruler's reach is fixed while it's held, and moves to the sleep after.
 */
function SleepRange({
  draft,
  now,
  surface,
  onChange,
  onRelease,
  onHold,
}: {
  draft: Draft;
  now: number;
  surface: Surface;
  onChange: (d: Draft) => void;
  onRelease: (d: Draft) => void;
  onHold: (held: boolean) => void;
}) {
  const c = usePalette();
  const ink = surface.ink;
  const faint = tint(ink, true);
  const [reach, setReach] = useState(() => reachFor(draft, now));
  const [width, setWidth] = useState(0);
  const [held, setHeld] = useState<{ held: Held; step: number } | null>(null);
  const view = useRef<ComponentRef<typeof View>>(null);
  const left = useRef(0);
  const drag = useRef<Drag | null>(null);
  const [w0, w1] = reach;
  const span = Math.max(1, width - KNOB);
  const X = (t: number) => KNOB / 2 + ((t - w0) / (w1 - w0)) * span;
  const T = (x: number) => w0 + ((x - KNOB / 2) / span) * (w1 - w0);
  const top = Math.min(w1, now);

  const grant = (pageX: number, at: number) => {
    const x = pageX - left.current;
    const xs = X(draft.start);
    const xe = X(draft.end);
    const ds = Math.abs(x - xs);
    const de = Math.abs(x - xe);
    let h: Held;
    let off = 0;
    if (Math.min(ds, de) <= 24) {
      // On a handle: take it where it is, so it doesn't jump under the finger.
      h = ds < de || (ds === de && x < xs) ? 'start' : 'end';
      off = T(x) - (h === 'start' ? draft.start : draft.end);
    } else if (x > xs && x < xe) {
      h = 'both';
      off = T(x) - draft.start;
    } else h = x < xs ? 'start' : 'end';
    drag.current = {
      held: h,
      off,
      v: T(x) - off,
      x,
      t: at,
      speed: 0.2,
      step: 5,
      pressing: false,
      cur: draft,
    };
    haptic.select();
    setHeld({ held: h, step: 5 });
    onHold(true);
    move(pageX, at);
  };

  const move = (pageX: number, at: number) => {
    const d = drag.current;
    if (!d) return;
    const x = pageX - left.current;
    const dx = x - d.x;
    const dt = Math.max(1, at - d.t);
    // Speed over about the last 50 ms, so slowing down shows at once whatever came before.
    const k = 1 - Math.exp(-dt / 50);
    d.speed = d.speed * (1 - k) + (Math.abs(dx) / dt) * k;
    d.x = x;
    d.t = at;
    const step = stepFor(d.speed, d.step);
    if (step !== d.step) {
      if (step === 1) haptic.act();
      d.step = step;
      setHeld({ held: d.held, step });
    }
    // Fine moves at a third of the finger's pace, so a minute can be landed on; out of fine, the handle drifts back
    // under the finger.
    d.v += dx * ((w1 - w0) / span) * (step === 1 ? 1 / 3 : 1);
    if (step !== 1) d.v += (T(x) - d.off - d.v) * 0.2;
    const unit = step * MIN;
    const m = Math.round(d.v / unit) * unit;
    let { start, end } = d.cur;
    if (d.held === 'start') start = Math.max(w0, Math.min(end - SHORTEST_SLEEP, m));
    else if (d.held === 'end') end = Math.max(start + SHORTEST_SLEEP, Math.min(top, m));
    else {
      const len = end - start;
      start = Math.max(w0, Math.min(top - len, m));
      end = start + len;
    }
    // Pushed past an end: one firm knock, then nothing until it comes back inside.
    const over = (d.held === 'end' ? end : start) !== m;
    if (over && !d.pressing) haptic.edge();
    d.pressing = over;
    if (start === d.cur.start && end === d.cur.end) return;
    const moved = d.held === 'end' ? end : start;
    if (step === 1) haptic.select();
    else if (moved % (5 * MIN) === 0) haptic.notch();
    d.cur = { start, end };
    onChange(d.cur);
  };

  const release = () => {
    const d = drag.current;
    drag.current = null;
    setHeld(null);
    onHold(false);
    if (!d) return;
    // Let go near the ruler's edge, it reaches further.
    if (d.cur.start - w0 < 30 * MIN || w1 - d.cur.end < 30 * MIN) setReach(reachFor(d.cur, now));
    onRelease(d.cur);
  };

  // A short mark under the line on each hour, nothing finer: the pill over the handle says how finely it moves.
  const ticks = [];
  if (width) {
    for (let t = w0; t <= w1; t += HOUR) {
      ticks.push(<View key={t} style={{ position: 'absolute', left: X(t) - 0.5, top: 27, width: 1, height: 6, backgroundColor: faint }} />);
    }
  }
  const hours = (w1 - w0) / HOUR;
  const every = hours <= 6 ? 2 : hours <= 12 ? 3 : 4;
  const labels: number[] = [];
  for (let t = w0; t <= w1; t += every * HOUR) labels.push(t);
  const xs = X(draft.start);
  const xe = X(draft.end);
  const hx = held?.held === 'end' ? xe : xs;
  const big = (h: Held) => held && (held.held === h || held.held === 'both');
  return (
    <View
      ref={view}
      onLayout={(e) => {
        setWidth(e.nativeEvent.layout.width);
        view.current?.measureInWindow((x) => (left.current = x));
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        const { pageX, timestamp } = e.nativeEvent;
        // The card may have moved since it was laid out: where the ruler is now.
        view.current?.measureInWindow((x) => (left.current = x));
        grant(pageX, timestamp);
      }}
      onResponderMove={(e) => move(e.nativeEvent.pageX, e.nativeEvent.timestamp)}
      onResponderRelease={release}
      onResponderTerminate={release}
      // The arrows above are the way in without dragging.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height: 64, marginTop: 14 }}
    >
      {width > 0 && (
        <>
          <View
            style={{
              position: 'absolute',
              left: KNOB / 2,
              right: KNOB / 2,
              top: 26,
              height: 1,
              backgroundColor: faint,
            }}
          />
          {ticks}
          <View
            style={{
              position: 'absolute',
              left: xs,
              width: Math.max(0, xe - xs),
              top: 22,
              height: 9,
              borderRadius: 5,
              backgroundColor: ink,
              opacity: held?.held === 'both' ? 0.7 : 0.45,
            }}
          />
          {held && (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: -18,
                left: Math.max(-4, Math.min(width - 60, hx - 32)),
                width: 64,
                alignItems: 'center',
              }}
            >
              <View
                style={{
                  paddingHorizontal: 8,
                  borderRadius: 9,
                  backgroundColor: ink,
                }}
              >
                <Text variant="caption" weight={700} figures color={c.night ? c.paper : surface.fill}>
                  {held.step} min
                </Text>
              </View>
            </View>
          )}
          <Knob x={xs} big={!!big('start')} fill={ink} ring={ink} surface={surface} />
          <Knob x={xe} big={!!big('end')} fill={surface.fill} ring={ink} surface={surface} />
          {labels.map((t) => (
            <Text
              key={t}
              variant="caption"
              figures
              color={ink}
              style={{
                position: 'absolute',
                top: 44,
                width: 60,
                left: Math.max(-6, Math.min(width - 54, X(t) - 30)),
                textAlign: 'center',
                opacity: 0.75,
              }}
            >
              {hourLabel(t)}
            </Text>
          ))}
        </>
      )}
    </View>
  );
}

function Knob({ x, big, fill, ring, surface }: { x: number; big: boolean; fill: string; ring: string; surface: Surface }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: x - KNOB / 2,
        top: 14,
        width: KNOB,
        height: KNOB,
        borderRadius: KNOB / 2,
        backgroundColor: fill,
        borderWidth: 3,
        borderColor: fill === ring ? surface.fill : ring,
        transform: [{ scale: big ? 1.18 : 1 }],
      }}
    />
  );
}

/** "7 PM", "12 AM": an hour on the ruler. */
function hourLabel(t: number) {
  return time(t).replace(':00', '');
}
