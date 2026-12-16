// The rhythm as this phone shows it: moved to the sleep plan's bedtime (the parent's target, else the baby's own
// typical bedtime from the last week), or at its written times when there's neither.
import { useMemo } from 'react';
import { time } from '../../data/format';
import { useEntries } from '../../data/log';
import { useOnClocks } from '../../data/zone';
import { sleepTargetsOf, useSettings } from '../../data/settings';
import { typicalDay } from '../../data/sleep';
import { RHYTHM_BEDTIME, RHYTHM_NOTES, shiftRhythm } from './rhythm';

export function useRhythm() {
  const log = useOnClocks(useEntries());
  const sleepTargets = sleepTargetsOf(useSettings());
  return useMemo(() => {
    const bedtime = sleepTargets.bedtime ?? typicalDay(log).bedtime;
    const shifted = bedtime !== null && Math.round(bedtime) !== RHYTHM_BEDTIME;
    const at = new Date(2000, 0, 1, 0, Math.round(bedtime ?? RHYTHM_BEDTIME)).getTime();
    const notes = shifted
      ? [`Times are moved to fit a ${time(at)} bedtime, from the sleep plan.`, ...RHYTHM_NOTES.slice(1)]
      : RHYTHM_NOTES;
    return { blocks: shiftRhythm(shifted ? bedtime : null), notes };
  }, [log, sleepTargets.bedtime]);
}
