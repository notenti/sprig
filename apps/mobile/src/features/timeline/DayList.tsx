// One day as a plain list, grouped by part of the day (night, morning, afternoon, evening): each entry one row with
// its time, its badge, what it was and, where it helps, when a sleep ended or how long after the last feed it came. Not to
// scale and with nothing to measure against: what was logged, in order, readable at a glance. Where nothing was logged
// for half an hour or more, a stretch of rail between the badges says how long (`QuietLine`), and something that
// lasted (a sleep, a feed, tummy time) has its badge drawn long, a pill from its start to its end. Both on one scale
// (`PER_HOUR`), so the day's pace shows without reading the times. Tap a row to open it in place.
// With `adding` (the + at the top, `AddTray.tsx`), the rows part where a carried chip would land, and a sleep being
// added sits at its start as a card unfolded to what it needs (`DraftCard.tsx`). When last night has no sleep and
// the baby has a usual night, a card at the top offers it.
import { memo, useEffect, useMemo } from 'react';
import { View } from 'react-native';
import Reanimated from 'react-native-reanimated';
import { useBabies } from '../../data/babies';
import { useEntries } from '../../data/log';
import { ROW_LAYOUT } from '../../ui/arrive';
import { pressedSolid } from '../../ui/palette';
import { Press } from '../../ui/press';
import { nightMissed, usualNight } from './adding';
import { kindTitle, type Adding, type AddKind } from './AddTray';
import { AddedBadge, Flash, useFresh } from './JustAdded';
import { DraftCard } from './DraftCard';
import { DayNote } from './DayNote';
import { entryDetail, entryTitle } from '../../data/describe';
import { duration, time } from '../../data/format';
import { endOf, isFeed } from '../../data/model';
import { addDays } from '../../data/queries';
import type { Entry } from '../../data/schema';
import { Hairline } from '../../ui/components';
import { CORNER, Icon, solid, Text, usePalette, SPACE } from '../../ui/theme';
import { EntryBadge } from '../EntryRow';
import { OpenRow, useOpenRows } from '../OpenRow';
import { dayModel, type Item } from './model';
import {
  clockChange,
  hoursApart,
  instantOf,
  offsetIn,
  original,
  otherZone,
  shiftOf,
  shortZone,
  zoneOf,
  zonePlace,
} from '../../data/zone';

const HOUR = 3600_000;
/** A longer gap between feeds is more likely a feed not logged than a long stretch: it isn't shown. */
const LONGEST_GAP = 6 * HOUR;
const PARTS = [
  { title: 'Night', from: 0 },
  { title: 'Morning', from: 6 },
  { title: 'Afternoon', from: 12 },
  { title: 'Evening', from: 18 },
] as const;
/** Where a row's words start (its time's column, the badge and their gaps): the open half and the hairlines line up there. */
const INSET = 126;
const isFeeding = (e: Entry) => isFeed(e) || e.kind === 'bottle';
/** The shortest stretch with nothing logged that gets its own line: anything shorter is just the next row. */
const QUIET = 30 * 60_000;
/**
 * The day's one scale, for stretches of rail and long badges alike: an hour is the same length in both, points per hour,
 * up to `LONGEST` hours. Only something shorter than a round badge (45 minutes) is drawn longer than it lasted.
 */
const PER_HOUR = 48;
const LONGEST = 8;
/** A badge long enough to have its end time beside its foot, under the start (and "Yesterday"). */
const TALL = 72;
const BADGE = 36;
/** Half a footnote line: how far a part's heading on the rail or a pill reaches either side of its hour. */
const HALF = 8;

/** How long something's badge is drawn: to scale from its start to its end (now, while it runs), round when short. */
const badgeLength = (item: Item) =>
  Math.max(BADGE, (PER_HOUR * (item.hasDuration ? Math.min(item.end - item.entry.at, LONGEST * HOUR) : 0)) / HOUR);

/** When a part of the day starts, on the day starting at `day`. */
const partStart = (day: number, part: number) => new Date(day).setHours(PARTS[part].from);

