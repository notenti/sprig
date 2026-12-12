// A made-up log for screenshots (README, store listings), loaded in a debug build by opening sprig://demo.
// Five weeks of a baby born about six weeks ago: nursing every two to three hours on alternating sides, a bottle
// or two a day, diapers, naps and nights, tummy time, baths, vitamin D and a weekly weigh-in. Seeded, so every run
// draws the same log, shifted to end now.
import { encodeBackup, entryToRow, type BackupTables, type Entry, type EntryId, type Side } from '@sprig/shared';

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
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
  const entries: Entry[] = [];
  const common = { deleted: false, note: '' };
  type Draft = Entry extends infer E ? (E extends Entry ? Omit<E, 'id' | 'deleted' | 'note'> : never) : never;
  const add = (e: Draft) =>
    entries.push({ ...common, ...e, id: idFrom(rand) } as Entry);

  const birth = now - DEMO_BABY.ageDays * DAY;
  const start = now - 35 * DAY;
  // Leave the last half hour empty, so Today opens between feeds.
  const end = now - 30 * MIN;

  // Feeds: every 2–3 h by day, 3–4 h at night; each starts on the side the last one finished on.
  let side: Side = 'left';
  const other = (s: Side): Side => (s === 'left' ? 'right' : 'left');
  let t = start;
  while (t < end) {
    const hour = new Date(t).getHours();
    const night = hour >= 22 || hour < 6;
    if (!night && rand() < 0.12) {
      const amountML = Math.round(between(60, 120) / 10) * 10;
      add({ kind: 'bottle', at: t, amountML, contents: rand() < 0.7 ? 'breastMilk' : 'formula', durationSeconds: Math.round(between(8, 18) * 60) });
    } else {
      const first = side;
      const a = between(8, 16) * MIN;
      const both = rand() < 0.8;
      const b = both ? between(6, 14) * MIN : 0;
      const segments = [{ side: first, start: t, end: t + a }];
      if (both) segments.push({ side: other(first), start: t + a + MIN, end: t + a + MIN + b });
      const endAt = segments[segments.length - 1].end;
      add({ kind: 'feed', at: t, endAt, segments });
      side = other(first);
    }
    // Diapers: a change after most feeds.
    if (rand() < 0.85) {
      const poop = rand() < 0.4;
      add({
        kind: 'diaper',
        at: t + between(20, 40) * MIN,
        pee: !poop || rand() < 0.6,
        poop,
        peeAmount: pick([0, 1, 1, 2] as const),
        poopAmount: poop ? pick([0, 1, 2] as const) : undefined,
        poopColor: poop ? pick(['yellow', 'yellow', 'yellow', 'green', 'brown'] as const) : undefined,
        poopConsistency: poop ? pick(['seedy', 'seedy', 'soft', 'loose'] as const) : undefined,
      });
    }
    t += (night ? between(3, 4) : between(2, 3)) * HOUR;
  }

  // Sleep: a night from about 10:30 pm, and three or four naps a day between 8 am and 7 pm.
  for (let day = start - (start % DAY); day < end; day += DAY) {
    const d0 = new Date(day);
    const midnight = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()).getTime();
    const nightAt = midnight + 22.5 * HOUR + between(-30, 30) * MIN;
    const nightLong = between(7, 9) * HOUR;
    if (nightAt + nightLong < end && nightAt > start) add({ kind: 'sleep', at: nightAt, durationSeconds: Math.round(nightLong / 1000), place: 'bassinet' });
    let nap = midnight + 8.5 * HOUR + between(0, 45) * MIN;
    while (nap < midnight + 19 * HOUR) {
      const long = between(35, 110) * MIN;
      if (nap > start && nap + long < end) add({ kind: 'sleep', at: nap, durationSeconds: Math.round(long / 1000), place: pick(['crib', 'arms', 'carrier', 'stroller'] as const) });
      nap += long + between(75, 110) * MIN;
    }
    const daysOld = Math.floor((midnight - birth) / DAY);
    for (const h of [10, 15, 18]) {
      const at = midnight + h * HOUR + between(0, 50) * MIN;
      if (at > start && at < end && rand() < 0.8) add({ kind: 'tummyTime', at, durationSeconds: Math.round(between(3, 4 + daysOld / 8) * 60) });
    }
    const vitamin = midnight + 9 * HOUR + between(0, 60) * MIN;
    if (vitamin > start && vitamin < end) add({ kind: 'medicine', at: vitamin, name: 'Vitamin D', dose: '1 drop' });
    const bath = midnight + 19.5 * HOUR;
    if (bath > start && bath < end && Math.floor(midnight / DAY) % 3 === 0) add({ kind: 'bath', at: bath });
    const pump = midnight + 11 * HOUR;
    if (pump > start && pump < end && Math.floor(midnight / DAY) % 2 === 0) {
      add({ kind: 'pump', at: pump, leftML: Math.round(between(40, 70)), rightML: Math.round(between(40, 70)), durationSeconds: 15 * 60 });
    }
  }

  // Growth: birth, then every week or so, on a gentle 50th-percentile line for a girl.
  for (const [days, kg, cm, head] of [
    [0, 3.3, 49.5, 34.0], [5, 3.15, null, null], [14, 3.55, 51.5, 35.2], [21, 3.85, null, null],
    [28, 4.15, 53.6, 36.4], [35, 4.4, null, null], [42, 4.7, 55.4, 37.3],
  ] as const) {
    const at = birth + days * DAY + 10 * HOUR;
    if (at < end) add({ kind: 'growth', at, weightKG: kg, lengthCM: cm ?? undefined, headCM: head ?? undefined });
  }

  const rows: BackupTables = { entries: {} };
  for (const e of entries) rows.entries[e.id] = entryToRow(e);
  const birthDate = new Date(birth);
  const pad = (n: number) => String(n).padStart(2, '0');
  return encodeBackup(rows, {
    babyName: DEMO_BABY.name,
    babySex: DEMO_BABY.sex,
    babyBirthDate: `${birthDate.getFullYear()}-${pad(birthDate.getMonth() + 1)}-${pad(birthDate.getDate())}`,
  }, new Date(now));
}
