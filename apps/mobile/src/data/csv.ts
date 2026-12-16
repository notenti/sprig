// Every entry as CSV, in the original Swift app's column order, so
// imports of the first nine columns keep working. Times are ISO 8601 in local time with offset.
import { firstSide, sideSeconds } from './model';
import type { MilkBag } from './milkBags';
import type { Entry } from './schema';

const HEADER =
  'type,start,end,left_minutes,right_minutes,first_side,pee,poop,note,' +
  'amount_ml,left_ml,right_ml,contents,medicine,dose,temperature_c,method,weight_kg,length_cm,head_cm,' +
  'poop_color,poop_consistency,sleep_place,foods,solids_amount,reaction,possible_allergy,potty_outcome,prompted,' +
  'question,asked_at,vaccine,lot,well_visit,sleep_quality,logged_by,bag,activity';
const COLUMNS = HEADER.split(',').length;
/**
 * A row with every column, empty past the cells given, then who logged it (logged_by), a freezer bag's state (bag)
 * and what something else was (activity).
 */
const full = (cells: string[], by = '', bag = '', activity = '') =>
  [...cells, ...Array<string>(Math.max(0, COLUMNS - 3 - cells.length)).fill(''), by, bag, activity].join(',');

/** The `bag` column of a freezer bag's row: where it is now. */
const BAG_STATE = { in: 'in_freezer', used: 'used', thrownOut: 'thrown_out' } as const;

const pad = (n: number, w = 2) => String(Math.abs(Math.trunc(n))).padStart(w, '0');

/** "2026-12-10T14:05:03-05:00" */
export function iso(ms: number) {
  const d = new Date(ms);
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(off / 60)}:${pad(off % 60)}`
  );
}

const esc = (s: string) => `"${s.replaceAll('"', '""')}"`;
const n = (v: number | null) => (v === null ? '' : v.toFixed(2));
/** A caregiver's (or an imported) name. A household member's account id isn't exported: it means nothing outside. */
const by = (e: Entry) => esc(e.loggedByName ?? '');

/**
 * Oldest first within each type, like the Swift export. Running feeds are left out. Something else is type `other`
 * with its name in `activity`. Notes for whole days follow the entries as type `day_note`: start is the day's midnight,
 * the note in the note column. Milestones ticked off come next,
 * as type `milestone` with the CDC's words in the note column and when it was seen as the start. Then the household's
 * freezer bags, as `freezer_bag` rows: start is when it was pumped, end when it left the freezer, and `bag` says where
 * it is now.
 */
export function toCSV(
  log: Entry[],
  milestones: readonly { text: string; at: number }[] = [],
  bags: readonly MilkBag[] = [],
  dayNotes: readonly { day: string; text: string }[] = [],
): string {
  const rows = [HEADER];
  const asc = [...log].reverse();
  for (const f of asc) {
    if (f.kind !== 'feed' || f.endAt === null) continue;
    rows.push(
      full(
        [
          'feed',
          iso(f.at),
          iso(f.endAt),
          (sideSeconds(f, 'left') / 60).toFixed(1),
          (sideSeconds(f, 'right') / 60).toFixed(1),
          firstSide(f) ?? '',
          '',
          '',
          esc(f.note),
        ],
        by(f),
      ),
    );
  }
  for (const d of asc) {
    if (d.kind !== 'diaper') continue;
    rows.push(
      full(
        [
          'diaper',
          iso(d.at),
          '',
          '',
          '',
          '',
          d.pee ? '1' : '0',
          d.poop ? '1' : '0',
          esc(d.note),
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          d.poopColor ?? '',
          d.poopConsistency ?? '',
        ],
        by(d),
      ),
    );
  }
  for (const e of asc) {
    if (e.kind === 'feed' || e.kind === 'diaper') continue;
    const end = e.durationSeconds !== null ? iso(e.at + e.durationSeconds * 1000) : '';
    const potty = e.kind === 'potty';
    const flag = (b: boolean | null) => (b === null ? '' : b ? '1' : '0');
    rows.push(
      full(
        [
          e.kind,
          iso(e.at),
          end,
          '',
          '',
          '',
          potty ? flag(e.pee) : '',
          potty ? flag(e.poop) : '',
          esc(e.note),
          n(e.amountML),
          n(e.leftML),
          n(e.rightML),
          e.contents ?? '',
          e.kind === 'vaccine' || e.kind === 'other' ? '' : esc(e.name),
          esc(e.dose),
          n(e.temperatureC),
          e.method ?? '',
          n(e.weightKG),
          n(e.lengthCM),
          n(e.headCM),
          '',
          '',
          e.place ?? '',
          esc(e.foods),
          e.solidsAmount ?? '',
          e.reaction ?? '',
          flag(e.possibleAllergy),
          e.outcome ?? '',
          flag(e.prompted),
          e.kind === 'question' ? esc(e.text) : '',
          e.askedAt !== null ? iso(e.askedAt) : '',
          e.kind === 'vaccine' ? esc(e.name) : '',
          e.lot !== null ? esc(e.lot) : '',
          flag(e.wellVisit),
          e.sleepQuality ?? '',
        ],
        by(e),
        '',
        e.kind === 'other' ? esc(e.name) : '',
      ),
    );
  }
  for (const d of [...dayNotes].sort((a, b) => a.day.localeCompare(b.day))) {
    const [y, mo, da] = d.day.split('-').map(Number);
    rows.push(full(['day_note', iso(new Date(y, mo - 1, da).getTime()), '', '', '', '', '', '', esc(d.text)]));
  }
  for (const m of [...milestones].sort((a, b) => a.at - b.at)) {
    rows.push(full(['milestone', iso(m.at), '', '', '', '', '', '', esc(m.text)]));
  }
  for (const b of bags) {
    rows.push(
      full(
        [
          'freezer_bag',
          iso(b.pumpedAt),
          b.outAt != null ? iso(b.outAt) : '',
          '',
          '',
          '',
          '',
          '',
          '""',
          n(b.amountML),
          '',
          '',
          'breastMilk',
        ],
        '',
        BAG_STATE[b.out ?? 'in'],
      ),
    );
  }
  return rows.join('\n');
}
