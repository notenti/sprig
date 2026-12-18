// Today's pee and poop: first the act (a diaper change, a sit on the potty, an accident), then what happened, on
// the same row. The act done last is the big tile, like Feed's side up next. Tapping an act turns the row into its
// results; tapping a result logs it now and turns the row back. The time, amounts and poop color are in the entry,
// one tap away on the heading's Edit.
//
// A parent who turned on details (Settings › Details when logging) gets one more step after a diaper's Pee, Poop
// or Both: the diaper is already logged, and a lane for each detail comes in (the amounts, then the poop colors, all
// on one screen). Each pick fills in the entry. Picking everything, Done, or a few seconds with no pick (a ring in Done
// unwinds to show them going) sends the row back; Undo takes the diaper back out.
//
// The row rides the belt (src/ui/belt.tsx), one belt per lane. The results come in from the left and go back out to
// the left, the acts go out to the right and come back from the right. So opening runs the belt right, and logging
// or Cancel runs it left. The detail lanes below the first ride the same way, just behind it. Under Reduce Motion
// the row just changes.
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { PRESS_SCALE } from '../../ui/physics';
import { Press } from '../../ui/press';
import Reanimated, { Easing, useSharedValue, withTiming } from 'react-native-reanimated';
import { CountdownRing } from '../../ui/countdown';
import { capitalize } from '../../data/format';
import { lastPee, lastPoop } from '../../data/queries';
import { hasPee, hasPoop, type DiaperKind } from '../../data/model';
import {
  POOP_COLORS,
  type DiaperAmount,
  type DiaperEntry,
  type Entry,
  type EventEntry,
  type PoopColor,
} from '../../data/schema';
import { useSettings, type AskDetails } from '../../data/settings';
import { useTip } from '../../data/tips';
import * as Tracker from '../../data/tracker';
import type { ToiletAct } from '../../data/tracker';
import { DIAPER_AMOUNTS } from '../../data/describe';
import { ButtonLabel, LineButton, SectionHead, TrashButton, useNow } from '../../ui/components';
import { diaperSince } from './Sections';
import { haptic } from '../../ui/haptics';
import { Box, FoldGlyph, JoinedTo, Roll, UnderPanel, useHold, useLinger, type Surface } from '../../ui/unfold';
import { EarlierPanel } from './Unfolds';
import type { Palette } from '../../ui/palette';
import { BELT_GAP as GAP, type BeltSpec, beltWidths, Moving, useBelt } from '../../ui/belt';
import type { Glyph } from '../../ui/glyphs';
import { light, tint } from '../../ui/palette';
import { Icon, POOP_SWATCH, solid, Text, TILE, TILE_H, usePalette, useReduceMotion, SPACE } from '../../ui/theme';
import { editEntry } from '../EntryRow';
import { entryTime } from '../../data/zone';

// The acts and the results are one height, Pee and Poop's (the big tap tiles'), so flipping between them never
// moves anything under the row. Details share that height between their lanes, and a little more.
const ROW_H = TILE_H;
/** How long the heading offers Edit for the entry just logged. */
const EDIT_MS = 30_000;
/** How long the details wait for a pick before the row goes back on its own; each pick starts it again. */
const DETAILS_MS = 5_000;

const ACT_TITLES: Record<ToiletAct, string> = {
  diaper: 'Diaper',
  potty: 'Potty',
  accident: 'Accident',
};
const ACT_GLYPHS: Record<ToiletAct, Glyph> = {
  diaper: 'diaper',
  potty: 'potty',
  accident: 'accident',
};
const RESULTS: Record<ToiletAct, DiaperKind[]> = {
  diaper: ['pee', 'poop', 'both', 'dry'],
  potty: ['pee', 'poop', 'both', 'dry'],
  accident: ['pee', 'poop', 'both'],
};
const DETAIL_TITLES: Record<DiaperKind, string> = {
  pee: 'Pee',
  poop: 'Poop',
  both: 'Pee and poop',
  dry: 'Dry diaper',
};

type Field = keyof AskDetails;
const AMOUNTS = [0, 1, 2] as const satisfies readonly DiaperAmount[];