/** One line of the list as drawn: an entry's row, or a line the tray adds. */
type Line =
  | { type: 'row'; key: string; item: Item; part: number }
  | { type: 'carry'; key: 'carry'; at: number; kind: AddKind; part: number }
  | { type: 'draft'; key: 'draft'; at: number; part: number };

export function DayList({
  log,
  day,
  now,
  adding,
}: {
  log: readonly Entry[];
  day: number;
  now: number;
  adding?: Adding;
}) {
  // A row opens in place (`OpenRow`); a new day (this list is drawn afresh) starts with them all folded.
  const opens = useOpenRows();
  const stored = useEntries();
  const model = useMemo(() => dayModel(log, day, now), [log, day, now]);
  // Feed starts from the day before too, for the first feed's gap.
  const feedStarts = useMemo(
    () =>
      log
        .filter((e) => isFeeding(e) && e.at >= addDays(day, -1) && e.at < addDays(day, 1))
        // When they happened, not what the clock read: a gap across a flight is still the time that passed.
        .map(instantOf)
        .sort((a, b) => a - b),
    [log, day],
  );
  const asleep = model.items.filter((i) => i.entry.kind === 'sleep').reduce((t, i) => t + (i.end - i.start), 0) / 1000;
  const diapers = model.items.filter((i) => i.entry.kind === 'diaper').length;
  // Sits on the potty and accidents, named only on days that have them.
  const potty = model.items.filter((i) => i.entry.kind === 'potty');
  const accidents = potty.filter((i) => (i.entry as { outcome?: string }).outcome === 'accident').length;
  const sits = potty.length - accidents;

  const counts = [
    dayLength(model.items),
    `${model.feeds} ${model.feeds === 1 ? 'feed' : 'feeds'}`,
    `${diapers} ${diapers === 1 ? 'diaper' : 'diapers'}`,
    sits > 0 ? `${sits} on the potty` : null,
    accidents > 0 ? `${accidents} ${accidents === 1 ? 'accident' : 'accidents'}` : null,
    asleep > 0 ? `${duration(asleep)} asleep` : null,
  ].filter(Boolean);

  const partOfTime = (t: number) => {
    if (t < day) return 0; // From the night before: it opens the night.
    const h = new Date(t).getHours();
    return PARTS.reduce((k, p, n) => (h >= p.from ? n : k), 0);
  };
  const partOf = (i: Item) => (i.entry.at < day ? 0 : partOfTime(i.start));

  // Where the clocks changed between one entry and the next (a flight, or a partner somewhere else): a line says so.
  const changes = useMemo(() => {
    const out = new Map<string, { zone: string; ms: number }>();
    model.items.forEach((item, i) => {
      const change = i > 0 ? clockChange(model.items[i - 1].entry, item.entry) : null;
      if (change) out.set(item.entry.id, change);
    });
    return out;
  }, [model.items]);

  // How long nothing was logged before each row: from the latest end so far (a sleep counts until it ended) to the
  // row's start. Only stretches of `QUIET` or more; overlapping entries have none.
  const quiet = useMemo(() => {
    const out = new Map<string, number>();
    let latest = -Infinity;
    for (const item of model.items) {
      if (item.start - latest >= QUIET) out.set(item.entry.id, item.start - latest);
      latest = Math.max(latest, item.end, item.start);
    }
    return out;
  }, [model.items]);

  // The rows in order, with the tray's lines put in at their slots; a part never goes back to an earlier one.
  const lines = useMemo(() => {
    const out: Line[] = [];
    const add = adding?.lines;
    const extra: Line[] = [];
    const slots: number[] = [];
    const before = (t: number) => model.items.filter((i) => i.start < t).length;
    if (adding?.draft) {
      extra.push({
        type: 'draft',
        key: 'draft',
        at: adding.draft.start,
        part: 0,
      });
      slots.push(before(adding.draft.start));
    }
    if (add?.carry) {
      extra.push({
        type: 'carry',
        key: 'carry',
        at: add.carry.at,
        kind: add.carry.kind,
        part: 0,
      });
      slots.push(add.carry.slot);
    }
    let last = 0;
    const push = (l: Line, part: number) => {
      last = Math.max(last, part);
      out.push({ ...l, part: last });
    };
    model.items.forEach((item, i) => {
      // Where the clocks went back, the parts of the day can start again ("Morning" after "Afternoon").
      if (changes.has(item.entry.id)) last = 0;
      extra.forEach((l, k) => slots[k] === i && push(l, partOfTime(l.type === 'row' ? 0 : l.at)));
      push({ type: 'row', key: item.entry.id, item, part: 0 }, partOf(item));
    });
    extra.forEach((l, k) => slots[k] >= model.items.length && push(l, partOfTime(l.type === 'row' ? 0 : l.at)));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- partOf and partOfTime only read `day`.
  }, [model.items, adding?.lines, adding?.draft, day, changes]);

  // The tray measures the lines when a carry starts: tell it what they are, in order.
  useEffect(() => {
    adding?.setOrder(
      lines.map((l) => ({
        key: l.key,
        at: l.type === 'row' ? l.item.start : l.at,
        row: l.type === 'row',
      })),
    );
  }, [adding, lines]);

  const fresh = useFresh(
    model.items.map((i) => i.entry.id),
    day,
  );

  const missed = adding && !adding.draft && !adding.busy && nightMissed(log, day, now) ? usualNight(log, day) : null;

  if (lines.length === 0) {
    return (
      <View>
        <DayNote day={day} />
        {missed && adding && <NightCard night={missed} onAdd={() => adding.begin({ kind: 'sleep', ...missed })} />}
        <Text variant="subheadline" tone="secondary" style={{ paddingVertical: SPACE.group }}>
          {model.isToday ? 'Nothing logged yet today.' : 'Nothing logged this day.'}
        </Text>
      </View>
    );
  }

  // One flat run of siblings, each part's heading before its first line, every one keyed by what it is (a part, an
  // entry, a line being added). Nothing is wrapped per part: a line carried from Night into Morning only moves among
  // its siblings, so the view under the finger is never torn down mid-drag, and `ROW_LAYOUT` moves the rest.
  const flat: {
    key: string;
    head?: number;
    quiet?: number;
    /** A part that starts inside the stretch (`quiet`): its heading sits on the rail at its hour. */
    within?: { part: number; at: number };
    /** A part that starts while this row's pill is going: its heading on the pill, `y` points down from its top. */
    across?: { part: number; y: number };
    clock?: { zone: string; ms: number };
    line?: Line;
    j: number;
    first: boolean;
  }[] = [];
  // A part can come twice on a day the clocks went back (Morning on each clock): its key counts which time it is.
  const seen = new Map<number, number>();
  lines.forEach((l, j) => {
    const starts = j === 0 || lines[j - 1].part !== l.part;
    const change = l.type === 'row' ? changes.get(l.item.entry.id) : undefined;
    // Only between two entries: a line being added in the gap fills it, so the stretch isn't drawn there.
    const gap = l.type === 'row' && j > 0 && lines[j - 1].type === 'row' ? quiet.get(l.item.entry.id) : undefined;
    // A part that begins during the stretch is marked on the rail, at its hour, rather than breaking the rail (and the
    // scale) with a heading of its own. Not where the clocks changed: that line says more.
    const within = gap !== undefined && starts && !change && l.type === 'row';
    if (gap !== undefined) {
      const at = within ? new Date(day).setHours(PARTS[l.part].from) : 0;
      // Where the heading would sit along the stretch, 0 at the earlier badge's foot and 1 at the next one's top.
      const along = within ? Math.min(1, Math.max(0, (at - (l.item.start - gap)) / gap)) : 0;
      flat.push({
        key: `quiet-${l.key}`,
        quiet: gap,
        within: within ? { part: l.part, at: along } : undefined,
        j,
        first: false,
      });
    }
    // A part that begins while something long was going on (a nap over noon) is marked on that pill, at its hour, if
    // the pill has room between its start and end times.
    let across = false;
    const prev = j > 0 ? lines[j - 1] : null;
    if (starts && !within && !change && prev?.type === 'row' && l.type === 'row') {
      const at = partStart(day, l.part);
      const length = badgeLength(prev.item);
      const y = ((at - prev.item.entry.at) / HOUR) * PER_HOUR;
      if (at > prev.item.start && at < prev.item.end && y >= 40 && y <= length - 28) {
        across = true;
        const row = flat.findLast((f) => f.line === prev);
        if (row) row.across = { part: l.part, y };
      }
    }
    if (within || across) seen.set(l.part, (seen.get(l.part) ?? 0) + 1);
    // Where the clocks changed at the start of a part, the line comes first, then the part's heading.
    if (starts && change) flat.push({ key: `clock-${l.key}`, clock: change, j, first: j === 0 });
    if (starts && !within && !across) {
      const n = seen.get(l.part) ?? 0;
      seen.set(l.part, n + 1);
      flat.push({ key: n === 0 ? `part-${l.part}` : `part-${l.part}-${n}`, head: l.part, j, first: true });
    }
    flat.push({ key: l.key, line: l, j, first: starts && !across });
  });
  /** A row whose clock line is drawn in the row itself: the clocks changed mid-part. */
  const clockInRow = (f: (typeof flat)[number]) =>
    !f.first && f.line?.type === 'row' && changes.has(f.line.item.entry.id);

  return (
    <View>
      <DayNote day={day} summary={model.items.length > 0 ? counts.join(' · ') : undefined} />
      {missed && adding && <NightCard night={missed} onAdd={() => adding.begin({ kind: 'sleep', ...missed })} />}
      {flat.map((f, n) =>
        f.quiet !== undefined ? (
          <Reanimated.View key={f.key} layout={ROW_LAYOUT}>
            <QuietLine ms={f.quiet} within={f.within} />
          </Reanimated.View>
        ) : f.clock !== undefined ? (
          <Reanimated.View key={f.key} layout={ROW_LAYOUT}>
            <ClockLine change={f.clock} top={!f.first} bottom={false} />
          </Reanimated.View>
        ) : f.head !== undefined ? (
          <Reanimated.View key={f.key} layout={ROW_LAYOUT}>
            <Text
              variant="footnote"
              weight={600}
              tone="secondary"
              accessibilityRole="header"
              style={{ paddingTop: SPACE.section, paddingBottom: SPACE.part }}
            >
              {PARTS[f.head].title}
            </Text>
          </Reanimated.View>
        ) : (
          <Reanimated.View key={f.key} layout={ROW_LAYOUT}>
            <View ref={adding?.refFor(f.key)} collapsable={false}>
              {clockInRow(f) && f.line?.type === 'row' && <ClockLine change={changes.get(f.line.item.entry.id)!} top />}
              {/* Inset to the text, so the times and badges read as one column. */}
              {!f.first && !clockInRow(f) && flat[n - 1]?.quiet === undefined && (
                <View style={{ marginLeft: INSET }}>
                  <Hairline />
                </View>
              )}
              {f.line?.type === 'row' && fresh.includes(f.line.item.entry.id) && <Flash />}
              {f.line?.type === 'row' ? (
                <DayRow
                  fresh={fresh.includes(f.line.item.entry.id)}
                  item={f.line.item}
                  stored={stored}
                  day={day}
                  now={now}
                  feedStarts={feedStarts}
                  across={f.across}
                  open={opens.openId === f.line.item.entry.id}
                  onToggle={opens.toggle}
                />
              ) : f.line?.type === 'carry' ? (
                <CarrySlot kind={f.line.kind} at={f.line.at} day={day} />
              ) : f.line?.type === 'draft' && adding?.draft ? (
                <DraftCard
                  draft={adding.draft}
                  day={day}
                  now={now}
                  onChange={adding.setDraft}
                  onSave={adding.save}
                  onDiscard={adding.discard}
                  onHold={adding.hold}
                />
              ) : null}
            </View>
          </Reanimated.View>
        ),
      )}
    </View>
  );
}

