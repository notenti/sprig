// The doctor report's First weeks section (report.ts): while the baby is under about three weeks old, feeds, wet
// diapers and weight against birth weight by day of life, as on Baby (src/data/firstWeeks.ts). Numbers only.
import { firstWeeks, percentChange } from '../data/firstWeeks';
import type { Entry } from '../data/schema';
import { weight } from '../data/units';

const day = (t: number) => new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

/** The section's HTML, or '' when there's no birth date or the baby is past day 21. */
export function firstWeeksSection(log: readonly Entry[], birth: number | null, now: number): string {
  const weeks = firstWeeks(log, birth, now);
  if (!weeks) return '';
  const dash = '<span class="muted">—</span>';
  const rows = weeks.days
    .map((d) => {
      const w = d.weight;
      const change =
        !w || w.change === null
          ? dash
          : d.dayOfLife === 1 && w.kg === weeks.birthWeightKG
            ? 'birth weight'
            : percentChange(w.change);
      return `<tr><td>Day ${d.dayOfLife}</td><td>${day(d.day)}${d.today ? ' <span class="muted">(so far)</span>' : ''}</td><td>${d.feeds ?? dash}</td><td>${d.wet ?? dash}</td><td>${w ? weight(w.kg) : dash}</td><td>${change}</td></tr>`;
    })
    .join('');
  const notes = [
    'Day 1 is the day of birth.',
    'Feeds are nursing and bottles; wet is diapers with pee.',
    weeks.birthWeightKG === null
      ? 'No weight was logged on the day of birth, so there’s no change from birth weight.'
      : `Change is from the birth weight, ${weight(weeks.birthWeightKG)}, the first weight logged on the day of birth.`,
    '— means nothing of that kind was logged that day, which isn’t the same as none happening.',
  ].join(' ');
  return `<h2>First weeks</h2>
    <table>
      <thead><tr><th>Day of life</th><th>Date</th><th>Feeds</th><th>Wet diapers</th><th>Weight</th><th>Change from birth weight</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="muted">${notes}</p>`;
}