/** The details a diaper's result asks for on this phone, in lane order. A sit on the potty or an accident has none. */
function fieldsFor(act: ToiletAct, result: DiaperKind, ask: AskDetails): Field[] {
  if (act !== 'diaper') return [];
  const f: Field[] = [];
  if (hasPee(result) && ask.peeAmount) f.push('peeAmount');
  if (hasPoop(result) && ask.poopAmount) f.push('poopAmount');
  if (hasPoop(result) && ask.poopColor) f.push('poopColor');
  return f;
}

type Shown =
  | { kind: 'acts' }
  | { kind: 'results'; act: ToiletAct }
  | { kind: 'details'; act: ToiletAct; result: DiaperKind; id: string; fields: Field[] };
type Tile = {
  key: string;
  weight: number;
  act?: ToiletAct;
  result?: DiaperKind;
  field?: Field;
  value?: DiaperAmount | PoopColor;
};
type Row = { lead: 'diaper' | 'potty'; training: boolean };

const actTiles = (r: Row): Tile[] =>
  (r.training ? (['diaper', 'potty', 'accident'] as const) : (['diaper', 'potty'] as const)).map((a) => ({
    key: `a-${a}`,
    weight: a === r.lead ? 2.2 : 1,
    act: a,
  }));
const resultTiles = (act: ToiletAct): Tile[] =>
  RESULTS[act].map((r) => ({
    key: `r-${r}`,
    weight: r === 'pee' || r === 'poop' ? 1.3 : 1,
    result: r,
  }));
const detailTiles = (f: Field): Tile[] =>
  f === 'poopColor'
    ? POOP_COLORS.map((c) => ({ key: `c-${c}`, weight: 1, field: f, value: c }))
    : AMOUNTS.map((a) => ({ key: `${f}-${a}`, weight: 1, field: f, value: a }));
/** Each lane's tiles, top to bottom. */
const lanesOf = (s: Shown, r: Row): Tile[][] =>
  s.kind === 'acts' ? [actTiles(r)] : s.kind === 'results' ? [resultTiles(s.act)] : s.fields.map(detailTiles);
/** A lane's height: one row of tiles is the big tiles' height; two or three detail lanes share a little more. */
const laneH = (s: Shown) => (s.kind !== 'details' || s.fields.length === 1 ? ROW_H : s.fields.length === 2 ? 72 : 60);

const widths = (tiles: Tile[], width: number) =>
  beltWidths(
    tiles.map((t) => t.weight),
    width,
  );

/** The tile that will rest at `x` once a move ends (a tap in a gap goes to the nearer tile). */
function restingAt(tiles: Tile[], width: number, x: number) {
  const ws = widths(tiles, width);
  let left = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (x < left + ws[i] + GAP / 2) return tiles[i];
    left += ws[i] + GAP;
  }
  return tiles[tiles.length - 1];
}

/** A tap that came while the belt was moving. */
type Queued =
  | { kind: 'open'; act: ToiletAct }
  | { kind: 'pick'; act: ToiletAct; result: DiaperKind; at: number }
  | { kind: 'detail'; field: Field; value: DiaperAmount | PoopColor };

type Lane = { spec: BeltSpec; tiles: (Tile & { arriving: boolean })[] };
type Move = { lanes: Lane[]; from: Shown; to: Shown; row: Row; picked: DiaperKind | null };

/** A result tapped, saved at the tap (stamped with the tap's time, even if it waited for a moving belt). */
const write = (act: ToiletAct, result: DiaperKind, at: number) => Tracker.logToilet(act, result, at);

