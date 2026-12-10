// A newborn's day and night rhythm on the day timeline's clock. A general guide to look at, not a
// plan to follow: the times are fixed for now, around a 10:30 pm bedtime. Port of RhythmBlock in
// App/RhythmView.swift.

export type RhythmKind = 'feed' | 'clusterFeed' | 'activity' | 'nap' | 'sleep' | 'windDown';

/** One block of the day, in minutes since midnight. */
export type RhythmBlock = { kind: RhythmKind; start: number; end: number; title: string; detail: string };

const block = (kind: RhythmKind, start: number, end: number, title: string, detail: string): RhythmBlock => ({ kind, start, end, title, detail });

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

export const RHYTHM_NOTES = [
  'Times are an example around a 10:30 pm bedtime.',
  'The aim is to move night feeds into the day and evening, so most eating happens by day and most sleep at night.',
  'Expect 8 to 12 diapers a day. Change a dirty one promptly, day or night.',
  'This is one pediatrician’s approach from about 1 month. Check it with your own pediatrician.',
];
