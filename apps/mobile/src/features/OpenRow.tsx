// Entry rows that open in place (ui skill §8), in Today so far and History: the one way to change an entry. A tap grows
// the row's own lower half on the paper, under its words, with what can be done to it: edit it, delete it, or see it in
// full. Tap it again, or another row, and it folds back up. Each list keeps its own row (`face`); this adds the half.
import { useCallback, useState, type ReactNode } from 'react';
import { Alert, View, type ViewStyle } from 'react-native';
import type { Entry } from '../data/schema';
import { ButtonLabel, LineButton } from '../ui/components';
import { haptic } from '../ui/haptics';
import * as Tracker from '../data/tracker';
import { Press } from '../ui/press';
import { Unfold } from '../ui/unfold';
import * as D from './detail/context';
import { editEntry, showEntry } from './EntryRow';

/** A running feed is changed with its tiles on Today: its row goes there rather than opening. */
const live = (e: Entry) => e.kind === 'feed' && e.endAt === null;

/** One list's open row: one at a time, and tapping it again folds it. */
export function useOpenRows() {
  const [openId, setOpenId] = useState<string | null>(null);
  // Stable, so a long list's memoized rows don't all redraw when one opens.
  const toggle = useCallback((id: string) => setOpenId((x) => (x === id ? null : id)), []);
  return { openId, toggle };
}

export function OpenRow({
  e,
  open,
  onToggle,
  inset,
  label,
  style,
  face,
}: {
  e: Entry;
  open: boolean;
  onToggle: () => void;
  /** Where the row's words start, so the options line up under them. */
  inset: number;
  label: string;
  style: ViewStyle;
  /** The row as its list draws it. */
  face: ReactNode;
}) {
  if (live(e)) {
    return (
      <Press give="fade" onPress={() => showEntry(e)} accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Goes to its timer on Today" style={style}>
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
        accessibilityHint={open ? 'Folds it back up' : 'Shows what you can do with it'}
        style={style}
      >
        {face}
      </Press>
      <Unfold open={open}>
        <Options e={e} inset={inset} />
      </Unfold>
    </View>
  );
}

function Options({ e, inset }: { e: Entry; inset: number }) {
  const what = D.noun(e);
  // Three equal buttons on one line, however narrow the row's words are (History's, beside the times, are narrower).
  const fill = { flex: 1, paddingHorizontal: 8 };
  return (
    <View style={{ paddingLeft: inset, paddingBottom: 14, flexDirection: 'row', gap: 8 }}>
      <LineButton compact style={fill} onPress={() => editEntry(e)} accessibilityHint="Opens the editor">
        <ButtonLabel title="Edit" glyph="edit" center />
      </LineButton>
      <LineButton
        compact
        style={fill}
        onPress={() =>
          Alert.alert(`Delete this ${what}?`, undefined, [
            { text: `Delete ${what}`, style: 'destructive', onPress: () => Tracker.remove(e.id) },
            { text: 'Cancel', style: 'cancel' },
          ])
        }
        accessibilityHint="Asks first"
      >
        <ButtonLabel title="Delete" glyph="trash" center />
      </LineButton>
      <LineButton compact style={fill} onPress={() => showEntry(e)} accessibilityHint="Opens it in full, with how it compares to its week">
        <ButtonLabel title="Details" center />
      </LineButton>
    </View>
  );
}