export function ToiletSection(p: {
  log: Entry[];
  lead: 'diaper' | 'potty';
  training: boolean;
  last: DiaperEntry | EventEntry | undefined;
}) {
  const reduce = useReduceMotion();
  // The heading's figure ("48m ago") moves on by the minute.
  const now = useNow(30_000);
  const { askDetails } = useSettings();
  // Once, after a diaper's time was moved back in the editor: how holding a result does it.
  const tip = useTip('diaper');
  const [width, setWidth] = useState(0);
  const [shown, setShown] = useState<Shown>({ kind: 'acts' });
  const [move, setMove] = useState<Move | null>(null);
  const [logged, setLogged] = useState<{ id: string } | null>(null);
  // Bumped by each detail picked, to start the details' wait again.
  const [picks, setPicks] = useState(0);
  const row: Row = move?.row ?? { lead: p.lead, training: p.training };

  // Edit goes away on its own a little after logging.
  useEffect(() => {
    if (!logged) return;
    const t = setTimeout(() => setLogged(null), EDIT_MS);
    return () => clearTimeout(t);
  }, [logged]);

  const belts = [useBelt(!!move), useBelt(!!move, true), useBelt(!!move, true)];

  // A tap on a tile still arriving (a quick Diaper, then Pee) is felt at once and acted on when the belt stops.
  const [queued, setQueued] = useState<Queued | null>(null);

  // How much of the details' wait is left, for Done's ring.
  const left = useSharedValue(1);

  function go(to: Shown, forward: boolean, next: Row, picked: DiaperKind | null = null) {
    if (move) return;
    if (reduce || !width) {
      setShown(to);
      return;
    }
    const fromLanes = lanesOf(shown, row);
    const toLanes = lanesOf(to, next);
    const lanes: Lane[] = [];
    for (let i = 0; i < Math.max(fromLanes.length, toLanes.length); i++) {
      const from = fromLanes[i] ?? [];
      const into = toLanes[i] ?? [];
      const wFrom = widths(from, width);
      const wTo = widths(into, width);
      const leaving = from.map((t, k) => ({ t, w: wFrom[k], h: laneH(shown), arriving: -1 }));
      const arriving = into.map((t, k) => ({ t, w: wTo[k], h: laneH(to), arriving: k }));
      const order = forward ? [...leaving, ...arriving] : [...arriving, ...leaving];
      lanes.push({
        spec: {
          width,
          forward,
          slots: order.map((o) => ({ w: o.w, h: o.h, arriving: o.arriving })),
          hFrom: from.length ? laneH(shown) : 0,
          hTo: into.length ? laneH(to) : 0,
        },
        tiles: order.map((o) => ({
          ...o.t,
          key: `${o.arriving < 0 ? 'out' : 'in'}-${o.t.key}`,
          arriving: o.arriving >= 0,
        })),
      });
    }
    // Done's ring comes in full with the details and starts to unwind once they've landed.
    if (to.kind === 'details') left.set(1);
    setMove({ lanes, from: shown, to, row: next, picked });
    // Every lane has stopped: draw the new row at rest, with nothing moved or scaled.
    let running = lanes.length;
    lanes.forEach((l, i) =>
      belts[i].run(
        l.spec,
        () => {
          if (--running > 0) return;
          setShown(to);
          setMove(null);
        },
        i * 40,
      ),
    );
  }

  const open = (act: ToiletAct) => go({ kind: 'results', act }, false, row);
  const cancel = () => go({ kind: 'acts' }, true, row);
  const pick = (act: ToiletAct, result: DiaperKind, at: number) => {
    if (shown.kind !== 'results' || move) return;
    const id = write(act, result, at);
    setLogged({ id });
    const fields = fieldsFor(act, result, askDetails);
    // The diaper is logged; its details ride in on the same belt, further into the row.
    if (fields.length) return go({ kind: 'details', act, result, id, fields }, false, row, result);
    // The row the log now makes: the act just done is the big one (an accident leaves it as it was), and a sit on
    // the potty or an accident starts training.
    go(
      { kind: 'acts' },
      true,
      {
        lead: act === 'accident' ? row.lead : act,
        training: row.training || act !== 'diaper',
      },
      result,
    );
  };
  const detail = (field: Field, value: DiaperAmount | PoopColor) => {
    if (shown.kind !== 'details' || move) return;
    Tracker.setDiaperDetail(shown.id, { [field]: value });
    const e = p.log.find((x) => x.id === shown.id) as DiaperEntry | undefined;
    const now = { ...e, [field]: value } as Partial<DiaperEntry>;
    // Everything asked is picked: back at once. Otherwise the wait starts again.
    if (shown.fields.every((f) => now[f] != null))
      go({ kind: 'acts' }, true, { lead: 'diaper', training: row.training });
    else setPicks((n) => n + 1);
  };
  const done = () => go({ kind: 'acts' }, true, { lead: p.lead, training: p.training });
  const undo = () => {
    if (shown.kind !== 'details') return;
    Tracker.remove(shown.id);
    setLogged(null);
    go({ kind: 'acts' }, true, { lead: p.lead, training: p.training });
  };
  // The details wait a few seconds for a pick, then go back on their own. Done's ring unwinds as they wait.
  const waiting = shown.kind === 'details' && !move;
  useEffect(() => {
    if (!waiting) return;
    left.set(1);
    if (!reduce) left.set(withTiming(0, { duration: DETAILS_MS, easing: Easing.linear }));
    const t = setTimeout(() => go({ kind: 'acts' }, true, { lead: p.lead, training: p.training }), DETAILS_MS);
    return () => clearTimeout(t);
    // oxlint-disable-next-line react/exhaustive-deps
  }, [waiting, picks]);

  // A tap felt now; done now, or once the belt stops if it's moving.
  const press = (q: Queued) => {
    // One tap waits at a time: the first wins, so a second tap in the same slide can't undo it.
    if (move && queued) return;
    if (q.kind === 'pick') haptic.logged();
    else haptic.act();
    if (move) setQueued(q);
    else act(q);
  };
  const act = (q: Queued) =>
    q.kind === 'open' ? open(q.act) : q.kind === 'pick' ? pick(q.act, q.result, q.at) : detail(q.field, q.value);
  // The belt has stopped: do what was tapped while it moved.
  useEffect(() => {
    if (move || !queued) return;
    // oxlint-disable-next-line react/set-state-in-effect
    setQueued(null);
    act(queued);
    // oxlint-disable-next-line react/exhaustive-deps
  }, [move, queued]);

  // A result held open, its half unfolded under the row to log it a little earlier. Anything else folds it.
  // The result held open, and when it opened (its ruler counts back from then).
  const [opened, setOpened] = useState<{
    key: string;
    act: ToiletAct;
    result: DiaperKind;
    end: number;
  } | null>(null);
  const [back, setBack] = useState(5);
  if (opened && (move || shown.kind !== 'results' || shown.act !== opened.act)) setOpened(null);
  const joined = useLinger(opened);
  // A touch that may become a hold: which result, and how far it has grown its half under the finger.
  const [pressing, setPressing] = useState<string | null>(null);
  const growth = useSharedValue(0);

  const target = move?.to ?? shown;
  // At rest: how long since the last change (or, while potty training, the last pee), and what it was.
  const diaper = diaperSince({ pee: lastPee(p.log), poop: lastPoop(p.log), training: row.training, now });
  const sub =
    target.kind === 'results'
      ? 'What happened?'
      : target.kind === 'details'
        ? `Saved. ${askLine(target.fields)}`
        : (tip.line ?? diaper.line);
  const title =
    target.kind === 'results'
      ? ACT_TITLES[target.act]
      : target.kind === 'details'
        ? DETAIL_TITLES[target.result]
        : row.training
          ? 'Diaper and potty'
          : 'Diaper';
  const justLogged = logged && target.kind === 'acts' ? p.log.find((e) => e.id === logged.id) : undefined;
  // The entry the details fill in, for the picks it shows.
  const detailOf = (s: Shown) =>
    s.kind === 'details' ? (p.log.find((e) => e.id === s.id) as DiaperEntry | undefined) : undefined;
  // The result tapped: drawn picked as it leaves (or, tapped while arriving, as it lands).
  const queuedResult = queued?.kind === 'pick' ? queued.result : null;

  const static_ = !move && width > 0;
  const restLanes = static_ ? lanesOf(shown, row) : [];
  const c = usePalette();
  // The result joined to its half, where it sits in the row, and its fill (the half's).
  const heldTiles = shown.kind === 'results' ? lanesOf(shown, row)[0] : [];
  const heldIndex = heldTiles.findIndex((t) => t.key === (joined?.key ?? pressing));
  const heldWs = widths(heldTiles, width);

  return (
    <View>
      <SectionHead
        title={title}
        sub={sub}
        // Picking: the title over its line ("What happened?") with the controls at the right, as Feed's and Sleep's
        // headings, so nothing below moves. A one-off tip takes the right side instead.
        since={target.kind !== 'acts' ? null : tip.line ? undefined : diaper.since}
        saved={logged?.id ?? null}
        inline
      >
        {target.kind === 'results' ? (
          <TrashButton onPress={cancel} label="Cancel" hint="Goes back without logging anything" />
        ) : target.kind === 'details' ? (
          <View style={{ flexDirection: 'row', gap: SPACE.near }}>
            <LineButton
              style={{ minHeight: 44, paddingHorizontal: SPACE.group, borderRadius: 10 }}
              onPress={undo}
              accessibilityHint="Takes back the diaper just logged"
            >
              <ButtonLabel title="Undo" />
            </LineButton>
            <DoneButton left={left} ring={!reduce} onPress={done} />
          </View>
        ) : justLogged ? (
          <LineButton
            style={{ minHeight: 44, paddingHorizontal: SPACE.group, borderRadius: 10 }}
            onPress={() => editEntry(justLogged)}
            accessibilityHint="Opens what you just logged, to change the time or add details"
          >
            <ButtonLabel title="Edit" glyph="edit" />
          </LineButton>
        ) : null}
      </SectionHead>
      {belts.map((b, li) => {
        const lane = move?.lanes[li];
        const tiles = restLanes[li];
        if (li > 0 && !lane && !tiles) return null;
        const h = lane ? lane.spec.hFrom : laneH(shown);
        const gap = li > 0 && (lane ? lane.spec.hFrom > 0 : true) ? GAP : 0;
        const toTiles = move ? lanesOf(move.to, move.row)[li] : undefined;
        return (
          <Reanimated.View
            key={li}
            style={[{ height: h, marginTop: gap }, b.heightStyle]}
            onLayout={li === 0 ? (e) => setWidth(e.nativeEvent.layout.width) : undefined}
          >
            {tiles &&
              (() => {
                const ws = widths(tiles, width);
                return tiles.map((t, i) => {
                  const x = ws.slice(0, i).reduce((n, w) => n + w + GAP, 0);
                  const act = shown.kind === 'results' ? shown.act : null;
                  const result = act && t.result ? t.result : null;
                  return (
                    <ToiletTile
                      key={t.key}
                      a11y={a11y(t, act, row, p.log, detailOf(shown))}
                      holdLabel={result ? 'Log it a little earlier' : null}
                      open={opened?.key === t.key}
                      charging={!opened}
                      onPressing={(on) => setPressing(on ? t.key : null)}
                      onHold={() => {
                        if (!act || !result) return;
                        tip.hide();
                        setBack(5);
                        setOpened((o) =>
                          o?.key === t.key
                            ? null
                            : {
                                key: t.key,
                                act,
                                result,
                                end: Date.now(),
                              },
                        );
                      }}
                      onPress={() => {
                        // With a half open, any tap on the row only folds it: the half's button is what logs.
                        if (opened) return setOpened(null);
                        if (t.act) press({ kind: 'open', act: t.act });
                        else if (t.field && t.value !== undefined)
                          press({
                            kind: 'detail',
                            field: t.field,
                            value: t.value,
                          });
                        else if (act && t.result)
                          press({
                            kind: 'pick',
                            act,
                            result: t.result,
                            at: Date.now(),
                          });
                      }}
                      left={x}
                      width={ws[i]}
                      height={laneH(shown)}
                    >
                      <JoinedTo growth={t.key === (joined?.key ?? pressing) ? growth : null}>
                        <Face
                          tile={t}
                          act={act}
                          row={row}
                          log={p.log}
                          height={laneH(shown)}
                          entry={detailOf(shown)}
                          picked={queuedResult != null && t.result === queuedResult}
                          open={opened?.key === t.key}
                        />
                      </JoinedTo>
                    </ToiletTile>
                  );
                });
              })()}
            {lane &&
              move &&
              lane.tiles.map((t, i) => {
                const state = t.arriving ? move.to : move.from;
                const act = state.kind === 'results' ? state.act : null;
                return (
                  <Moving key={t.key} index={i} layout={b.layout} spec={lane.spec}>
                    <Face
                      tile={t}
                      act={act}
                      row={row}
                      log={p.log}
                      height={lane.spec.slots[i].h}
                      entry={detailOf(state)}
                      picked={!!t.result && (t.arriving ? t.result === queuedResult : t.result === move.picked)}
                    />
                  </Moving>
                );
              })}
            {lane && move && toTiles && (
              // A tap while the belt moves goes to the tile that will rest under the finger, not whatever is passing
              // there: a quick thumb aims where Pee will be.
              <Pressable
                accessible={false}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  right: 0,
                  bottom: 0,
                }}
                onPress={(e) => {
                  const t = restingAt(toTiles, width, e.nativeEvent.locationX);
                  const act = move.to.kind === 'results' ? move.to.act : null;
                  if (t.act) press({ kind: 'open', act: t.act });
                  else if (t.field && t.value !== undefined) press({ kind: 'detail', field: t.field, value: t.value });
                  else if (act && t.result)
                    press({
                      kind: 'pick',
                      act,
                      result: t.result,
                      at: Date.now(),
                    });
                }}
              />
            )}
          </Reanimated.View>
        );
      })}
      <UnderPanel
        open={!!opened}
        pressed={!!pressing && !opened}
        growth={growth}
        fill={heldIndex < 0 ? c.wash : resultLook(c, heldTiles[heldIndex].result!).fill}
        left={heldIndex < 0 ? 0 : heldWs.slice(0, heldIndex).reduce((n, w) => n + w + GAP, 0)}
        width={heldIndex < 0 ? 0 : heldWs[heldIndex]}
        row={width}
      >
        {joined && heldIndex >= 0 && (
          <EarlierPanel
            surface={resultLook(c, joined.result)}
            label="Happened earlier"
            pick={{ end: joined.end, back, setBack }}
            button={(at) => `Log ${resultTitle(joined.act, joined.result).toLowerCase()} at ${at}`}
            run={(at) => {
              setOpened(null);
              press({ kind: 'pick', act: joined.act, result: joined.result, at });
            }}
          />
        )}
      </UnderPanel>
    </View>
  );
}

