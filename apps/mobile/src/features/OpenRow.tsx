// Entry rows that open in place (ui skill §9), in Today so far and History: the one way into an entry. A tap grows the
// row's own lower half on the paper, under its words, holding the whole entry: how it sits among the others and its
// week, then its fields, kept as they change (the editor, inline), so the week moves as the entry does. Tap the row
// again, or another, and it folds back up. Each list keeps its own row (`face`); this adds the rest.
import { useCallback, useState, type ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { eventIsRunning } from '../data/model';
import { isEventKind, type Entry } from '../data/schema';
import type { Glyph } from '../ui/glyphs';
import { haptic } from '../ui/haptics';
import { Press } from '../ui/press';
import { ButtonLabel, LineButton } from '../ui/components';
import { Text, SPACE } from '../ui/theme';
import { Unfold, useHold } from '../ui/unfold';
import * as D from './detail/context';
import { WeekBars } from './detail/parts';
import { DiaperForm } from './editor/DiaperForm';
import { EventForm } from './editor/EventForm';
import { FeedForm } from './editor/FeedForm';
import { InlineEdit } from './editor/Form';
import { onClocks, original } from '../data/zone';
import { showEntry } from './EntryRow';
import { Line } from './today/Unfolds';

/** A timer still running is changed on Today, and a question in its own list: their rows open the sheet. */
const inPlace = (e: Entry) =>
  e.kind === 'feed' ? e.endAt !== null : e.kind === 'diaper' || (e.kind !== 'question' && !eventIsRunning(e));

/** One list's open row: one at a time, and tapping it again folds it. */
export function useOpenRows() {
  const [openId, setOpenId] = useState<string | null>(null);
  // Stable, so a long list's memoized rows don't all redraw when one opens.
  const toggle = useCallback((id: string) => setOpenId((x) => (x === id ? null : id)), []);
  return { openId, toggle };
}

export function OpenRow({
  e,
  log,
  now,
  open,
  onToggle,
  inset,
  label,
  style,
  face,
  hold,
}: {
  e: Entry;
  log: readonly Entry[];
  now: number;
  open: boolean;
  onToggle: () => void;
  /** Where the row's words start: what opens lines up under them. */
  inset: number;
  label: string;
  style: ViewStyle;
  /** The row as its list draws it. */
  face: ReactNode;
  /** What touching and holding the row does, if anything (Today so far: a sleep stopped by mistake goes on), and its
   *  name for VoiceOver. */
  hold?: { onHold: () => void; label: string; glyph: Glyph };
}) {
  const held = useHold(() => hold?.onHold());
  if (!inPlace(e)) {
    return (
      <Press
        give="fade"
        onPress={() => showEntry(e)}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={e.kind === 'feed' ? 'Goes to its timer on Today' : 'Opens it in full'}
        style={style}
      >
        {face}
      </Press>
    );
  }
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
        accessibilityLabel={label}
        accessibilityHint={
          (open ? 'Folds it back up' : 'Opens it here, to see and change') +
          (hold ? `. Touch and hold: ${hold.label.toLowerCase()}` : '')
        }
        {...(hold && held)}
        accessibilityActions={hold ? [{ name: 'longpress', label: hold.label }] : undefined}
        onAccessibilityAction={hold ? () => hold.onHold() : undefined}
        style={style}
      >
        {face}
      </Press>
      <Unfold open={open}>
        <Whole e={e} log={log} now={now} inset={inset} hold={hold} />
      </Unfold>
    </View>
  );
}

/**
 * The entry in full, then its editor inline, under the row's words (`inset`) and a size below them, as Today's sleep
 * card shows how a sleep is going under its clock: the row stays the heading.
 */
function Whole({
  e,
  log,
  now,
  inset,
  hold,
}: {
  e: Entry;
  log: readonly Entry[];
  now: number;
  inset: number;
  hold?: { onHold: () => void; label: string; glyph: Glyph };
}) {
  // Shown on the clock it was logged on, among the log on theirs (data/zone.ts); the editor gets the stored entry.
  const clockLog = onClocks(log);
  const shown = clockLog.find((x) => x.id === e.id) ?? e;
  const rows = D.contextRows(shown, clockLog, now);
  const footnote = D.footnote(e);
  const chart = D.weekChart(shown, clockLog, now);
  return (
    <View style={{ paddingLeft: inset, paddingBottom: SPACE.section, gap: SPACE.near }}>
      {/* What holding the row does, in reach once it's open, so it needs no knowing. */}
      {hold && (
        <LineButton
          compact
          style={{ alignSelf: 'flex-start', marginBottom: SPACE.part }}
          onPress={() => {
            haptic.act();
            hold.onHold();
          }}
          accessibilityHint="Goes on from when it started, as if it was never stopped"
        >
          <ButtonLabel title={hold.label} glyph={hold.glyph} />
        </LineButton>
      )}
      {rows.map((r) => (
        <Line key={r.label} left={r.label} right={r.value} />
      ))}
      {footnote && (
        <Text variant="footnote" tone="secondary">
          {footnote}
        </Text>
      )}
      {chart && <WeekBars chart={chart} now={now} compact />}
      <InlineEdit.Provider value>
        <Editor e={original(e)} />
      </InlineEdit.Provider>
    </View>
  );
}

/** The entry's own editor, as it was when the row opened: it keeps each change as it's made. */
function Editor({ e }: { e: Entry }) {
  const [opened] = useState(e);
  if (opened.kind === 'feed') return <FeedForm existing={opened} />;
  if (opened.kind === 'diaper') return <DiaperForm params={{}} existing={opened} />;
  if (isEventKind(opened.kind)) return <EventForm params={{}} existing={opened} kind={opened.kind} />;
  return null;
}
