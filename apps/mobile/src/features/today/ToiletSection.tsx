// Today's pee and poop: first the act (a diaper change, a sit on the potty, an accident), then what happened, on
// the same row. The act done last is the big tile, like Feed's side up next. Tapping an act turns the row into its
// results; tapping a result logs it now and turns the row back. The time, amounts and poop color are in the entry,
// one tap away on the heading's Edit.
//
// The row rides the belt (src/ui/belt.tsx). The results come in from the left and go back out to the left, the acts
// go out to the right and come back from the right. So opening runs the belt right, and logging or Cancel runs it
// left. Under Reduce Motion the row just changes.
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Reanimated from 'react-native-reanimated';
import { time } from '../../data/format';
import { type DiaperKind } from '../../data/model';
import type { DiaperEntry, Entry, EventEntry } from '../../data/schema';
import * as Tracker from '../../data/tracker';
import type { ToiletAct } from '../../data/tracker';
import { ButtonLabel, LineButton, SectionHead, success, tap } from '../../ui/components';
import { BELT_GAP as GAP, type BeltSpec, beltWidths, Moving, useBelt } from '../../ui/belt';
import type { Glyph } from '../../ui/glyphs';
import { Icon, solid, Text, TILE, usePalette, useReduceMotion } from '../../ui/theme';
import { editEntry } from '../EntryRow';

// The acts and the results are one height, Pee and Poop's (the big tap tiles'), so flipping between them never
// moves anything under the row.
const ROW_H = 96;
/** How long the heading offers Edit for the entry just logged. */
const EDIT_MS = 30_000;

const ACT_TITLES: Record<ToiletAct, string> = { diaper: 'Diaper', potty: 'Potty', accident: 'Accident' };
const ACT_GLYPHS: Record<ToiletAct, Glyph> = { diaper: 'diaper', potty: 'potty', accident: 'accident' };
const RESULTS: Record<ToiletAct, DiaperKind[]> = {
  diaper: ['pee', 'poop', 'both', 'dry'],
  potty: ['pee', 'poop', 'both', 'dry'],
  accident: ['pee', 'poop', 'both'],
};

type Shown = { kind: 'acts' } | { kind: 'results'; act: ToiletAct };
type Tile = { key: string; weight: number; act?: ToiletAct; result?: DiaperKind };
type Row = { lead: 'diaper' | 'potty'; training: boolean };

const actTiles = (r: Row): Tile[] =>
  (r.training ? (['diaper', 'potty', 'accident'] as const) : (['diaper', 'potty'] as const)).map((a) => ({ key: `a-${a}`, weight: a === r.lead ? 2.2 : 1, act: a }));
const resultTiles = (act: ToiletAct): Tile[] => RESULTS[act].map((r) => ({ key: `r-${r}`, weight: r === 'pee' || r === 'poop' ? 1.3 : 1, result: r }));
const tilesOf = (s: Shown, r: Row) => (s.kind === 'acts' ? actTiles(r) : resultTiles(s.act));
const heightOf = (_s: Shown) => ROW_H;

const widths = (tiles: Tile[], width: number) => beltWidths(tiles.map((t) => t.weight), width);

/** The tile that will rest at `x` once a move ends (a tap in a gap goes to the nearer tile). */
function restingAt(to: Shown, r: Row, width: number, x: number) {
  const tiles = tilesOf(to, r);
  const ws = widths(tiles, width);
  let left = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (x < left + ws[i] + GAP / 2) return tiles[i];
    left += ws[i] + GAP;
  }
  return tiles[tiles.length - 1];
}

/** A tap that came while the belt was moving. */
type Queued = { kind: 'open'; act: ToiletAct } | { kind: 'pick'; act: ToiletAct; result: DiaperKind; at: number };

type Move = { spec: BeltSpec; tiles: (Tile & { act0: ToiletAct | null })[]; to: Shown; row: Row; save: Save | null };

/**
 * A result tapped but not saved yet. Saving redraws all of Today: done at the tap it holds the belt still for that
 * long, and done while the belt runs it makes the belt stutter. So it's saved once the belt stops (or at once, if the
 * row goes away first), stamped with the time of the tap.
 */
type Save = { act: ToiletAct; result: DiaperKind; at: number };
const tapped = (act: ToiletAct, result: DiaperKind): Save => ({ act, result, at: Date.now() });
const write = (s: Save) => Tracker.logToilet(s.act, s.result, s.at);