/**
 * A stretch with nothing logged, between two rows: the rail runs down from one badge to the next with how long it was
 * beside it. On the day's scale (up to `LONGEST` hours), so a busy morning and a long night read differently at a glance.
 */
function QuietLine({ ms, within }: { ms: number; within?: { part: number; at: number } }) {
  const c = usePalette();
  const hours = Math.min(ms / HOUR, LONGEST);
  /* drawn: badge foot to badge top is the stretch on the day's scale; the rows' padding (an inset each) is part of it */
  const height = Math.max(0, PER_HOUR * hours - 2 * SPACE.inset);
  const words = duration(ms / 1000);
  // The rail's whole length, badge to badge (the rows' padding included), and where a part's heading crosses it: kept
  // clear of the badges' own times, a heading's half height from either end.
  const span = height + 2 * SPACE.inset;
  const mark = within ? Math.min(span - HALF, Math.max(HALF, within.at * span)) - SPACE.inset : 0;
  return (
    <View style={{ justifyContent: 'center', height }}>
      {within && (
        // On the rail at its hour, in the times' column: the part starts here, and the rail runs on through it.
        <View style={{ position: 'absolute', left: 0, top: mark - HALF, height: 2 * HALF, justifyContent: 'center' }}>
          <Text variant="footnote" weight={600} tone="secondary" accessibilityRole="header" numberOfLines={1}>
            {PARTS[within.part].title}
          </Text>
        </View>
      )}
      {within && (
        /* drawn: a 6 pt dot on the rail at the part's hour */
        <View
          style={{
            position: 'absolute',
            top: mark - 3,
            left: INSET - SPACE.inset - BADGE / 2 - 3,
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: c.secondary,
          }}
        />
      )}
      {/* drawn: a 2 pt rail down the middle of the 36 pt badges' column, through the rows' padding to the badges */}
      <View
        style={{
          position: 'absolute',
          top: -SPACE.inset,
          bottom: -SPACE.inset,
          left: INSET - SPACE.inset - BADGE / 2 - 1,
          width: 2,
          borderRadius: 1,
          backgroundColor: c.secondary,
          opacity: 0.35,
        }}
      />
      {/* Over the whole rail, padding included, so a short stretch still has room for its words. */}
      <View
        accessible
        accessibilityLabel={`Nothing logged for ${words}`}
        style={{ position: 'absolute', top: -SPACE.inset, bottom: -SPACE.inset, justifyContent: 'center' }}
      >
        <Text variant="footnote" tone="secondary" figures style={{ marginLeft: INSET }}>
          {words} later
        </Text>
      </View>
    </View>
  );
}