/** A result's fill and the ink on it: Pee and Poop solid in their colors, the rest on wash. */
function resultLook(c: Palette, r: DiaperKind): Surface {
  return r === 'pee' ? solid(c, c.rain) : r === 'poop' ? solid(c, c.bark) : { fill: c.wash, ink: c.ink };
}

/**
 * A tile of the Diaper row. A result can be held: it settles under the finger, its half opens under the row (the
 * section decides) and its glyph rolls to a check, and a tap on the row then folds it away.
 */
function ToiletTile(p: {
  a11y: object;
  holdLabel: string | null;
  open: boolean;
  charging: boolean;
  onPressing: (on: boolean) => void;
  onHold: () => void;
  onPress: () => void;
  left: number;
  width: number;
  height: number;
  children: ReactNode;
}) {
  const holdable = !!p.holdLabel;
  const hold = useHold(p.onHold, {
    charging: holdable && p.charging,
    onPressIn: () => holdable && p.onPressing(true),
    onPressOut: () => holdable && p.onPressing(false),
  });
  return (
    <View style={{ position: 'absolute', left: p.left, top: 0, width: p.width, height: p.height }}>
      <Press
        give={holdable ? 'none' : 'scale'}
        scale={PRESS_SCALE.tile}
        accessibilityRole="button"
        {...p.a11y}
        {...(holdable ? hold : {})}
        {...(p.open ? { accessibilityHint: 'Logs it at the time picked below' } : {})}
        accessibilityState={holdable ? { expanded: p.open } : undefined}
        accessibilityActions={
          holdable ? [{ name: 'longpress', label: p.open ? 'Fold it away' : p.holdLabel! }] : undefined
        }
        onAccessibilityAction={holdable ? p.onHold : undefined}
        onPress={p.onPress}
        style={{ flex: 1 }}
      >
        {p.children}
      </Press>
    </View>
  );
}

