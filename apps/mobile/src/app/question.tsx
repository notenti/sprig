// Ask the doctor. Opened from the + sheet and the Doctor page's Add: a field for something new to ask, then what's still to ask, each with
// Asked, and the last few asked. Opened for one question (from History or the list): change its wording, mark it
// asked or not, or delete it. Questions are entries of the shown baby (`src/data/questions.ts`), on the doctor report.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Switch } from 'react-native';
import { askedOn } from '../data/describe';
import { entry, useEntries } from '../data/log';
import { asked, toAsk } from '../data/questions';
import type { EventEntry } from '../data/schema';
import * as Tracker from '../data/tracker';
import { DeleteButton, MissingEntry, Row, Section, Sheet, TextField } from '../features/editor/Form';
import { haptic } from '../ui/haptics';
import { solid, usePalette } from '../ui/theme';
import { QuestionRow } from '../features/doctor/QuestionRow';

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
      <Section
        footer={
          open.length ? undefined : 'Note it now and it’s listed here, and on the doctor report, for the next visit.'
        }
      >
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
        <TextField
          value={text}
          onChangeText={setText}
          placeholder="Something to ask"
          multiline
          accessibilityLabel="Question"
          style={{ minHeight: 48 }}
        />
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