/** What a save will be, shaped like the entry for the heading's line while the belt runs. */
function asEntry(s: Save) {
  const pee = s.result === 'pee' || s.result === 'both';
  const poop = s.result === 'poop' || s.result === 'both';
  if (s.act === 'diaper') return { kind: 'diaper', at: s.at, pee, poop } as DiaperEntry;
  return { kind: 'potty', at: s.at, pee, poop, outcome: s.act === 'accident' ? 'accident' : 'potty' } as EventEntry;
}

export function ToiletSection(p: { log: Entry[]; lead: 'diaper' | 'potty'; training: boolean; last: DiaperEntry | EventEntry | undefined }) {
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const [shown, setShown] = useState<Shown>({ kind: 'acts' });
  const [move, setMove] = useState<Move | null>(null);
  // What was just logged, shown at once (Edit, the heading) though it's saved only when the belt stops.
  const [logged, setLogged] = useState<{ id: string | null; save: Save } | null>(null);
  const row: Row = move?.row ?? { lead: p.lead, training: p.training };

  // Edit goes away on its own a little after logging.
  useEffect(() => {
    if (!logged) return;
    const t = setTimeout(() => setLogged(null), EDIT_MS);
    return () => clearTimeout(t);
  }, [logged]);

  const { layout, heightStyle, run } = useBelt(!!move);

  // A result tapped, saved once the belt is moving (so the counts change with the tap, and the save's redraw of Today
  // doesn't hold up the belt's start). If the row goes away first (a tap elsewhere), it's saved then.
  const unsaved = useRef<Save | null>(null);
  useEffect(
    () => () => {
      if (unsaved.current) write(unsaved.current);
    },
    [],
  );
  /** Saves the waiting result, if any, and returns its id. */
  function flush() {
    const s = unsaved.current;
    if (!s) return null;
    unsaved.current = null;
    const id = write(s);
    setLogged({ id, save: s });
    return id;
  }

  // A tap on a tile still arriving (a quick Diaper, then Pee) is felt at once and acted on when the belt stops.
  const [queued, setQueued] = useState<Queued | null>(null);

  function go(to: Shown, forward: boolean, next: Row, save: Save | null = null) {
    if (move) return;
    unsaved.current = save;
    if (save) setLogged({ id: null, save });
    if (reduce || !width) {
      flush();
      setShown(to);
      return;
    }
    const from = tilesOf(shown, row);
    const into = tilesOf(to, next);
    const wFrom = widths(from, width);
    const wTo = widths(into, width);
    const leaving = from.map((t, i) => ({ t, w: wFrom[i], h: heightOf(shown), arriving: -1 }));
    const arriving = into.map((t, i) => ({ t, w: wTo[i], h: heightOf(to), arriving: i }));
    const order = forward ? [...leaving, ...arriving] : [...arriving, ...leaving];
    const spec: BeltSpec = { width, forward, slots: order.map((o) => ({ w: o.w, h: o.h, arriving: o.arriving })), hFrom: heightOf(shown), hTo: heightOf(to) };
    setMove({
      spec,
      tiles: order.map((o) => {
        const state = o.arriving < 0 ? shown : to;
        return { ...o.t, key: `${o.arriving < 0 ? 'out' : 'in'}-${o.t.key}`, act0: state.kind === 'results' ? state.act : null };
      }),
      to,
      row: next,
      save,
    });
    if (save) requestAnimationFrame(() => requestAnimationFrame(flush));
    // The belt has stopped: draw the new row at rest, with nothing moved or scaled.
    run(spec, () => {
      flush();
      setShown(to);
      setMove(null);
    });
  }

  const open = (act: ToiletAct) => go({ kind: 'results', act }, false, row);
  const cancel = () => go({ kind: 'acts' }, true, row);
  const pick = (act: ToiletAct, result: DiaperKind, at?: number) => {
    if (shown.kind !== 'results' || move) return;
    // The row the log now makes: the act just done is the big one (an accident leaves it as it was), and a sit on
    // the potty or an accident starts training.
    const save = tapped(act, result);
    go({ kind: 'acts' }, true, { lead: act === 'accident' ? row.lead : act, training: row.training || act !== 'diaper' }, at ? { ...save, at } : save);
  };
  // A tap felt now; done now, or once the belt stops if it's moving.
  const press = (q: Queued) => {
    // One tap waits at a time: the first wins, so a second tap in the same slide can't undo it.
    if (move && queued) return;
    if (q.kind === 'open') tap();
    else success();
    if (move) setQueued(q);
    else if (q.kind === 'open') open(q.act);
    else pick(q.act, q.result);
  };
  // The belt has stopped: do what was tapped while it moved.
  useEffect(() => {
    if (move || !queued) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQueued(null);
    if (queued.kind === 'open') open(queued.act);
    else pick(queued.act, queued.result, queued.at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [move, queued]);

  const sub = (move?.to ?? shown).kind === 'results' ? 'What happened?' : lastLine(logged && !logged.id ? asEntry(logged.save) : p.last);
  const title = (move?.to ?? shown).kind === 'results' ? ACT_TITLES[((move?.to ?? shown) as { act: ToiletAct }).act] : row.training ? 'Diaper and potty' : 'Diaper';
  // Edit shows from the tap; pressed before the belt stops, it saves first.
  const canEdit = !!logged && (move?.to ?? shown).kind === 'acts';
  const edit = () => {
    if (!logged) return;
    const id = logged.id ?? flush();
    if (id) editEntry({ ...asEntry(logged.save), id } as Entry);
  };
  // The result tapped: drawn picked as it leaves (or, tapped while arriving, as it lands).
  const picked = queued?.kind === 'pick' ? queued.result : move?.save?.result;

  const static_ = !move && width > 0;
  const tiles = static_ ? tilesOf(shown, row) : [];
  const ws = static_ ? widths(tiles, width) : [];

  return (
    <View>
      <SectionHead title={title} sub={sub}>
        {(move?.to ?? shown).kind === 'results' ? (
          <LineButton style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 10 }} onPress={cancel} accessibilityHint="Goes back without logging anything">
            <ButtonLabel title="Cancel" />
          </LineButton>
        ) : canEdit ? (
          <LineButton style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 10 }} onPress={edit} accessibilityHint="Opens what you just logged, to change the time or add details">
            <ButtonLabel title="Edit" glyph="edit" />
          </LineButton>
        ) : null}
      </SectionHead>
      <Reanimated.View style={[{ height: heightOf(shown) }, heightStyle]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {static_ &&
          tiles.map((t, i) => {
            const x = ws.slice(0, i).reduce((n, w) => n + w + GAP, 0);
            const act = shown.kind === 'results' ? shown.act : null;
            return (
              <Pressable
                key={t.key}
                accessibilityRole="button"
                {...a11y(t, act, row, p.log)}
                onPress={() => (t.act ? press({ kind: 'open', act: t.act }) : act && t.result && press({ kind: 'pick', act, result: t.result, at: Date.now() }))}
                style={({ pressed }) => ({ position: 'absolute', left: x, top: 0, width: ws[i], height: heightOf(shown), transform: [{ scale: pressed ? 0.96 : 1 }] })}
              >
                <Face tile={t} act={act} row={row} log={p.log} height={heightOf(shown)} picked={queued?.kind === 'pick' && t.result === queued.result} />
              </Pressable>
            );
          })}
        {move &&
          move.tiles.map((t, i) => {
            const arriving = move.spec.slots[i].arriving >= 0;
            const act = t.act0;
            return (
              <Moving key={t.key} index={i} layout={layout} spec={move.spec}>
                <Face tile={t} act={act} row={row} log={p.log} height={move.spec.slots[i].h} save={move.save} picked={!!t.result && t.result === picked && (arriving === (queued != null))} />
              </Moving>
            );
          })}
        {move && (
          // A tap while the belt moves goes to the tile that will rest under the finger, not whatever is passing
          // there: a quick thumb aims where Pee will be.
          <Pressable
            accessible={false}
            style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
            onPress={(e) => {
              const t = restingAt(move.to, move.row, width, e.nativeEvent.locationX);
              const act = move.to.kind === 'results' ? move.to.act : null;
              if (t.act) press({ kind: 'open', act: t.act });
              else if (act && t.result) press({ kind: 'pick', act, result: t.result, at: Date.now() });
            }}
          />
        )}
      </Reanimated.View>
    </View>
  );
}