/** The details' heading line: what they ask. */
function askLine(fields: Field[]) {
  const amounts = fields.filter((f) => f !== 'poopColor').length;
  const color = fields.includes('poopColor');
  if (amounts && color) return amounts > 1 ? 'Sizes and color?' : 'Size and color?';
  if (color) return 'What color?';
  return amounts > 1 ? 'How much of each?' : 'How much?';
}

/**
 * Done, while the details wait: a small ring in it unwinds as the seconds go, and the row goes back when it's gone.
 * Under Reduce Motion it's plain Done (the wait still runs).
 */
function DoneButton({
  left,
  ring: showRing,
  onPress,
}: {
  left: ReturnType<typeof useSharedValue<number>>;
  ring: boolean;
  onPress: () => void;
}) {
  const c = usePalette();
  return (
    <LineButton
      style={{ minHeight: 44, paddingHorizontal: SPACE.group, borderRadius: 10 }}
      onPress={onPress}
      accessibilityHint="Goes back; the diaper stays logged"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
        {showRing && <CountdownRing left={left} ink={c.ink} track={c.hairline} />}
        <ButtonLabel title="Done" />
      </View>
    </LineButton>
  );
}

/** A tile's face, the same at rest and on the belt. */
function Face({
  tile,
  act,
  row,
  height,
  entry,
  picked = false,
  open = false,
}: {
  /** Held open: its glyph rolls to a check. */
  open?: boolean;
  tile: Tile;
  act: ToiletAct | null;
  row: Row;
  log: Entry[];
  height: number;
  /** The diaper the details fill in: a detail tile shows whether it's the one picked. */
  entry?: DiaperEntry;
  /** The result just tapped: it fills, so a quiet tile (Both, Dry, Nothing) shows the tap as plainly as Pee does. */
  picked?: boolean;
}) {
  const c = usePalette();
  const box = {
    flex: 1,
    height,
    borderRadius: TILE,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: SPACE.part,
  };
  // A result's glyph, rolling to the fold chevron while its half is open.
  const roll = (glyph: ReactNode, color: string, text: 'title3' | 'subheadline') => (
    <Roll index={open ? 1 : 0} items={[glyph, <FoldGlyph key="fold" role="solo" text={text} color={color} />]} />
  );
  if (tile.field && tile.value !== undefined)
    return <DetailFace field={tile.field} value={tile.value} on={entry?.[tile.field] === tile.value} height={height} />;
  if (tile.act) {
    const a = tile.act;
    // A diaper and the potty are iris (the act; pee and poop are what came of it); an accident is ink.
    const color = a === 'accident' ? null : c.iris;
    if (a === row.lead) {
      const { fill, ink } = solid(c, color ?? c.ink);
      return (
        <Box
          style={[
            box,
            {
              backgroundColor: fill,
              flexDirection: 'row',
              justifyContent: 'flex-start',
              gap: SPACE.near,
              paddingHorizontal: SPACE.group,
            },
          ]}
        >
          <Icon name={ACT_GLYPHS[a]} role="lead" color={ink} />
          <View style={{ flexShrink: 1 }}>
            <Text size={19} weight={600} color={ink} numberOfLines={1}>
              {ACT_TITLES[a]}
            </Text>
            <Text variant="footnote" color={ink} style={{ opacity: c.night ? 1 : 0.8 }} numberOfLines={1}>
              {a === 'diaper' ? 'Then what was in it' : 'Then what happened'}
            </Text>
          </View>
        </Box>
      );
    }
    return (
      <Box style={[box, { backgroundColor: color ? tint(color) : c.wash }]}>
        <Icon name={ACT_GLYPHS[a]} role="solo" text="subheadline" color={color ?? c.ink} />
        <Text variant="subheadline" color={color ?? c.ink} numberOfLines={1}>
          {ACT_TITLES[a]}
        </Text>
      </Box>
    );
  }
  const r = tile.result!;
  if (r === 'pee' || r === 'poop') {
    const color = r === 'pee' ? c.rain : c.bark;
    const ink = solid(c, color).ink;
    return (
      <Box style={[box, { backgroundColor: solid(c, color).fill }]}>
        {roll(<Icon key="r" name={r} role="solo" text="title3" color={ink} />, ink, 'title3')}
        <Text variant="title3" weight={600} color={ink}>
          {r === 'pee' ? 'Pee' : 'Poop'}
        </Text>
      </Box>
    );
  }
  if (picked) {
    // Both fills with both its colors, pee then poop; Dry and Nothing are the act alone, in iris.
    const ink = solid(c, r === 'both' ? c.rain : c.iris).ink;
    return (
      <Box
        style={[
          box,
          {
            backgroundColor: solid(c, r === 'both' ? c.bark : c.iris).fill,
            overflow: 'hidden',
          },
        ]}
      >
        {r === 'both' && (
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: '50%',
              backgroundColor: solid(c, c.rain).fill,
            }}
          />
        )}
        <Icon
          name={r === 'both' ? 'peeAndPoop' : act === 'potty' ? 'potty' : 'diaper'}
          role="solo"
          text="subheadline"
          color={ink}
          second={ink}
        />
        <Text variant="subheadline" weight={600} color={ink} numberOfLines={1}>
          {resultTitle(act, r)}
        </Text>
      </Box>
    );
  }
  return (
    <Box style={[box, { backgroundColor: c.wash }]}>
      {roll(
        r === 'both' ? (
          <Icon key="r" name="peeAndPoop" role="solo" text="subheadline" color={c.rain} second={c.bark} />
        ) : (
          <Icon key="r" name={act === 'potty' ? 'potty' : 'diaper'} role="solo" text="subheadline" color={c.iris} />
        ),
        c.ink,
        'subheadline',
      )}
      <Text variant="subheadline" numberOfLines={1}>
        {resultTitle(act, r)}
      </Text>
    </Box>
  );
}

