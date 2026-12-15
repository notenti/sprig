// Reading a Huckleberry CSV export into Sprig entries. Huckleberry exports one row per entry:
//
//   Type,Start,End,Duration,Start Condition,Start Location,End Condition,Notes,Logged By
//   Feed,2026-12-08 19:21,2026-12-08 19:52,0:30,00:22R,Breast,00:08L,,          <- minutes on each side
//   Feed,2026-12-08 12:20,,,Breast Milk,Bottle,2oz,,                             <- a bottle: contents, amount
//   Diaper,2026-12-08 15:24,,yellow,Loose,,"Both, pee:medium poo:large",,        <- color in Duration, consistency
//   Pump,2026-12-08 12:00,2026-12-08 12:20,0:20,1oz,,1.5oz,,                     <- left, then right
//   Growth,2026-12-07 13:29,,,7.44lbs.oz,,,,                                     <- 7 lb 4.4 oz
//
// Times have no time zone: they're read as the phone's local time. Every row becomes a whole entry or is left out
// with the reason; a detail Sprig has no cell for is kept in the entry's note rather than dropped. Each entry's id
// is derived from the row's text, so importing the same file again (on this phone or a partner's) finds the same
// rows already there instead of adding them twice. "Logged By" becomes the entry's `loggedByName`.
import {
  MAX_TEXT,
  POOP_COLORS,
  POOP_CONSISTENCIES,
  type Entry,
  type EntryId,
  type Segment,
  type Side,
} from './entries.ts';

const COLUMNS = [
  'Type',
  'Start',
  'End',
  'Duration',
  'Start Condition',
  'Start Location',
  'End Condition',
  'Notes',
  'Logged By',
] as const;
type Column = (typeof COLUMNS)[number];
type Row = Record<Column, string>;

/** A row that wasn't imported: its line in the file, its Huckleberry type and why. */
export type SkippedRow = { line: number; type: string; reason: string };
/**
 * An entry read from a row, with the row's line in the file, and for a weight how its text was read. Its row to write
 * is `entryToRow(entry)` plus `loggedByName` when set (entryToRow leaves who logged it out).
 */
export type ReadRow = { line: number; entry: Entry; readAs?: { text: string; reading: string } };

export type ReadHuckleberry =
  | { ok: true; rows: ReadRow[]; skipped: SkippedRow[] }
  | { ok: false; problem: 'not_huckleberry' };

/** Milliseconds for a wall-clock time on the phone. Months are 1–12. */
export type LocalTime = (year: number, month: number, day: number, hour: number, minute: number) => number;
const phoneTime: LocalTime = (y, mo, d, h, mi) => new Date(y, mo - 1, d, h, mi).getTime();

const ML_PER_OUNCE = 29.5735;
const KG_PER_POUND = 1 / 2.20462;
const KG_PER_OUNCE = KG_PER_POUND / 16;

