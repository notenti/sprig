// Something being added to a day in History, before it's saved: it sits in the list at its start, as Today's running
// sleep card does, and unfolds in place to what it needs. Every kind has its time on a ruler: a sleep both its ends
// (drag either, or the bar between them to move the whole sleep), a feed, bottle or diaper the one time it happened.
// A quick drag goes in 15 minutes, an ordinary one in 5, and slowing right down gives single minutes (a firm tap says
// it's gone fine); the arrows step 5 minutes. Under the ruler a feed has which side came first and each side's
// minutes, a bottle what was in it and how much, a diaper what was in it. Nothing is saved until Save.
import { useRef, useState, type ComponentRef } from 'react';
import { View } from 'react-native';
import { contentsTitle } from '../../data/describe';
import { duration, time } from '../../data/format';
import { diaperTitle, type DiaperKind } from '../../data/model';
import { BOTTLE_CONTENTS, type BottleContents, type Side } from '../../data/schema';
import * as Units from '../../data/units';
import type { Glyph } from '../../ui/glyphs';
import { haptic } from '../../ui/haptics';
import { pressedSolid, tint, type Palette } from '../../ui/palette';
import { Press } from '../../ui/press';
import { DiaperGlyph } from '../../ui/components';
import { Icon, solid, Text, TILE, usePalette, SPACE, PILL } from '../../ui/theme';
import { Unfold, type Surface } from '../../ui/unfold';
import { draftLength, SHORTEST_SLEEP, type AddKind, type Draft } from './adding';

const MIN = 60_000;
const HOUR = 60 * MIN;
const KNOB = 26;
/** The longest a side of a feed can be set to here. */
const LONGEST_SIDE = 90;

/** What each kind is called and drawn as. */
const LOOKS: Record<AddKind, { title: string; glyph: Glyph; filled?: boolean }> = {
  sleep: { title: 'Sleep', glyph: 'sleep', filled: true },
  feed: { title: 'Feed', glyph: 'nursing' },
  bottle: { title: 'Bottle', glyph: 'bottle' },
  diaper: { title: 'Diaper', glyph: 'diaper' },
};

/**
 * The card's color, as its row's badge will have it (the ui skill): sleep and nursing are ink, a bottle heather, a
 * diaper the color of what was in it (pee rain, and so a pee-and-poop one too; poop bark; a dry one iris).
 */
function colorOf(c: Palette, d: Draft) {
  if (d.kind === 'bottle') return c.heather;
  if (d.kind === 'sleep') return c.dusk;
  if (d.kind !== 'diaper') return c.ink;
  return d.type === 'poop' ? c.bark : d.type === 'dry' ? c.iris : c.rain;
}

/** The two sides' own colors: pine left, amber right. */
const sideColor = (c: Palette, s: Side) => (s === 'left' ? c.pine : c.amber);

/** The draft's start and end, as the ruler moves them. */
type Span = { start: number; end: number };
const spanOf = (d: Draft): Span => ({ start: d.start, end: d.kind === 'sleep' ? d.end : d.start });
const withSpan = (d: Draft, s: Span): Draft =>
  d.kind === 'sleep' ? { ...d, start: s.start, end: s.end } : { ...d, start: s.start };

/** What it is, in a few words: "Sleep, 1h 10m", "Bottle, 60 mL". */
function headline(d: Draft) {
  switch (d.kind) {
    case 'sleep':
      return `Sleep, ${duration(draftLength(d) / 1000)}`;
    case 'feed':
      return `Feed, ${duration(draftLength(d) / 1000)}`;
    case 'bottle':
      return `Bottle, ${Units.volume(d.ml)}`;
    case 'diaper':
      return `Diaper, ${diaperTitle(d.type).toLowerCase()}`;
  }
}

/** A bottle's amount a step more or less: 10 mL, or half an ounce. */
function stepAmount(ml: number, by: 1 | -1) {
  if (Units.usesMillilitres()) return Math.max(10, Math.min(360, Math.round(ml / 10) * 10 + 10 * by));
  const oz = Math.round(Units.ounces(ml) * 2) / 2;
  return Units.ml(Math.max(0.5, Math.min(12, oz + 0.5 * by)));
}