const resultTitle = (act: ToiletAct | null, r: DiaperKind) =>
  r === 'pee' ? 'Pee' : r === 'poop' ? 'Poop' : r === 'both' ? 'Both' : act === 'potty' ? 'Nothing' : 'Dry';

/** The last diaper change, or the last sit on the potty (an accident isn't one), for the big tile's line. */
function lastOf(log: Entry[], act: ToiletAct) {
  return log.find((e) =>
    act === 'diaper'
      ? e.kind === 'diaper'
      : e.kind === 'potty' && e.outcome === (act === 'accident' ? 'accident' : 'potty'),
  );
}

function a11y(t: Tile, act: ToiletAct | null, row: Row, log: Entry[], entry?: DiaperEntry) {
  if (t.field && t.value !== undefined) {
    const what =
      t.field === 'poopColor'
        ? `${capitalize(t.value as PoopColor)} poop`
        : `${DIAPER_AMOUNTS[t.value as DiaperAmount]} ${t.field === 'peeAmount' ? 'pee' : 'poop'}`;
    return {
      accessibilityLabel: what,
      accessibilityState: { selected: entry?.[t.field] === t.value },
    };
  }
  if (t.act) {
    const last = lastOf(log, t.act);
    return {
      accessibilityLabel: t.act === 'diaper' ? 'Diaper change' : t.act === 'potty' ? 'Sat on the potty' : 'Accident',
      accessibilityValue: t.act === row.lead && last ? { text: `Last at ${entryTime(last)}` } : undefined,
      accessibilityHint: 'Then pick what happened',
    };
  }
  const r = t.result!;
  const what = r === 'both' ? 'pee and poop' : r === 'dry' ? (act === 'potty' ? 'nothing' : 'a dry diaper') : r;
  const where = act === 'potty' ? ' in the potty' : act === 'accident' ? ', an accident' : '';
  return { accessibilityLabel: `Log ${what}${where}` };
}

