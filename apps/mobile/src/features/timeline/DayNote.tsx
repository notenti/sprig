// A note for the whole day ("First laugh"), under the day's totals in History: a wash block that reads like an empty
// field ("Add a note for the day") until there is one, then holds the note. A tap turns it into a field of the same
// shape, right where it is; what's typed is kept as it's typed (a moment after the last key, and when the field
// is left), so there's no Save. Shared with the household.
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { dayNoteText, useDayNotes } from '../../data/dayNotes';
import * as Tracker from '../../data/tracker';
import { haptic } from '../../ui/haptics';
import { Press } from '../../ui/press';
import { CORNER, Text, usePalette, SPACE } from '../../ui/theme';
import { TextField } from '../editor/Form';

/** How long after the last key the note is written: a pause, not every letter, goes to the other phone. */
const SETTLE_MS = 800;

/** `summary` is the day's totals ("4 feeds · 3 diapers"), the line above the note. */
export function DayNote({ day, summary }: { day: number; summary?: string }) {
  const c = usePalette();
  const saved = dayNoteText(useDayNotes(), day);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(saved);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current !== null) Tracker.setDayNote(day, pending.current);
    pending.current = null;
  };
  // A note being typed is written before the day changes or the screen goes.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- flush reads refs and `day` at the time.
  useEffect(() => flush, [day]);

  const date = new Date(day).toLocaleDateString([], { month: 'short', day: 'numeric' });
  const begin = () => {
    haptic.select();
    // Starts from the note as it is now, a partner's change included.
    setDraft(saved);
    setEditing(true);
  };
  /** The note and the field it turns into are one shape, so typing happens right where the note is read. */
  const block = {
    borderRadius: CORNER,
    paddingVertical: SPACE.inset,
    paddingHorizontal: SPACE.inset,
    marginTop: SPACE.near,
  };

  return (
    <View>
      {summary ? (
        <Text variant="subheadline" tone="secondary" figures style={{ paddingTop: SPACE.inset }}>
          {summary}
        </Text>
      ) : null}
      {editing ? (
        <TextField
          value={draft}
          onChangeText={(text) => {
            setDraft(text);
            pending.current = text;
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(flush, SETTLE_MS);
          }}
          onBlur={() => {
            flush();
            setEditing(false);
          }}
          autoFocus
          multiline
          placeholder="Add a note for the day"
          autoCapitalize="sentences"
          accessibilityLabel={`Note for ${date}`}
          style={{ ...block, marginBottom: 0 }}
        />
      ) : (
        <Press
          accessibilityRole="button"
          accessibilityLabel={saved ? `Note for the day: ${saved}` : 'Add a note for the day'}
          accessibilityHint={saved ? 'Change the note' : undefined}
          give="fade"
          onPress={begin}
          style={{ ...block, backgroundColor: c.wash }}
        >
          <Text variant="body" tone={saved ? 'ink' : 'tertiary'}>
            {saved || 'Add a note for the day'}
          </Text>
        </Press>
      )}
    </View>
  );
}
