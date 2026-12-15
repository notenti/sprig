// A newborn's day and night rhythm on the day timeline's clock. A general guide to look at, not a
// plan to follow: the times are around a 10:30 pm bedtime, moved as a whole to the baby's own bedtime
// when the sleep plan has one.

export type RhythmKind = 'feed' | 'clusterFeed' | 'activity' | 'nap' | 'sleep' | 'windDown';

/** One block of the day, in minutes since midnight. */
export type RhythmBlock = {
  kind: RhythmKind;
  start: number;
  end: number;
  title: string;
  detail: string;
};

const block = (kind: RhythmKind, start: number, end: number, title: string, detail: string): RhythmBlock => ({
  kind,
  start,
  end,
  title,
  detail,
});

/** Eat, activity, sleep from 7 am to 6:30 pm; cluster feeding and a wind-down in the evening; bed at
 * 10:30 pm with one night feed around 3 am. */
export const RHYTHM: RhythmBlock[] = [
  block('sleep', 0, 180, 'Night sleep', 'If baby stirs, wait about 10 min'),
  block('feed', 180, 210, 'Night feed', 'One feed, then back down'),
  block('sleep', 210, 420, 'Night sleep', 'Change only a dirty or very wet diaper'),
  ...[7, 10, 13, 16].flatMap((hour) => {
    const t = hour * 60;
    return [
      block('feed', t, t + 30, 'Full feed', 'Then a fresh diaper'),
      block('activity', t + 30, t + 60, 'Activity', 'Tummy time'),
      block('nap', t + 60, t + 150, 'Nap', '45 min to 1½ h'),
    ];
  }),
  block('clusterFeed', 19 * 60, 21 * 60 + 30, 'Cluster feeding', 'A feed every 30–45 min, diaper check midway'),
  block('windDown', 21 * 60 + 30, 22 * 60 + 30, 'Wind-down', 'Bath, diaper, tummy time, book, last feed'),
  block('sleep', 22 * 60 + 30, 24 * 60, 'Bed', 'Aim for 4–6 h stretches'),
];

/** The bedtime the rhythm is written around, in minutes since midnight. */
export const RHYTHM_BEDTIME = 22 * 60 + 30;
const DAY_MIN = 24 * 60;

/**
 * The rhythm moved as a whole so its bedtime falls at `bedtime` (minutes since midnight), keeping every block's
 * length and order. A block pushed past midnight is split there. Null keeps the written times.
 */
export function shiftRhythm(bedtime: number | null): RhythmBlock[] {
  const delta = bedtime === null ? 0 : Math.round(bedtime - RHYTHM_BEDTIME);
  if (delta === 0) return RHYTHM;
  const out: RhythmBlock[] = [];
  for (const b of RHYTHM) {
    const start = (((b.start + delta) % DAY_MIN) + DAY_MIN) % DAY_MIN;
    const end = start + (b.end - b.start);
    if (end <= DAY_MIN) out.push({ ...b, start, end });
    else out.push({ ...b, start, end: DAY_MIN }, { ...b, start: 0, end: end - DAY_MIN });
  }
  // Night sleep split at midnight on both sides joins back up.
  out.sort((a, b) => a.start - b.start);
  const merged: RhythmBlock[] = [];
  for (const b of out) {
    const last = merged.at(-1);
    if (last && last.kind === b.kind && last.end === b.start && last.title === b.title) last.end = b.end;
    else merged.push({ ...b });
  }
  return merged;
}

export const RHYTHM_NOTES = [
  'The aim is to move night feeds into the day and evening, so most eating happens by day and most sleep at night.',
  'Expect 8 to 12 diapers a day. Change a dirty one promptly, day or night.',
  'This is one pediatrician’s approach from about 1 month. Check it with your own pediatrician.',
];