/** A tile's face, the same at rest and on the belt. */
function Face({
  tile,
  act,
  row,
  log,
  height,
  save,
  picked = false,
}: {
  tile: Tile;
  act: ToiletAct | null;
  row: Row;
  log: Entry[];
  height: number;
  save?: Save | null;
  /** The result just tapped: it fills, so a quiet tile (Both, Dry, Nothing) shows the tap as plainly as Pee does. */
  picked?: boolean;
}) {
  const c = usePalette();
  const box = { flex: 1, height, borderRadius: TILE, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 4 };
  if (tile.act) {
    const a = tile.act;
    if (a === row.lead) {
      const ink = solid(c, c.ink).ink;
      // On the belt, the save still to come is the last one.
      const last = save?.act === a ? { at: save.at } : lastOf(log, a);
      return (
        <View style={[box, { backgroundColor: solid(c, c.ink).fill, flexDirection: 'row', justifyContent: 'flex-start', gap: 10, paddingHorizontal: 16 }]}>
          <Icon name={ACT_GLYPHS[a]} role="lead" color={ink} />
          <View style={{ flexShrink: 1 }}>
            <Text size={19} weight={600} color={ink} numberOfLines={1}>
              {ACT_TITLES[a]}
            </Text>
            <Text variant="footnote" color={c.night ? c.ink : c.paper} style={{ opacity: c.night ? 1 : 0.8 }} numberOfLines={1}>
              {last ? `Last at ${time(last.at)}` : 'Not yet today'}
            </Text>
          </View>
        </View>
      );
    }
    return (
      <View style={[box, { backgroundColor: c.wash }]}>
        <Icon name={ACT_GLYPHS[a]} role="solo" text="subheadline" color={c.ink} />
        <Text variant="subheadline" numberOfLines={1}>
          {ACT_TITLES[a]}
        </Text>
      </View>
    );
  }
  const r = tile.result!;
  if (r === 'pee' || r === 'poop') {
    const color = r === 'pee' ? c.rain : c.bark;
    const ink = solid(c, color).ink;
    return (
      <View style={[box, { backgroundColor: solid(c, color).fill }]}>
        <Icon name={r} role="solo" text="title3" color={ink} />
        <Text variant="title3" weight={600} color={ink}>
          {r === 'pee' ? 'Pee' : 'Poop'}
        </Text>
      </View>
    );
  }
  if (picked) {
    // Both fills with both its colors, pee then poop; Dry and Nothing are ink.
    const ink = solid(c, r === 'both' ? c.rain : c.ink).ink;
    return (
      <View style={[box, { backgroundColor: solid(c, r === 'both' ? c.bark : c.ink).fill, overflow: 'hidden' }]}>
        {r === 'both' && <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '50%', backgroundColor: solid(c, c.rain).fill }} />}
        <Icon name={r === 'both' ? 'peeAndPoop' : act === 'potty' ? 'potty' : 'diaper'} role="solo" text="subheadline" color={ink} second={ink} />
        <Text variant="subheadline" weight={600} color={ink} numberOfLines={1}>
          {resultTitle(act, r)}
        </Text>
      </View>
    );
  }
  return (
    <View style={[box, { backgroundColor: c.wash }]}>
      {r === 'both' ? (
        <Icon name="peeAndPoop" role="solo" text="subheadline" color={c.rain} second={c.bark} />
      ) : (
        <Icon name={act === 'potty' ? 'potty' : 'diaper'} role="solo" text="subheadline" color={c.ink} />
      )}
      <Text variant="subheadline" numberOfLines={1}>
        {resultTitle(act, r)}
      </Text>
    </View>
  );
}

