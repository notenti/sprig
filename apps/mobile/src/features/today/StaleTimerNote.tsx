// "Still feeding?": a quiet question when a timer has been running much longer than usual, with one tap to
// say it's still going (asks again in half an hour) and one to say when it ended. Nothing changes until
// the person answers, and there's no setting.
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { duration, time } from '../../data/format';
import { useEntries } from '../../data/log';
import { staleTimer, type TimerKind } from '../../data/staleTimer';
import * as Tracker from '../../data/tracker';
import { ButtonLabel, LineButton, useNow } from '../../ui/components';
import { Text, SPACE } from '../../ui/theme';

const SNOOZE = 30 * 60_000;
/** Timers the person said are still going, until when. Lasts as long as the app is open. */
const snoozed = new Map<string, number>();

const SUBJECT: Record<TimerKind, { question: string; label: string }> = {
  feed: { question: 'Still feeding?', label: 'The feed' },
  bottle: { question: 'Still on the bottle?', label: 'The bottle' },
  tummyTime: { question: 'Still doing tummy time?', label: 'Tummy time' },
  sleep: { question: 'Still asleep?', label: 'Sleep' },
};

export function StaleTimerNote() {
  const log = useEntries();
  const now = useNow(60_000);
  const [, again] = useState(0);
  const t = staleTimer(log, now);
  if (!t || (snoozed.get(t.id) ?? 0) > now) return null;
  const s = SUBJECT[t.kind];
  const ago = duration((now - t.startedAt) / 1000);

  function ended() {
    if (t!.kind === 'bottle') return router.push({ pathname: '/event', params: { id: t!.id } });
    if (t!.paused) return Tracker.finish();
    router.push({ pathname: '/ended', params: { kind: t!.kind } });
  }

  return (
    <View accessible={false} style={{ gap: SPACE.near, paddingBottom: SPACE.group }}>
      <Text variant="subheadline" weight={600}>
        {s.question}
      </Text>
      <Text variant="footnote" tone="secondary">
        {s.label} started at {time(t.startedAt)}, {ago} ago.
      </Text>
      <View style={{ flexDirection: 'row', gap: SPACE.near }}>
        <LineButton
          compact
          onPress={() => {
            snoozed.set(t.id, now + SNOOZE);
            again((n) => n + 1);
          }}
          accessibilityHint="Asks again in half an hour"
        >
          <ButtonLabel title="Still going" />
        </LineButton>
        <LineButton compact onPress={ended} accessibilityHint={t.paused ? 'Saves it as it was' : 'Pick when it ended'}>
          <ButtonLabel title={t.paused ? 'Done' : 'It ended…'} />
        </LineButton>
      </View>
    </View>
  );
}
