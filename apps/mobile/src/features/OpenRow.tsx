// An entry row that opens in place (ui skill §8), tried in the motion lab before it replaces Today's and History's
// rows. A tap grows the row's own lower half on the paper, under its words: how it sits among the others, the ruler to
// nudge when it happened (saved as it's let go; the row's time rolls along), and the way to the editor. Tap it again,
// or another row, and it folds back up.
import { useState } from 'react';
import { View } from 'react-native';
import { entryDetail, entryTitle } from '../data/describe';
import * as D from './detail/context';
import { time } from '../data/format';
import { eventIsRunning } from '../data/model';
import type { Entry } from '../data/schema';
import * as Tracker from '../data/tracker';
import { LineButton, ButtonLabel, TimeRuler } from '../ui/components';
import { haptic } from '../ui/haptics';
import { Press } from '../ui/press';
import { Rolling } from '../ui/rolling';
import { Text } from '../ui/theme';
import { Unfold } from '../ui/unfold';
import { EntryBadge, editEntry, showEntry } from './EntryRow';
import { Line } from './today/Unfolds';

const MINUTE = 60_000;
/** How far either way the ruler reaches from when it was logged. */
const REACH = 30;
/** Where the words start: past the 44 pt badge and its gap, so the half lines up under them. */
const INSET = 58;

/** Whether its time can move here: a diaper or a finished event. A feed's sides keep their own times (its editor). */
const movable = (e: Entry) => e.kind !== 'feed' && (e.kind === 'diaper' || !eventIsRunning(e));

export function OpenRow({
  e,
  log,
  now,
  open,
  onToggle,
  onMove,
}: {
  e: Entry;
  log: Entry[];
  now: number;
  open: boolean;
  onToggle: () => void;
  /** Its time is being moved: the list lets rows glide to their new order (and only then, or they'd trail an unfold). */
  onMove?: () => void;
}) {
  const title = entryTitle(e, now);
  const detail = entryDetail(e, now);
  // The ruler's offset while it's dragged, so the row's time follows the finger before it's saved.
  const [dragAt, setDragAt] = useState<number | null>(null);
  const shown = dragAt ?? e.at;
  return (
    <View>
      <Press
        give="fade"
        onPress={() => {
          haptic.select();
          onToggle();
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={[time(e.at), title, detail].filter(Boolean).join(', ')}
        accessibilityHint={open ? 'Folds it back up' : 'Opens it here'}
        style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, gap: 14 }}
      >
        <EntryBadge e={e} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="subheadline" weight={600} figures numberOfLines={1}>
            {title}
          </Text>
          {detail && (
            <Text variant="footnote" tone="secondary" figures numberOfLines={2}>
              {detail}
            </Text>
          )}
        </View>
        <Rolling value={time(shown)} n={shown} variant="body" weight={600} figures />
      </Press>
      <Unfold open={open}>
        <Half e={e} log={log} now={now} onDrag={(at) => (setDragAt(at), onMove?.())} />
      </Unfold>
    </View>
  );
}

function Half({ e, log, now, onDrag }: { e: Entry; log: Entry[]; now: number; onDrag: (at: number | null) => void }) {
  const rows = D.contextRows(e, log, now).slice(0, 2);
  return (
    <View style={{ paddingLeft: INSET, paddingBottom: 14, gap: 12 }}>
      {rows.map((r) => (
        <Line key={r.label} left={r.label} right={r.value} />
      ))}
      {movable(e) && <When e={e} now={now} onDrag={onDrag} />}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <LineButton compact onPress={() => editEntry(e)} accessibilityHint="Opens the editor">
          <ButtonLabel title="Edit" glyph="edit" />
        </LineButton>
        <LineButton compact onPress={() => showEntry(e)} accessibilityHint="Opens it in full, with its week">
          <ButtonLabel title="In full" />
        </LineButton>
      </View>
    </View>
  );
}

/**
 * When it happened, on the ruler. The ruler only reaches back from its right end, so the right end is a little after
 * the logged time (never past now): dragging right makes it later, left earlier. Saved as it's let go.
 */
function When({ e, now, onDrag }: { e: Entry; now: number; onDrag: (at: number | null) => void }) {
  const [origin] = useState(e.at);
  const [end] = useState(() => Math.min(now, origin + REACH * MINUTE));
  const [back, setBack] = useState(() => Math.round((end - origin) / MINUTE));
  const at = end - back * MINUTE;
  const moved = Math.round((at - origin) / MINUTE);
  const right = moved === 0 ? 'As logged' : `${Math.abs(moved)} min ${moved < 0 ? 'earlier' : 'later'}`;
  return (
    <View>
      <Line left="When" right={right} />
      <TimeRuler
        end={end}
        back={back}
        max={Math.round((end - origin) / MINUTE) + REACH}
        onChange={(m) => {
          setBack(m);
          onDrag(end - m * MINUTE);
        }}
        onRelease={(m) => {
          Tracker.moveAt(e.id, end - m * MINUTE);
          onDrag(null);
        }}
        label={`When it happened, ${time(at)}`}
      />
    </View>
  );
}