/** Where a carried chip would land: a wash slot saying what and when. */
function CarrySlot({ kind, at, day }: { kind: AddKind; at: number; day: number }) {
  const c = usePalette();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.inset,
        minHeight: 56,
        marginVertical: SPACE.part,
        paddingHorizontal: 0,
        borderRadius: CORNER,
        backgroundColor: c.wash,
      }}
    >
      <View style={{ width: 66, paddingLeft: SPACE.near }}>
        <Text variant="subheadline" weight={700} figures numberOfLines={1} adjustsFontSizeToFit>
          {time(at)}
        </Text>
      </View>
      <Text variant="subheadline" weight={600} tone="secondary" style={{ flex: 1 }}>
        {kindTitle(kind)} {at < day ? 'yesterday ' : ''}at {time(at)}
      </Text>
    </View>
  );
}

/** Last night has no sleep: what this baby's nights usually are, one tap to put it in and then adjust. */
function NightCard({ night, onAdd }: { night: { start: number; end: number }; onAdd: () => void }) {
  const c = usePalette();
  const { current: baby } = useBabies();
  const on = solid(c, c.ink);
  const who = baby?.name ? `${baby.name} is` : 'Most nights the baby is';
  return (
    <View
      style={{
        marginTop: SPACE.group,
        padding: SPACE.group,
        borderRadius: 16,
        backgroundColor: c.wash,
        flexDirection: 'row',
        gap: SPACE.inset,
      }}
    >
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
        <Icon name="sleep" role="solo" text="subheadline" color={c.ink} filled />
      </View>
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="subheadline" weight={600}>
          No sleep logged last night
        </Text>
        <Text variant="footnote" tone="secondary" figures>
          {who} usually asleep by {time(night.start)} and up around {time(night.end)}.
        </Text>
        <Press
          give="scale"
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel={`Add a sleep from ${time(night.start)} to ${time(night.end)}, to adjust before saving`}
          fill={{ rest: on.fill, pressed: pressedSolid(c, c.ink) }}
          style={{
            alignSelf: 'flex-start',
            marginTop: SPACE.inset,
            minHeight: 44,
            paddingHorizontal: SPACE.group,
            borderRadius: CORNER,
            justifyContent: 'center',
            backgroundColor: on.fill,
          }}
        >
          <Text variant="body" weight={600} color={on.ink} figures>
            Add {time(night.start)} – {time(night.end)}
          </Text>
        </Press>
      </View>
    </View>
  );
}