/** The rows of a CSV text: quoted fields may hold commas, quotes ("") and line breaks. */
export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** A 128-bit hash of a text as a lowercase UUID (version 8, "custom"): the same text always gives the same id. */
export function stableId(text: string): EntryId {
  // cyrb128: not cryptographic, but 128 well-mixed bits, so two different rows never share an id in practice.
  let h1 = 1779033703,
    h2 = 3144134277,
    h3 = 1013904242,
    h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  const hex = [h1, h2, h3, h4].map((h) => (h >>> 0).toString(16).padStart(8, '0')).join('');
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}` as EntryId;
}

/** "2026-12-08 9:54" (seconds allowed) as ms, or null. */
function readTime(text: string, localTime: LocalTime): number | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const at = localTime(y, mo, d, h, mi);
  return Number.isFinite(at) && at >= 0 ? at : null;
}

/** "1:10" (hours:minutes) as seconds, or null. */
function readDuration(text: string): number | null {
  const m = /^(\d+):(\d{2})$/.exec(text.trim());
  return m ? (Number(m[1]) * 60 + Number(m[2])) * 60 : null;
}

/** "1oz", "1.5 oz", "60ml" as mL, or null. */
function readAmount(text: string): number | null {
  const m = /^(\d+(?:\.\d+)?)\s*(oz|ml)$/i.exec(text.trim());
  if (!m) return null;
  const n = Number(m[1]);
  return Math.round((m[2].toLowerCase() === 'oz' ? n * ML_PER_OUNCE : n) * 10) / 10;
}

/** A side's time on a breast feed: "00:22R" is 22 minutes on the right. */
function readSide(text: string): { side: Side; seconds: number } | null {
  const m = /^(\d+):(\d{2})\s*([LR])$/i.exec(text.trim());
  if (!m) return null;
  return {
    side: m[3].toUpperCase() === 'L' ? 'left' : 'right',
    seconds: (Number(m[1]) * 60 + Number(m[2])) * 60,
  };
}

/**
 * A weight: "7.44lbs.oz" is 7 lb 4.4 oz (Huckleberry's pounds-and-ounces field: the digits after the dot are ounces
 * to one decimal place), "7.5lbs" is 7.5 lb and "3.3kg" is 3.3 kg. Anything else is null, never a guess.
 */
export function readWeight(text: string): { kg: number; reading: string } | null {
  const t = text.trim().toLowerCase();
  let m = /^(\d+)\.(\d{2,3})\s*lbs?\.oz$/.exec(t);
  if (m) {
    const oz = Number(m[2]) / 10;
    if (oz >= 16) return null;
    return {
      kg: Number(m[1]) * KG_PER_POUND + oz * KG_PER_OUNCE,
      reading: `${Number(m[1])} lb ${oz} oz`,
    };
  }
  m = /^(\d+(?:\.\d+)?)\s*lbs?$/.exec(t);
  if (m) return { kg: Number(m[1]) * KG_PER_POUND, reading: `${Number(m[1])} lb` };
  m = /^(\d+(?:\.\d+)?)\s*kg$/.exec(t);
  if (m) return { kg: Number(m[1]), reading: `${Number(m[1])} kg` };
  return null;
}

const DIAPER_SIZES: Record<string, 0 | 1 | 2> = { small: 0, medium: 1, large: 2 };

/**
 * A diaper's End Condition: "Pee", "Poo:small", "Both, pee:medium poo:large". Null when the kind can't be read.
 * Huckleberry's "Dry" is a diaper with neither.
 */
function readDiaper(
  text: string,
): { pee: boolean; poop: boolean; peeAmount?: 0 | 1 | 2; poopAmount?: 0 | 1 | 2 } | null {
  const [head, ...rest] = text.split(',');
  const [kind, size] = head.trim().toLowerCase().split(':');
  const pee = kind === 'pee' || kind === 'both';
  const poop = kind === 'poo' || kind === 'poop' || kind === 'both';
  if (!pee && !poop && kind !== 'dry') return null;
  const out: { pee: boolean; poop: boolean; peeAmount?: 0 | 1 | 2; poopAmount?: 0 | 1 | 2 } = {
    pee,
    poop,
  };
  const sizes = [
    ...(size !== undefined ? [`${kind}:${size}`] : []),
    ...rest.join(' ').trim().toLowerCase().split(/\s+/),
  ];
  for (const part of sizes) {
    const [what, how] = part.split(':');
    const amount = DIAPER_SIZES[how ?? ''];
    if (amount === undefined) continue;
    if (what === 'pee' && pee) out.peeAmount = amount;
    if ((what === 'poo' || what === 'poop') && poop) out.poopAmount = amount;
  }
  return out;
}

/** The note: Huckleberry writes line breaks as a literal \n. Details Sprig has no place for are added on lines after it. */
function noteOf(notes: string, extra: string[]): string {
  const text = [notes.replace(/\\n/g, '\n').trim(), ...extra].filter((s) => s !== '').join('\n');
  return text.slice(0, MAX_TEXT);
}

const lower = (s: string) => s.trim().toLowerCase();

type Made = { entry: Entry; readAs?: ReadRow['readAs'] } | { reason: string };

function rowToEntry(r: Row, id: EntryId, localTime: LocalTime): Made {
  const type = lower(r.Type);
  const at = readTime(r.Start, localTime);
  if (at === null) return { reason: 'Its time couldn’t be read' };
  const end = r.End.trim() === '' ? null : readTime(r.End, localTime);
  const span = end !== null && end >= at ? (end - at) / 1000 : null;
  const length = readDuration(r.Duration) ?? span;
  const base = { id, at, deleted: false };

  switch (type) {
    case 'feed': {
      const where = lower(r['Start Location']);
      if (where === 'breast') {
        // The sides in the order the export lists them, laid end to end from the start.
        const sides = [readSide(r['Start Condition']), readSide(r['End Condition'])].filter(
          (s) => s !== null && s.seconds > 0,
        );
        if (sides.length === 0) return { reason: 'A breast feed with no time on either side' };
        const segments: Segment[] = [];
        let t = at;
        for (const s of sides) {
          segments.push({ side: s!.side, start: t, end: t + s!.seconds * 1000 });
          t += s!.seconds * 1000;
        }
        return {
          entry: {
            ...base,
            kind: 'feed',
            note: noteOf(r.Notes, []),
            segments,
            endAt: Math.max(t, end ?? t),
          },
        };
      }
      if (where === 'bottle') {
        const amountML = readAmount(r['End Condition']);
        // A bottle with no amount is a running bottle in Sprig, so one without is left out rather than started.
        if (amountML === null) return { reason: 'A bottle with no amount' };
        const what = lower(r['Start Condition']);
        const contents = what === 'breast milk' ? 'breastMilk' : what === 'formula' ? 'formula' : undefined;
        const extra = contents === undefined && what !== '' ? [`Bottle: ${r['Start Condition'].trim()}`] : [];
        return {
          entry: {
            ...base,
            kind: 'bottle',
            note: noteOf(r.Notes, extra),
            amountML,
            contents,
            durationSeconds: length ?? undefined,
          },
        };
      }
      return {
        reason: where === '' ? 'A feed that doesn’t say breast or bottle' : `A ${r['Start Location'].trim()} feed`,
      };
    }
    case 'diaper': {
      const d = readDiaper(r['End Condition']);
      if (d === null) return { reason: 'A diaper that doesn’t say pee, poo or both' };
      const color = lower(r.Duration);
      const consistency = lower(r['Start Condition']);
      const poopColor = d.poop ? POOP_COLORS.find((c) => c === color) : undefined;
      const poopConsistency = d.poop ? POOP_CONSISTENCIES.find((c) => c === consistency) : undefined;
      const extra = [
        color !== '' && poopColor === undefined ? `Color: ${r.Duration.trim()}` : '',
        consistency !== '' && poopConsistency === undefined ? `Consistency: ${r['Start Condition'].trim()}` : '',
      ];
      return {
        entry: {
          ...base,
          kind: 'diaper',
          note: noteOf(r.Notes, extra),
          ...d,
          poopColor,
          poopConsistency,
        },
      };
    }
    case 'pump': {
      const leftML = readAmount(r['Start Condition']) ?? undefined;
      const rightML = readAmount(r['End Condition']) ?? undefined;
      return {
        entry: {
          ...base,
          kind: 'pump',
          note: noteOf(r.Notes, []),
          leftML,
          rightML,
          durationSeconds: length ?? undefined,
        },
      };
    }
    case 'bath':
      return { entry: { ...base, kind: 'bath', note: noteOf(r.Notes, []) } };
    case 'tummy time':
    case 'sleep': {
      // Without a length it would be a running timer in Sprig, so it's left out rather than started.
      if (length === null)
        return {
          reason: `${type === 'sleep' ? 'A sleep' : 'Tummy time'} with no end or length`,
        };
      const kind = type === 'sleep' ? 'sleep' : 'tummyTime';
      return { entry: { ...base, kind, note: noteOf(r.Notes, []), durationSeconds: length } };
    }
    case 'growth': {
      const weight = r['Start Condition'].trim() === '' ? null : readWeight(r['Start Condition']);
      if (weight === null)
        return {
          reason:
            r['Start Condition'].trim() === '' ? 'A growth entry with no weight' : 'A weight that couldn’t be read',
        };
      const extra = [r['Start Location'], r['End Condition']].map((s) => s.trim()).filter((s) => s !== '');
      return {
        entry: {
          ...base,
          kind: 'growth',
          note: noteOf(r.Notes, extra),
          weightKG: Math.round(weight.kg * 1000) / 1000,
        },
        readAs: { text: r['Start Condition'].trim(), reading: weight.reading },
      };
    }
    default:
      return {
        reason: `Huckleberry’s ${r.Type.trim() || 'untyped'} entries aren’t read yet`,
      };
  }
}

/**
 * Reads a Huckleberry export. Not Huckleberry's columns: `not_huckleberry`. Otherwise every row is an entry or a
 * skipped row with its reason; a row repeated exactly is one entry, and the copy is skipped.
 */
export function readHuckleberry(text: string, localTime: LocalTime = phoneTime): ReadHuckleberry {
  const table = parseCSV(text);
  const header = (table[0] ?? []).map((h) => h.trim());
  const index = Object.fromEntries(COLUMNS.map((c) => [c, header.indexOf(c)])) as Record<Column, number>;
  if (index.Type < 0 || index.Start < 0 || header.length < 3) return { ok: false, problem: 'not_huckleberry' };

  const rows: ReadRow[] = [];
  const skipped: SkippedRow[] = [];
  const seen = new Map<string, number>();
  // Lines count from 1 at the header; a quoted line break makes one row span two lines.
  let line = 1 + (table[0] ? 1 : 0);
  for (const cells of table.slice(1)) {
    const here = line;
    line += 1 + cells.reduce((n, c) => n + (c.match(/\n/g)?.length ?? 0), 0);
    if (cells.every((c) => c.trim() === '')) continue;
    const r = Object.fromEntries(COLUMNS.map((c) => [c, index[c] >= 0 ? (cells[index[c]] ?? '') : ''])) as Row;
    // Logged By is left out of the id: the same entry is the same row whoever logged it.
    const key = ['huckleberry', ...COLUMNS.filter((c) => c !== 'Logged By').map((c) => r[c].trim())].join('\u001f');
    const copyOf = seen.get(key);
    if (copyOf !== undefined) {
      skipped.push({ line: here, type: r.Type.trim(), reason: `A copy of line ${copyOf}` });
      continue;
    }
    seen.set(key, here);
    const made = rowToEntry(r, stableId(key), localTime);
    const by = r['Logged By'].trim().slice(0, MAX_TEXT);
    if ('entry' in made) {
      const entry = by ? { ...made.entry, loggedByName: by } : made.entry;
      rows.push({ line: here, entry, ...(made.readAs && { readAs: made.readAs }) });
    } else skipped.push({ line: here, type: r.Type.trim(), reason: made.reason });
  }
  return { ok: true, rows, skipped };
}

/** Skipped rows grouped by reason, most first: "A bottle with no amount: 2 rows". */
export function skippedSummary(skipped: SkippedRow[]): { reason: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const s of skipped) {
    const reason = s.reason.startsWith('A copy of line') ? 'A copy of another row' : s.reason;
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  return [...counts].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count);
}
