// One entry in full: what it was, how it sits among the feeds and diapers around it, and the last
// seven days of the same thing. Opened from Today's log, the Log's timeline and its Health list.
import { MAX_TEXT } from '@sprig/shared';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { Press } from '../ui/press';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { entryTitle } from '../data/describe';
import { time } from '../data/format';
import { entry, useEntries } from '../data/log';
import { instantOf, otherZone, shortZone, useOnClocks } from '../data/zone';
import type { Entry } from '../data/schema';
import * as Tracker from '../data/tracker';
import * as D from '../features/detail/context';
import { DeleteButton } from '../features/editor/Form';
import { ContextRow, FactGrid, WeekBars } from '../features/detail/parts';
import { EntryGlyph, editEntry } from '../features/EntryRow';
import { Hairline } from '../ui/components';
import { CORNER, font, Icon, SIZES, Text, usePalette, type Glyph, SPACE } from '../ui/theme';

export default function EntryDetail() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  // On the clock each was logged on (data/zone.ts): this page only shows; its editor opens the stored entry by id.
  const log = useOnClocks(useEntries());
  const [currentId, setCurrentId] = useState(params.id);
  const [now] = useState(() => Date.now());

  const current = log.find((e) => e.id === currentId) ?? null;
  // The day stays the one the sheet opened on, so previous and next never wander off it.
  const [dayAt] = useState(() => current?.at ?? now);
  const day = useMemo(() => D.openable(log, dayAt), [log, dayAt]);
  const index = day.findIndex((e) => e.id === currentId);
  const previous = index > 0 ? day[index - 1] : null;
  const next = index >= 0 && index + 1 < day.length ? day[index + 1] : null;

  // Back from its editor after Delete there: the entry is gone, so this sheet closes too.
  const left = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (left.current && !entry(currentId)) router.back();
      return () => {
        left.current = true;
      };
    }, [currentId]),
  );

  return (
    // An iOS form sheet with a scroll view holds exactly the header and the scroll view.
    <>
      <View
        collapsable={false}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.near,
          paddingHorizontal: SPACE.inset,
          paddingTop: SPACE.group,
          paddingBottom: SPACE.near,
          backgroundColor: c.paper,
        }}
      >
        <Round glyph="close" label="Close" onPress={() => router.back()} />
        <Step target={previous} glyph="previous" label="Previous entry" onPress={setCurrentId} now={now} leading />
        <View style={{ flex: 1 }} />
        <Step target={next} glyph="chevron" label="Next entry" onPress={setCurrentId} now={now} />
        {current && <Round glyph="edit" label="Edit" onPress={() => editEntry(current)} />}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        style={{ backgroundColor: c.paper }}
        contentContainerStyle={{
          paddingHorizontal: SPACE.screen,
          paddingTop: SPACE.part,
          paddingBottom: insets.bottom + SPACE.end,
        }}
      >
        {current ? <Body key={current.id} e={current} log={log} now={now} /> : null}
      </ScrollView>
    </>
  );
}

function Round({ glyph, label, onPress }: { glyph: Glyph; label: string; onPress: () => void }) {
  const c = usePalette();
  return (
    <Press
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      fill={{ rest: c.wash, pressed: c.hairline }}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={glyph} role="solo" color={c.ink} />
    </Press>
  );
}

/** Previous and next show the time they go to. */
function Step({
  target,
  glyph,
  label,
  onPress,
  now,
  leading,
}: {
  target: Entry | null;
  glyph: Glyph;
  label: string;
  onPress: (id: string) => void;
  now: number;
  leading?: boolean;
}) {
  const c = usePalette();
  if (!target) return null;
  return (
    <Press
      onPress={() => onPress(target.id)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={{ text: `${entryTitle(target, now)}, ${time(target.at)}` }}
      hitSlop={4}
      fill={{ rest: c.wash, pressed: c.hairline }}
      style={{
        height: 44,
        paddingHorizontal: SPACE.inset,
        borderRadius: 22,
        flexDirection: leading ? 'row' : 'row-reverse',
        alignItems: 'center',
        gap: SPACE.part,
      }}
    >
      <Icon name={glyph} text="subheadline" color={c.ink} />
      <Text variant="subheadline" weight={500} color={c.ink} figures>
        {time(target.at)}
        {otherZone(target) ? ` ${shortZone(otherZone(target)!, instantOf(target))}` : ''}
      </Text>
    </Press>
  );
}

function Body({ e, log, now }: { e: Entry; log: Entry[]; now: number }) {
  const facts = D.facts(e, now);
  const rows = D.contextRows(e, log, now);
  const footnote = D.footnote(e);
  const chart = D.weekChart(e, log, now);
  return (
    <View>
      <View accessible style={{ gap: SPACE.part, paddingBottom: SPACE.section }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
          <View style={{ width: 24, alignItems: 'center' }}>
            <EntryGlyph e={e} />
          </View>
          <Text variant="title2" weight={700} figures style={{ flexShrink: 1 }} accessibilityRole="header">
            {entryTitle(e, now)}
          </Text>
        </View>
        <Text variant="subheadline" tone="secondary" figures>
          {D.when(e, now)}
          {otherZone(e) ? ` ${shortZone(otherZone(e)!, instantOf(e))}` : ''}
          {e.loggedByName ? ` · logged by ${e.loggedByName}` : ''}
        </Text>
      </View>
      {facts.length > 0 && (
        <>
          <FactGrid facts={facts} />
          <Hairline />
        </>
      )}
      {rows.map((r) => (
        <View key={r.label}>
          <ContextRow row={r} />
          <Hairline />
        </View>
      ))}
      {footnote && (
        <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.near }}>
          {footnote}
        </Text>
      )}
      {chart && <WeekBars chart={chart} now={now} />}
      <Note e={e} />
      <DeleteButton what={D.noun(e)} onDelete={() => Tracker.remove(e.id)} />
    </View>
  );
}

/** Saved when the field loses focus and when the sheet moves on or closes. */
function Note({ e }: { e: Entry }) {
  const c = usePalette();
  const [note, setNote] = useState(e.note);
  const latest = useRef(note);
  useEffect(() => {
    latest.current = note;
  }, [note]);
  useEffect(() => {
    const save = () => {
      const trimmed = latest.current.trim();
      if (trimmed !== e.note) Tracker.setNote(e.id, trimmed);
    };
    return save;
  }, [e.id, e.note]);
  return (
    <View style={{ paddingTop: SPACE.apart, gap: SPACE.near }}>
      <Text variant="subheadline" weight={600} tone="secondary">
        Note
      </Text>
      <TextInput
        maxFontSizeMultiplier={1.6}
        value={note}
        onChangeText={setNote}
        onBlur={() => {
          const trimmed = note.trim();
          if (trimmed !== e.note) Tracker.setNote(e.id, trimmed);
        }}
        placeholder="Add a note"
        placeholderTextColor={c.tertiary}
        maxLength={MAX_TEXT}
        multiline
        accessibilityLabel="Note"
        style={{
          ...font(SIZES.body),
          color: c.ink,
          backgroundColor: c.wash,
          borderRadius: CORNER,
          padding: SPACE.inset,
          minHeight: 46,
          maxHeight: 120,
        }}
      />
    </View>
  );
}