// Memoized: a day can hold a hundred rows, and opening one should redraw only the rows that change.
const DayRow = memo(function DayRow({
  item,
  stored,
  day,
  now,
  feedStarts,
  open,
  onToggle,
  fresh,
  across,
}: {
  fresh: boolean;
  across?: { part: number; y: number };
  item: Item;
  stored: readonly Entry[];
  day: number;
  now: number;
  feedStarts: number[];
  open: boolean;
  onToggle: (id: string) => void;
}) {
  const c = usePalette();
  const e = item.entry;
  const title = entryTitle(e, now);
  const notes: string[] = [];
  let gap: string | null = null;
  const detail = entryDetail(e, now);
  if (detail) notes.push(detail);
  // Something that lasted is drawn to scale: a pill from its start to its end (now, while it runs).
  const length = badgeLength(item);
  const tall = length >= TALL;
  const until = endOf(e);
  if (e.kind === 'sleep' || e.kind === 'tummyTime') {
    if (item.running) notes.push(`Since ${time(e.at)}`);
    // A long one has its end time at its foot, by the pill, instead.
    else if (until !== null && !tall) notes.push(`Until ${time(until)}`);
  }
  if (isFeeding(e)) {
    const at = instantOf(e);
    const before = feedStarts.filter((t) => t < at).pop();
    if (before !== undefined && at - before <= LONGEST_GAP) gap = duration((at - before) / 1000); // Since the last feed started.
  }
  const yesterday = e.at < day;
  // Logged on another clock: its short name under the time, so 2:24 AM reads as 2:24 AM there.
  const zone = otherZone(e);
  const zoneName = zone ? shortZone(zone, instantOf(e)) : null;
  // A timer still going isn't moved onto its clock (it runs against now): its start is, for showing.
  const clockAt = zone && e === original(e) ? e.at + shiftOf(zone, e.at) : e.at;
  // Each on a line of its own: the time's column is narrow.
  const under = [yesterday ? 'Yesterday' : null, zoneName].filter(Boolean).join('\n');
  // No-break spaces: "after 2h 25m" moves to the next line whole rather than splitting.
  const shown = gap ? [...notes, `after ${gap}`.replace(/ /g, '\u00a0')] : notes;
  return (
    <OpenRow
      // What opens is the stored entry among the stored log: its gaps and figures are measured in real time.
      e={original(e)}
      log={stored}
      now={now}
      open={open}
      // Under the badge: the words' column (INSET) is too narrow for the fields.
      inset={78}
      onToggle={() => onToggle(e.id)}
      label={[
        yesterday ? `${time(clockAt)} yesterday` : time(clockAt),
        zone ? `${zonePlace(zone)} time` : null,
        title,
        ...notes,
        tall && !item.running && until !== null ? `until ${time(until)}` : null,
        gap && `${gap} after the last feed`,
      ]
        .filter(Boolean)
        .join(', ')}
      style={{
        flexDirection: 'row',
        // Everything from the top: the badge's top and foot are where its time starts and ends, so the rail between two
        // badges is exactly the stretch on the day's scale. A long badge sets the row's height, the words by its glyph.
        alignItems: 'flex-start',
        paddingVertical: SPACE.inset,
        gap: SPACE.inset,
      }}
      face={
        <>
          <View style={{ width: 66, minHeight: tall ? length : undefined, justifyContent: 'space-between' }}>
            <View>
              <Text variant="subheadline" weight={600} figures numberOfLines={1} adjustsFontSizeToFit>
                {time(clockAt)}
              </Text>
              {under !== '' && (
                <Text variant="caption" tone="secondary" numberOfLines={2}>
                  {under}
                </Text>
              )}
            </View>
            {tall && (
              <Text variant="footnote" tone="secondary" figures numberOfLines={1} adjustsFontSizeToFit>
                {item.running ? 'Now' : until !== null ? time(until) : ''}
              </Text>
            )}
            {across && (
              // The part that started partway through, at its hour beside the pill.
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  top: across.y - HALF,
                  height: 2 * HALF,
                  justifyContent: 'center',
                }}
              >
                <Text variant="footnote" weight={600} tone="secondary" accessibilityRole="header" numberOfLines={1}>
                  {PARTS[across.part].title}
                </Text>
              </View>
            )}
          </View>
          <View style={{ borderRadius: BADGE / 2, backgroundColor: c.paper }}>
            <AddedBadge fresh={fresh} size={BADGE}>
              <EntryBadge e={e} size={BADGE} length={length} />
            </AddedBadge>
            {across && (
              /* drawn: a 2 pt notch of the page's color across the pill at the part's hour */
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: across.y - 1,
                  height: 2,
                  backgroundColor: c.paper,
                }}
              />
            )}
          </View>
          <View style={{ flex: 1, gap: SPACE.part }}>
            <Text variant="subheadline" weight={600} figures numberOfLines={2}>
              {title}
            </Text>
            {shown.length > 0 && (
              <Text variant="footnote" tone="secondary" figures numberOfLines={3}>
                {shown.join(' · ')}
              </Text>
            )}
          </View>
        </>
      }
    />
  );
});

