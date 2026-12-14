// Ask the doctor. Opened from the + sheet: a field for something new to ask, then what's still to ask, each with
// Asked, and the last few asked. Opened for one question (from History or the list): change its wording, mark it
// asked or not, or delete it. Questions are entries of the shown baby (`src/data/questions.ts`), on the doctor report.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { Press } from '../ui/press';
import { askedOn } from '../data/describe';
import { entry, useEntries } from '../data/log';
import { asked, toAsk } from '../data/questions';
import type { EventEntry } from '../data/schema';
import * as Tracker from '../data/tracker';
import { DeleteButton, MissingEntry, Row, Section, Sheet, TextField } from '../features/editor/Form';
import { Hairline, LineButton } from '../ui/components';
import { haptic } from '../ui/haptics';
import { Icon, solid, Text, usePalette } from '../ui/theme';

/** How many asked questions the list keeps showing; the rest are in History. */
const ASKED_SHOWN = 5;

export default function QuestionSheet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [existing] = useState(() => (id ? entry(id) : null));
  if (id) return existing?.kind === 'question' ? <EditQuestion q={existing} /> : <MissingEntry />;
  return <Questions />;
}

function Questions() {
  const log = useEntries();
  const [text, setText] = useState('');
  const open = toAsk(log);
  const done = asked(log).slice(0, ASKED_SHOWN);

  function save() {
    if (!Tracker.addQuestion(text)) return;
    haptic.logged();
    router.back();
  }

  return (
    <Sheet title="Ask the doctor" onSave={save} canSave={text.trim().length > 0} saveTitle="Add">
      <Section footer={open.length ? undefined : 'Note it now and it’s listed here, and on the doctor report, for the next visit.'}>
        <TextField
          value={text}
          onChangeText={setText}
          placeholder="Something to ask"
          multiline
          autoFocus
          accessibilityLabel="Something to ask the doctor"
          style={{ minHeight: 48 }}
        />
      </Section>
      {open.length > 0 && (
        <Section header={`To ask · ${open.length}`}>
          {open.map((q, i) => (
            <QuestionRow key={q.id} q={q} first={i === 0} />
          ))}
        </Section>
      )}
      {done.length > 0 && (
        <Section header="Asked">
          {done.map((q, i) => (
            <QuestionRow key={q.id} q={q} first={i === 0} />
          ))}
        </Section>
      )}
    </Sheet>
  );
}

/** One question: its text and when it was noted, with Asked; once asked, struck through with the day. Tap to edit. */
function QuestionRow({ q, first }: { q: EventEntry; first: boolean }) {
  const c = usePalette();
  const isAsked = q.askedAt !== null;
  const caption = isAsked ? `Asked ${askedOn(q.askedAt!)}` : `Noted ${askedOn(q.at)}`;
  return (
    <View>
      {!first && <Hairline />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
        <Press
          give="fade"
          onPress={() => router.push({ pathname: '/question', params: { id: q.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${q.text}, ${caption}`}
          accessibilityHint="Opens it to change or delete"
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
        >
          <Icon name={isAsked ? 'check' : 'question'} role="lead" text="body" color={isAsked ? c.tertiary : c.ink} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="body" weight={500} tone={isAsked ? 'tertiary' : 'ink'} numberOfLines={3} style={isAsked && { textDecorationLine: 'line-through' }}>
              {q.text}
            </Text>
            <Text variant="footnote" tone="secondary">
              {caption}
            </Text>
          </View>
        </Press>
        {!isAsked && (
          <LineButton
            style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22 }}
            onPress={() => {
              Tracker.markAsked(q.id, true);
              haptic.logged();
            }}
            accessibilityLabel={`Asked: ${q.text}`}
            accessibilityHint="Marks it asked"
          >
            <Text variant="subheadline" weight={600} color={c.ink}>
              Asked
            </Text>
          </LineButton>
        )}
      </View>
    </View>
  );
}

function EditQuestion({ q }: { q: EventEntry }) {
  const c = usePalette();
  const [text, setText] = useState(q.text);
  const [isAsked, setAsked] = useState(q.askedAt !== null);

  function save() {
    Tracker.setQuestionText(q.id, text);
    // Keep the day it was asked unless it's being marked or unmarked now.
    if (isAsked !== (q.askedAt !== null)) Tracker.markAsked(q.id, isAsked);
    haptic.logged();
    router.back();
  }

  return (
    <Sheet title="Ask the doctor" onSave={save} canSave={text.trim().length > 0}>
      <Section>
        <TextField value={text} onChangeText={setText} placeholder="Something to ask" multiline accessibilityLabel="Question" style={{ minHeight: 48 }} />
      </Section>
      <Section footer={`Noted ${askedOn(q.at)}.`}>
        <Row label="Asked" sub={isAsked && q.askedAt !== null ? askedOn(q.askedAt) : undefined} last>
          <Switch
            value={isAsked}
            onValueChange={setAsked}
            accessibilityLabel="Asked"
            trackColor={{ true: solid(c, c.ink).fill, false: c.hairline }}
            thumbColor={isAsked ? solid(c, c.ink).ink : c.stone}
          />
        </Row>
      </Section>
      <DeleteButton what="question" onDelete={() => Tracker.remove(q.id)} />
    </Sheet>
  );
}