export function DraftCard({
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
  const look = LOOKS[draft.kind];
  const card = solid(c, colorOf(c, draft));
  // While a handle is held the card shows where it is without moving in the list; it moves when let go.
  const [live, setLive] = useState(draft);
  const [seen, setSeen] = useState(draft);
  if (seen !== draft) {
    setSeen(draft);
    setLive(draft);
  }
  const len = draftLength(draft);
  /** Moves one end of the time by `by`, within what it can be. */
  const step = (end: 'start' | 'end', by: number) => {
    const s = spanOf(draft);
    let next: Span;
    if (draft.kind !== 'sleep') {
      const start = Math.min(now - len, s.start + by);
      next = { start, end: start };
    } else if (end === 'start') next = { ...s, start: Math.min(s.end - SHORTEST_SLEEP, s.start + by) };
    else next = { ...s, end: Math.max(s.start + SHORTEST_SLEEP, Math.min(now, s.end + by)) };
    if (next.start === s.start && next.end === s.end) haptic.edge();
    else haptic.notch();
    onChange(withSpan(draft, next));
  };
  /** Sets something other than the time, with a tick, or a knock when it can't go further. */
  const set = (next: Draft | null) => {
    if (!next) return haptic.edge();
    haptic.select();
    onChange(next);
  };

  const what = headline(live);
  const when = live.kind === 'sleep' ? `from ${time(live.start)} to ${time(live.end)}` : `at ${time(live.start)}`;
  const span = spanOf(live);
  const canSave = live.kind !== 'feed' || live.left + live.right > 0;
  return (
    <View style={{ marginVertical: SPACE.part, borderRadius: TILE, backgroundColor: card.fill, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.inset, padding: SPACE.inset }}>
        <View style={{ width: 56 }}>
          <Text variant="subheadline" weight={700} figures numberOfLines={1} adjustsFontSizeToFit color={card.ink}>
            {time(live.start)}
          </Text>
          {live.start < day && (
            <Text variant="footnote" color={card.ink} style={{ opacity: 0.75 }}>
              Yesterday
            </Text>
          )}
        </View>
        {/* The badge it will have in the list, in its own colors, on paper. */}
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: c.paper,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {live.kind === 'diaper' ? (
            <DiaperGlyph kind={live.type} role="solo" text="subheadline" />
          ) : (
            <Icon name={look.glyph} role="solo" text="subheadline" color={c.ink} filled={look.filled} />
          )}
        </View>
        <View style={{ flex: 1, gap: SPACE.part }} accessible accessibilityLabel={`${what}, ${when}, not saved yet`}>
          <Text variant="subheadline" weight={600} figures color={card.ink}>
            {what}
          </Text>
          <Text variant="footnote" color={card.ink} style={{ opacity: 0.75 }}>
            Not saved yet
          </Text>
        </View>
        <Press
          give="scale"
          onPress={onSave}
          disabled={!canSave}
          accessibilityRole="button"
          accessibilityLabel={`Save ${what.toLowerCase()}, ${when}`}
          accessibilityState={{ disabled: !canSave }}
          fill={{
            rest: c.night ? 'transparent' : c.paper,
            pressed: c.night ? tint(card.ink) : pressedSolid(c, c.paper),
          }}
          style={{
            minHeight: 44,
            paddingHorizontal: SPACE.screen,
            borderRadius: PILL,
            justifyContent: 'center',
            backgroundColor: c.night ? 'transparent' : c.paper,
            borderWidth: c.night ? 1.5 : 0,
            borderColor: card.ink,
          }}
        >
          <Text variant="body" weight={600} color={c.night ? card.ink : card.fill}>
            Save
          </Text>
        </Press>
      </View>
      <Unfold open>
        <View
          style={{
            paddingHorizontal: SPACE.group,
            paddingTop: SPACE.part,
            paddingBottom: SPACE.group,
            gap: SPACE.near,
          }}
        >
          {live.kind === 'sleep' ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Stepper
                title="Fell asleep"
                value={time(span.start)}
                unit="5 minutes"
                surface={card}
                less={() => step('start', -5 * MIN)}
                more={() => step('start', 5 * MIN)}
              />
              <Stepper
                title="Woke up"
                value={time(span.end)}
                unit="5 minutes"
                surface={card}
                less={() => step('end', -5 * MIN)}
                more={() => step('end', 5 * MIN)}
                right
              />
            </View>
          ) : (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <Stepper
                title={live.kind === 'feed' ? 'Started' : 'Time'}
                value={time(span.start)}
                unit="5 minutes"
                surface={card}
                less={() => step('start', -5 * MIN)}
                more={() => step('start', 5 * MIN)}
              />
              {live.kind === 'feed' && len > 0 && (
                <Text variant="footnote" figures color={card.ink} style={{ opacity: 0.75, paddingBottom: SPACE.near }}>
                  Done by {time(span.start + len)}
                </Text>
              )}
            </View>
          )}
          <TimeRuler
            span={span}
            single={live.kind !== 'sleep'}
            latest={live.kind === 'sleep' ? now : now - len}
            now={now}
            surface={card}
            onChange={(s) => setLive(withSpan(draft, s))}
            onRelease={(s) => onChange(withSpan(draft, s))}
            onHold={onHold}
          />
          {draft.kind === 'feed' && <FeedFields d={draft} now={now} surface={card} set={set} />}
          {draft.kind === 'bottle' && (
            <>
              <Choices
                label="In the bottle"
                surface={card}
                value={draft.contents}
                options={BOTTLE_CONTENTS.map((b: BottleContents) => ({ value: b, title: contentsTitle(b) }))}
                onChange={(contents) => set({ ...draft, contents })}
              />
              <Stepper
                title="Amount"
                value={Units.volume(draft.ml)}
                unit={Units.usesMillilitres() ? '10 mL' : 'half an ounce'}
                surface={card}
                less={() =>
                  set(stepAmount(draft.ml, -1) === draft.ml ? null : { ...draft, ml: stepAmount(draft.ml, -1) })
                }
                more={() =>
                  set(stepAmount(draft.ml, 1) === draft.ml ? null : { ...draft, ml: stepAmount(draft.ml, 1) })
                }
                arrows="amount"
              />
            </>
          )}
          {draft.kind === 'diaper' && (
            <Choices
              label="What was in it"
              surface={card}
              value={draft.type}
              options={(['pee', 'poop', 'both', 'dry'] as DiaperKind[]).map((k) => ({
                value: k,
                title: diaperTitle(k),
              }))}
              onChange={(type) => set({ ...draft, type })}
            />
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near, marginTop: SPACE.part }}>
            <Text variant="footnote" color={card.ink} style={{ flex: 1, opacity: 0.75 }}>
              {live.kind === 'sleep'
                ? 'Drag an end or the bar. Slow down for single minutes.'
                : 'Drag to the time. Slow down for single minutes.'}
            </Text>
            <Press
              give="scale"
              onPress={onDiscard}
              accessibilityRole="button"
              accessibilityLabel={`Discard this ${look.title.toLowerCase()}`}
              fill={{ rest: tint(card.ink), pressed: tint(card.ink, true) }}
              style={{
                minHeight: 40,
                paddingHorizontal: SPACE.group,
                borderRadius: PILL,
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

/** A feed's sides: which came first, and how long each went, a minute a step. A side at 0 wasn't fed on. */
function FeedFields({
  d,
  now,
  surface,
  set,
}: {
  d: Extract<Draft, { kind: 'feed' }>;
  now: number;
  surface: Surface;
  set: (d: Draft | null) => void;
}) {
  const c = usePalette();
  const side = (s: Side, by: 1 | -1) => {
    const mins = d[s] + by;
    const other = s === 'left' ? d.right : d.left;
    // Never below nothing, nor past now: the feed starts where it was put.
    if (mins < 0 || mins > LONGEST_SIDE || (by > 0 && d.start + (mins + other) * MIN > now)) return set(null);
    set({ ...d, [s]: mins });
  };
  return (
    <>
      <Choices
        label="Started on"
        surface={surface}
        value={d.first}
        options={(['left', 'right'] as Side[]).map((s) => ({
          value: s,
          title: s === 'left' ? 'Left' : 'Right',
          color: sideColor(c, s),
        }))}
        onChange={(first) => set({ ...d, first })}
      />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Stepper
          title="Left"
          value={minutes(d.left)}
          unit="1 minute"
          surface={surface}
          less={() => side('left', -1)}
          more={() => side('left', 1)}
          arrows="amount"
        />
        <Stepper
          title="Right"
          value={minutes(d.right)}
          unit="1 minute"
          surface={surface}
          less={() => side('right', -1)}
          more={() => side('right', 1)}
          arrows="amount"
          right
        />
      </View>
    </>
  );
}

const minutes = (m: number) => (m === 0 ? 'None' : duration(m * 60));

/**
 * Picks one of a few: the one picked is solid paper (an outline at Midnight), or solid in its own color when it has
 * one (a side); the rest a tint of the card.
 */
function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
  surface,
}: {
  label: string;
  value: T;
  options: { value: T; title: string; color?: string }[];
  onChange: (v: T) => void;
  surface: Surface;
}) {
  const c = usePalette();
  return (
    <View style={{ gap: SPACE.near, marginTop: SPACE.part }}>
      <Text variant="footnote" weight={600} color={surface.ink} style={{ opacity: 0.75 }}>
        {label}
      </Text>
      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.near }}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
      >
        {options.map((o) => {
          const on = o.value === value;
          const own = on && o.color ? solid(c, o.color) : null;
          const fill = own ? own.fill : on ? (c.night ? 'transparent' : c.paper) : tint(surface.ink);
          const label = own ? own.ink : on && !c.night ? surface.fill : surface.ink;
          return (
            <Press
              key={o.value}
              give="scale"
              onPress={() => !on && onChange(o.value)}
              accessibilityRole="radio"
              accessibilityLabel={o.title}
              accessibilityState={{ checked: on }}
              fill={{ rest: fill, pressed: on ? fill : tint(surface.ink, true) }}
              style={{
                minHeight: 40,
                paddingHorizontal: SPACE.group,
                borderRadius: PILL,
                justifyContent: 'center',
                backgroundColor: fill,
                borderWidth: on && c.night && !own ? 1.5 : 0,
                borderColor: surface.ink,
              }}
            >
              <Text variant="subheadline" weight={600} color={label}>
                {o.title}
              </Text>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

/** A value with arrows a step either way: a time (earlier, later) or an amount (less, more). */
function Stepper({
  title,
  value,
  unit,
  surface,
  less,
  more,
  right,
  arrows = 'time',
}: {
  title: string;
  value: string;
  /** How far one step goes, for VoiceOver: "5 minutes". */
  unit: string;
  surface: Surface;
  less: () => void;
  more: () => void;
  right?: boolean;
  arrows?: 'time' | 'amount';
}) {
  const [l, m] = arrows === 'time' ? ['earlier', 'later'] : ['less', 'more'];
  return (
    <View style={{ gap: SPACE.part, alignItems: right ? 'flex-end' : 'flex-start' }}>
      <Text variant="footnote" weight={600} color={surface.ink} style={{ opacity: 0.75 }}>
        {title}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
        <Arrow glyph="previous" label={`${title} ${unit} ${l}`} onPress={less} surface={surface} />
        <Text variant="body" weight={700} figures color={surface.ink} style={{ minWidth: 76, textAlign: 'center' }}>
          {value}
        </Text>
        <Arrow glyph="chevron" label={`${title} ${unit} ${m}`} onPress={more} surface={surface} />
      </View>
    </View>
  );
}

function Arrow({
  glyph,
  label,
  onPress,
  surface,
}: {
  glyph: 'previous' | 'chevron';
  label: string;
  onPress: () => void;
  surface: Surface;
}) {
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

/** The ruler's reach: two hours either side of what's on it, on the hour, never past now. */
function reachFor(s: Span, now: number): [number, number] {
  const w0 = Math.floor((s.start - 2 * HOUR) / HOUR) * HOUR;
  const last = Math.ceil(now / HOUR) * HOUR;
  const w1 = Math.min(last, Math.max(w0 + 4 * HOUR, Math.ceil((s.end + 2 * HOUR) / HOUR) * HOUR));
  return [w0, Math.max(w1, w0 + HOUR)];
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
  cur: Span;
};

/** How finely a handle moves for how fast it's dragged (points a millisecond): quick 15 minutes, ordinary 5, slow 1. */
function stepFor(speed: number, was: number) {
  // A little apart going up and coming down, so a steady hand doesn't flicker between two.
  if (was === 1) return speed > 0.13 ? (speed > 0.55 ? 15 : 5) : 1;
  if (was === 15) return speed < 0.4 ? (speed < 0.08 ? 1 : 5) : 15;
  return speed > 0.55 ? 15 : speed < 0.08 ? 1 : 5;
}

/**
 * The time on one ruler: earlier to the left, a mark on each hour, some of them labelled. A sleep has both ends, the
 * stretch asleep filled between a solid handle (fell asleep) and a ringed one (woke up); anything `single` has one
 * solid handle. `onChange` follows the finger, `onRelease` hears where it was let go; the ruler's reach is fixed while
 * it's held, and moves to the time after. `latest` is as late as the start can go.
 */
function TimeRuler({
  span,
  single,
  latest,
  now,
  surface,
  onChange,
  onRelease,
  onHold,
}: {
  span: Span;
  single: boolean;
  latest: number;
  now: number;
  surface: Surface;
  onChange: (s: Span) => void;
  onRelease: (s: Span) => void;
  onHold: (held: boolean) => void;
}) {
  const c = usePalette();
  const ink = surface.ink;
  const faint = tint(ink, true);
  const [reach, setReach] = useState(() => reachFor(span, now));
  const [width, setWidth] = useState(0);
  const [held, setHeld] = useState<{ held: Held; step: number } | null>(null);
  const view = useRef<ComponentRef<typeof View>>(null);
  const left = useRef(0);
  const drag = useRef<Drag | null>(null);
  const [w0, w1] = reach;
  const room = Math.max(1, width - KNOB);
  const X = (t: number) => KNOB / 2 + ((t - w0) / (w1 - w0)) * room;
  const T = (x: number) => w0 + ((x - KNOB / 2) / room) * (w1 - w0);
  const top = Math.min(w1, now);

  const grant = (pageX: number, at: number) => {
    const x = pageX - left.current;
    const xs = X(span.start);
    const xe = X(span.end);
    const ds = Math.abs(x - xs);
    const de = Math.abs(x - xe);
    let h: Held;
    let off = 0;
    if (single) {
      // One handle: taken where it is when the finger lands on it, else it comes to the finger.
      h = 'start';
      if (ds <= 24) off = T(x) - span.start;
    } else if (Math.min(ds, de) <= 24) {
      // On a handle: take it where it is, so it doesn't jump under the finger.
      h = ds < de || (ds === de && x < xs) ? 'start' : 'end';
      off = T(x) - (h === 'start' ? span.start : span.end);
    } else if (x > xs && x < xe) {
      h = 'both';
      off = T(x) - span.start;
    } else h = x < xs ? 'start' : 'end';
    drag.current = { held: h, off, v: T(x) - off, x, t: at, speed: 0.2, step: 5, pressing: false, cur: span };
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
    d.v += dx * ((w1 - w0) / room) * (step === 1 ? 1 / 3 : 1);
    if (step !== 1) d.v += (T(x) - d.off - d.v) * 0.2;
    const unit = step * MIN;
    const m = Math.round(d.v / unit) * unit;
    let { start, end } = d.cur;
    if (single) start = end = Math.max(w0, Math.min(Math.min(top, latest), m));
    else if (d.held === 'start') start = Math.max(w0, Math.min(end - SHORTEST_SLEEP, m));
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
      ticks.push(
        <View
          key={t}
          style={{ position: 'absolute', left: X(t) - 0.5, top: 27, width: 1, height: 6, backgroundColor: faint }}
        />,
      );
    }
  }
  const hours = (w1 - w0) / HOUR;
  const every = hours <= 6 ? 2 : hours <= 12 ? 3 : 4;
  const labels: number[] = [];
  for (let t = w0; t <= w1; t += every * HOUR) labels.push(t);
  const xs = X(span.start);
  const xe = X(span.end);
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
      style={{ height: 64, marginTop: SPACE.group }}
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
          {!single && (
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
          )}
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
              <View style={{ paddingHorizontal: SPACE.near, borderRadius: 9, backgroundColor: ink }}>
                <Text variant="caption" weight={700} figures color={c.night ? c.paper : surface.fill}>
                  {held.step} min
                </Text>
              </View>
            </View>
          )}
          <Knob x={xs} big={!!big('start')} fill={ink} ring={ink} surface={surface} />
          {!single && <Knob x={xe} big={!!big('end')} fill={surface.fill} ring={ink} surface={surface} />}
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

function Knob({
  x,
  big,
  fill,
  ring,
  surface,
}: {
  x: number;
  big: boolean;
  fill: string;
  ring: string;
  surface: Surface;
}) {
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
