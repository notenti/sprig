// "While you were away" (features/today/AwayNote.tsx), as a system sheet that fits its rows. Today opens it; Got it,
// a tap outside or a swipe down puts it away, and so does the away window ending (the app left the foreground). Whatever closes
// it ends the window, so it doesn't open again until the next time the app has been away three hours.
import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { awaySummary, dismissAway, useAway } from '../data/away';
import { useEntries } from '../data/log';
import { AwaySummaryView } from '../features/today/AwayNote';

export default function WhileAway() {
  const w = useAway();
  const log = useEntries();
  const s = useMemo(() => (w ? awaySummary(log, w) : null), [log, w]);
  const gone = !w || !s;
  useEffect(() => {
    if (gone) router.back();
  }, [gone]);
  useEffect(() => dismissAway, []);
  if (!w || !s) return null;
  return <AwaySummaryView from={w.from} to={w.to} s={s} onDone={() => router.back()} />;
}
