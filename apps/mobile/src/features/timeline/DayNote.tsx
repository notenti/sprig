// A note for the whole day ("First laugh"), under the day's totals in History: one quiet line to tap when there's none,
// the note itself when there is. A tap turns the line into a field right where it is; what's typed is kept as it's
// typed (a moment after the last key, and when the field is left), so there's no Save. Shared with the household.
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { dayNoteText, useDayNotes } from '../../data/dayNotes';
import * as Tracker from '../../data/tracker';
import { haptic } from '../../ui/haptics';
import { Press } from '../../ui/press';
import { Icon, Text, usePalette, SPACE } from '../../ui/theme';
import { TextField } from '../editor/Form';

/** How long after the last key the note is written: a pause, not every letter, goes to the other phone. */
const SETTLE_MS = 800;

export function DayNote({ day }: { day: number }) {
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

  if (editing)
    return (
      <View style={{ paddingTop: SPACE.near }}>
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
          placeholder="What made today stand out?"
          autoCapitalize="sentences"
          accessibilityLabel={`Note for ${date}`}
          style={{ marginVertical: 0 }}
        />
        <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.part }}>
          For {date}
        </Text>
      </View>
    );

  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={saved ? `Note for the day: ${saved}` : 'Add a note for the day'}
      accessibilityHint={saved ? 'Change the note' : undefined}
      give="fade"
      onPress={() => {
        haptic.select();
        // Starts from the note as it is now, a partner's change included.
        setDraft(saved);
        setEditing(true);
      }}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.near, minHeight: 44, paddingTop: SPACE.near }}
    >
      <View style={{ paddingTop: SPACE.part }}>
        <Icon name="edit" text="body" color={c.secondary} />
      </View>
      <Text variant="body" tone={saved ? 'ink' : 'secondary'} style={{ flex: 1 }}>
        {saved || 'Add a note for the day'}
      </Text>
    </Press>
  );
}
