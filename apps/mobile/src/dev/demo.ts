// A made-up log for screenshots (README, store listings), loaded in a debug build by opening sprig://demo.
// Five weeks of a baby born about six weeks ago: nursing every two to three hours on alternating sides, a bottle
// or two a day, diapers, naps and nights, tummy time, baths, vitamin D and a weekly weigh-in. Seeded, so every run
// draws the same log, shifted to end now. It also has a made-up pediatrician.
import {
  encodeBackup,
  entryToRow,
  SLEEP_PLACES,
  type BackupTables,
  type Entry,
  type EntryId,
  type Side,
} from '@sprig/shared';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** mulberry32: a small seeded generator, so the demo log is the same every time. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A lowercase v4-shaped UUID from the seeded generator. */
function idFrom(rand: () => number): EntryId {
  const hex = Array.from({ length: 32 }, () => Math.floor(rand() * 16).toString(16));
  hex[12] = '4';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const s = hex.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}` as EntryId;
}

export const DEMO_BABY = { name: 'Robin', sex: 'girl' as const, ageDays: 44 };

/** The demo log as a Sprig backup file, ending at `now`. */
export function demoBackup(now = Date.now()): string {
  const rand = seeded(20261212);
  const between = (lo: number, hi: number) => lo + rand() * (hi - lo);
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
  const entries: Entry[] = [];
  const common = { deleted: false, note: '' };
  type Draft = Entry extends infer E ? (E extends Entry ? Omit<E, 'id' | 'deleted' | 'note'> : never) : never;
  const add = (e: Draft) => entries.push({ ...common, ...e, id: idFrom(rand) });

  const birth = now - DEMO_BABY.ageDays * DAY;
  const start = now - 35 * DAY;
  // Today opens on the same moment every time: a feed that started 92 minutes ago and finished on the right.
  const fed = now - 92 * MIN;
  const hourOf = (t: number) => {
    const d = new Date(t);
    return d.getHours() + d.getMinutes() / 60;
  };
  const daysOld = (t: number) => (t - birth) / DAY;

  const other = (s: Side): Side => (s === 'left' ? 'right' : 'left');
  let side: Side = 'left';
  const nurse = (at: number, first: Side, a: number, b: number) => {
    const segments = [{ side: first, start: at, end: at + a }];
    if (b > 0) segments.push({ side: other(first), start: at + a + MIN, end: at + a + MIN + b });
    const endAt = segments[segments.length - 1].end;
    add({ kind: 'feed', at, endAt, segments });
    return endAt;
  };
  const diaper = (at: number) => {
    const poop = rand() < 0.35;
    add({
      kind: 'diaper',
      at,
      pee: !poop || rand() < 0.6,
      poop,
      peeAmount: pick([0, 1, 1, 2] as const),
      poopAmount: poop ? pick([0, 1, 2] as const) : undefined,
      poopColor: poop ? pick(['yellow', 'yellow', 'yellow', 'green', 'brown'] as const) : undefined,
      poopConsistency: poop ? pick(['seedy', 'seedy', 'soft', 'loose'] as const) : undefined,
    });
  };

  // One timeline: feed, maybe a change, a wake window (with tummy time some days), sleep, the next feed. At night
  // the baby goes straight back down for a stretch of two to four hours; in the evening she cluster feeds.
  let t = start;
  for (;;) {
    const hour = hourOf(t);
    const night = hour >= 22 || hour < 6;
    let fedEnd: number;
    if (!night && rand() < 0.1) {
      const minutes = between(10, 18);
      add({
        kind: 'bottle',
        at: t,
        amountML: Math.round(between(60, 110) / 10) * 10,
        contents: rand() < 0.75 ? 'breastMilk' : 'formula',
        durationSeconds: Math.round(minutes * 60),
      });
      fedEnd = t + minutes * MIN;
    } else {
      const both = rand() < 0.8;
      fedEnd = nurse(t, side, between(8, 16) * MIN, both ? between(6, 14) * MIN : 0);
      side = other(side);
    }
    if (rand() < (night ? 0.7 : 0.9)) diaper(fedEnd + between(3, 12) * MIN);

    let sleepAt: number;
    let sleepFor: number;
    let place: (typeof SLEEP_PLACES)[number];
    if (night) {
      sleepAt = fedEnd + between(10, 20) * MIN;
      sleepFor = (hour >= 22 ? between(3, 4.5) : between(2.3, 3.3)) * HOUR;
      place = 'bassinet';
    } else if (hour >= 19) {
      // Cluster feeding: the next feed comes soon, without a nap between.
      t = Math.max(t + between(70, 100) * MIN, fedEnd + 30 * MIN);
      if (t > fed - 30 * MIN) break;
      continue;
    } else {
      if (rand() < 0.5)
        add({
          kind: 'tummyTime',
          at: fedEnd + between(10, 25) * MIN,
          durationSeconds: Math.round(between(3, 4 + daysOld(t) / 8) * 60),
        });
      sleepAt = t + between(55, 90) * MIN;
      sleepFor = between(35, 110) * MIN;
      place = pick(['crib', 'crib', 'arms', 'carrier', 'stroller'] as const);
    }
    const next = sleepAt + sleepFor + between(3, 10) * MIN;
    if (next > fed - 30 * MIN) {
      // The last sleep before the pinned feed ends shortly before it.
      const until = fed - 8 * MIN;
      if (until - sleepAt > 20 * MIN)
        add({
          kind: 'sleep',
          at: sleepAt,
          durationSeconds: Math.round((until - sleepAt) / 1000),
          place,
        });
      break;
    }
    add({ kind: 'sleep', at: sleepAt, durationSeconds: Math.round(sleepFor / 1000), place });
    t = next;
  }
  const fedEnd = nurse(fed, 'left', 13 * MIN, 13 * MIN);
  add({ kind: 'diaper', at: fedEnd + 4 * MIN, pee: true, poop: false, peeAmount: 1 });
  add({
    kind: 'diaper',
    at: now - 48 * MIN,
    pee: true,
    poop: true,
    peeAmount: 1,
    poopAmount: 1,
    poopColor: 'yellow',
    poopConsistency: 'seedy',
  });

  // Once a day: vitamin D in the morning, a pump late morning every other day, a bath every third evening.
  for (let day = start; day < now; day += DAY) {
    const d0 = new Date(day);
    const midnight = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()).getTime();
    const index = Math.round((midnight - start) / DAY);
    const at = (h: number) => midnight + h * HOUR + between(0, 40) * MIN;
    const keep = (t0: number) => t0 > start && t0 < now - 30 * MIN;
    const vitamin = at(9);
    if (keep(vitamin)) add({ kind: 'medicine', at: vitamin, name: 'Vitamin D', dose: '1 drop' });
    const pump = at(11);
    if (index % 2 === 0 && keep(pump))
      add({
        kind: 'pump',
        at: pump,
        leftML: Math.round(between(40, 70)),
        rightML: Math.round(between(40, 70)),
        durationSeconds: 15 * 60,
      });
    const bath = at(19.25);
    if (index % 3 === 0 && keep(bath)) add({ kind: 'bath', at: bath });
  }

  // Growth: birth, then every week or so, near the 50th percentile for a girl.
  for (const [days, kg, cm, head] of [
    [0, 3.3, 49.5, 34.0],
    [5, 3.15, null, null],
    [14, 3.55, 51.5, 35.2],
    [21, 3.85, null, null],
    [28, 4.15, 53.6, 36.4],
    [35, 4.4, null, null],
    [42, 4.7, 55.4, 37.3],
  ] as const) {
    const at = birth + days * DAY + 10 * HOUR;
    if (at < now)
      add({
        kind: 'growth',
        at,
        weightKG: kg,
        lengthCM: cm ?? undefined,
        headCM: head ?? undefined,
      });
  }

  const rows: BackupTables = { entries: {} };
  for (const e of entries) rows.entries[e.id] = entryToRow(e);
  const birthDate = new Date(birth);
  const pad = (n: number) => String(n).padStart(2, '0');
  return encodeBackup(
    rows,
    {
      babyName: DEMO_BABY.name,
      babySex: DEMO_BABY.sex,
      babyBirthDate: `${birthDate.getFullYear()}-${pad(birthDate.getMonth() + 1)}-${pad(birthDate.getDate())}`,
      // A made-up pediatrician (555-01xx numbers are reserved for fiction), for Doctor's contact card.
      doctorName: 'Dr. Maya Lee',
      doctorPractice: 'Riverside Pediatrics',
      doctorPhone: '(555) 010-4200',
      doctorAfterHours: '(555) 010-4299',
      doctorAddress: '120 Riverside Drive, Suite 4\nSpringfield',
      doctorWebsite: 'riversidepeds.example',
      doctorNotes: 'Patient number 48213. Bring the insurance card.',
    },
    new Date(now),
  );
}
