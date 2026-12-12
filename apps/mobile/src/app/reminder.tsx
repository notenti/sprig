// A one-off reminder: what it's for and when. It goes off once, then it's gone (Reminders › One-off).
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { getSettings, updateSettings } from '../data/settings';
import { DateTimeField, Row, Section, Sheet, TextField } from '../features/editor/Form';
import { allowReminders } from '../reminders/permission';
import { useNow } from '../ui/components';

const HOUR = 3600_000;

export default function NewReminder() {
  const now = useNow(30_000);
  const [title, setTitle] = useState('');
  // An hour from now, on the quarter hour.
  const [at, setAt] = useState(() => Math.ceil((Date.now() + HOUR) / (15 * 60_000)) * 15 * 60_000);
  return (
    <Sheet
      title="New reminder"
      canSave={at > now}
      onSave={async () => {
        if (!(await allowReminders())) return;
        const r = getSettings().reminders;
        updateSettings({ reminders: { ...r, custom: [...r.custom, { id: randomUUID(), at, title: title.trim() }] } });
        router.back();
      }}
    >
      <Section header="What for">
        <TextField value={title} onChangeText={setTitle} placeholder="Like vitamin D" autoFocus accessibilityLabel="What the reminder is for" />
      </Section>
      <Section>
        <Row label="At" last>
          <DateTimeField value={at} min={now} max={now + 30 * 24 * HOUR} onChange={setAt} />
        </Row>
      </Section>
    </Sheet>
  );
}
