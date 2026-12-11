// When a timer that was left running actually ended: a feed's running turn or a sleep or tummy-time timer
// stops at the time picked, not now, so the log keeps the real length.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { duration } from '../data/format';
import { useEntries } from '../data/log';
import { staleTimer } from '../data/staleTimer';
import * as Tracker from '../data/tracker';
import { DateTimeField, Row, Section, Sheet } from '../features/editor/Form';
import { useNow } from '../ui/components';

const MIN = 60_000;

export default function Ended() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const log = useEntries();
  const now = useNow(30_000);
  const t = staleTimer(log, now);
  const [at, setAt] = useState(() => Math.floor(Date.now() / MIN) * MIN);

  const gone = !t || t.kind !== kind;
  // Finished from another phone, or on the widget, while this sheet was open.
  useEffect(() => {
    if (gone) router.back();
  }, [gone]);
  if (!t || gone) return null;
  const min = Math.ceil(t.earliestEnd / MIN) * MIN;
  function save() {
    const end = Math.min(Math.max(at, min), Date.now());
    if (t!.kind === 'feed') Tracker.finish(end);
    else if (t!.kind === 'sleep' || t!.kind === 'tummyTime') Tracker.stopTimer(t!.kind, end);
    router.back();
  }
  const label = t.kind === 'feed' ? 'Feed' : t.kind === 'sleep' ? 'Sleep' : 'Tummy time';
  return (
    <Sheet title={`${label} ended`} onSave={save} canSave>
      <Section footer={`${duration(Math.max(0, (Math.min(Math.max(at, min), now) - t.startedAt) / 1000))} in all`}>
        <Row label="Ended" last>
          <DateTimeField value={at} min={min} max={Math.max(min, now)} onChange={setAt} />
        </Row>
      </Section>
    </Sheet>
  );
}