const resultTitle = (act: ToiletAct | null, r: DiaperKind) => (r === 'pee' ? 'Pee' : r === 'poop' ? 'Poop' : r === 'both' ? 'Both' : act === 'potty' ? 'Nothing' : 'Dry');

/** The last diaper change, or the last sit on the potty (an accident isn't one), for the big tile's line. */
function lastOf(log: Entry[], act: ToiletAct) {
  return log.find((e) => (act === 'diaper' ? e.kind === 'diaper' : e.kind === 'potty' && (e as EventEntry).outcome === (act === 'accident' ? 'accident' : 'potty')));
}

/** The heading's line: the last thing logged here, in words. */
function lastLine(e: DiaperEntry | EventEntry | undefined) {
  if (!e) return 'Not logged yet';
  const what = e.pee && e.poop ? 'Pee and poop' : e.pee ? 'Pee' : e.poop ? 'Poop' : null;
  if (e.kind === 'diaper') return `${what ?? 'Dry diaper'} at ${time(e.at)}`;
  if (e.outcome === 'accident') return `Accident${what ? `, ${what.toLowerCase()}` : ''} at ${time(e.at)}`;
  return what ? `${what} in the potty at ${time(e.at)}` : `Sat on the potty at ${time(e.at)}`;
}

function a11y(t: Tile, act: ToiletAct | null, row: Row, log: Entry[]) {
  if (t.act) {
    const last = lastOf(log, t.act);
    return {
      accessibilityLabel: t.act === 'diaper' ? 'Diaper change' : t.act === 'potty' ? 'Sat on the potty' : 'Accident',
      accessibilityValue: t.act === row.lead && last ? { text: `Last at ${time(last.at)}` } : undefined,
      accessibilityHint: 'Then pick what happened',
    };
  }
  const r = t.result!;
  const what = r === 'both' ? 'pee and poop' : r === 'dry' ? (act === 'potty' ? 'nothing' : 'a dry diaper') : r;
  const where = act === 'potty' ? ' in the potty' : act === 'accident' ? ', an accident' : '';
  return { accessibilityLabel: `Log ${what}${where}` };
}