/**
 * "27-hour day" on a day the clocks went back 3 hours on the way (and "21-hour day" going the other way), so its
 * totals aren't compared with an ordinary day's as if they were. Null on an ordinary day, and on a day only daylight
 * saving moved.
 */
function dayLength(items: Item[]): string | null {
  if (items.length < 2) return null;
  const first = items[0].entry;
  const last = items[items.length - 1].entry;
  const za = zoneOf(first);
  const zb = zoneOf(last);
  if (!za || !zb || za === zb) return null;
  const at = instantOf(last);
  const a = offsetIn(za, at);
  const b = offsetIn(zb, at);
  if (a === null || b === null || a === b) return null;
  const hours = Math.round((24 * 60 + a - b) / 6) / 10;
  return `${hours}-hour day`;
}

/** Where the clocks changed: "Now on Los Angeles time. Clocks went back 3 hours." A line, not a row: nothing to open. */
function ClockLine({
  change,
  top,
  bottom = true,
}: {
  change: { zone: string; ms: number };
  top: boolean;
  bottom?: boolean;
}) {
  const c = usePalette();
  const words = `Now on ${zonePlace(change.zone)} time. Clocks went ${change.ms > 0 ? 'forward' : 'back'} ${hoursApart(change.ms)}.`;
  return (
    <View accessible accessibilityLabel={words}>
      {top && (
        <View style={{ marginLeft: INSET }}>
          <Hairline />
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near, paddingVertical: SPACE.inset }}>
        <Icon name="globe" role="inline" text="footnote" color={c.secondary} />
        <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
          {words}
        </Text>
      </View>
      {bottom && (
        <View style={{ marginLeft: INSET }}>
          <Hairline />
        </View>
      )}
    </View>
  );
}