/**
 * A detail's tile. An amount is pee's or poop's own tint with its glyph drawn at three sizes, solid once picked. A
 * color is a quiet wash tile with a dot of that color (the swatches are the same as the editor's); picked, it turns
 * solid ink, as a picked chip does.
 */
function DetailFace({
  field,
  value,
  on,
  height,
}: {
  field: Field;
  value: DiaperAmount | PoopColor;
  on: boolean;
  height: number;
}) {
  const c = usePalette();
  const box = {
    flex: 1,
    height,
    borderRadius: TILE,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: SPACE.near,
  };
  if (field === 'poopColor') {
    const color = value as PoopColor;
    const ink = solid(c, c.ink);
    // A swatch close to the ground (black in the dark, white in the light) gets a stronger ring, so it still reads.
    const faint = c === light ? color === 'white' : color === 'black';
    return (
      <Box style={[box, { backgroundColor: on ? ink.fill : c.wash }]}>
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: 10,
            backgroundColor: POOP_SWATCH[color],
            borderWidth: 1.5,
            borderColor: on ? ink.ink : faint ? c.secondary : c.hairline,
          }}
        />
        <Text variant="footnote" weight={on ? 600 : 500} color={on ? ink.ink : c.ink} numberOfLines={1}>
          {capitalize(color)}
        </Text>
      </Box>
    );
  }
  const amount = value as DiaperAmount;
  const color = field === 'peeAmount' ? c.rain : c.bark;
  const ink = on ? solid(c, color).ink : color;
  const sizes = height >= ROW_H ? [18, 24, 30] : [16, 21, 26];
  return (
    <Box style={[box, { backgroundColor: on ? solid(c, color).fill : tint(color) }]}>
      {/* One box for all three sizes, so the labels line up and only the glyph grows. */}
      <View style={{ height: sizes[2], justifyContent: 'flex-end', alignItems: 'center' }}>
        <Icon name={field === 'peeAmount' ? 'pee' : 'poop'} size={sizes[amount]} color={ink} />
      </View>
      <Text
        variant={height >= ROW_H ? 'subheadline' : 'footnote'}
        weight={on ? 600 : 500}
        color={ink}
        numberOfLines={1}
      >
        {DIAPER_AMOUNTS[amount]}
      </Text>
    </Box>
  );
}
