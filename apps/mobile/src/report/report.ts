// A report for the pediatrician: one baby over a chosen number of days, as an HTML page printed to PDF
// (app/doctor.tsx). Only what was logged: every figure says its unit and period, averages are over the days that
// had any of that thing logged (and say how many), and a section with nothing logged is left out.
import { nightText } from '../data/night';
import { KIND_TITLES, methodTitle, REACTION_TITLES, sleepName } from '../data/describe';
import { age, capitalize, correctedAge, duration, time } from '../data/format';
import { foodsTried } from '../data/foods';
import { asked, toAsk } from '../data/questions';
import { eventIsRunning, isDiaper, isEvent, isFeed, isFever, sideSeconds, totalSeconds } from '../data/model';
import { addDays, startOfDay } from '../data/queries';
import type { BabySex, DiaperEntry, Entry, EventEntry, FeedEntry } from '../data/schema';
import { sleepDays } from '../data/sleep';
import { length, temperature, volume, weight } from '../data/units';
import { nextWellVisit } from '../data/wellVisits';
import { describePercentile, lms, months, percentile, zScore } from '../features/growth/standards';
import { light } from '../ui/palette';
import { firstWeeksSection } from './firstWeeks';
import { SPACE } from '../ui/space';

/** A milestone ticked off: the CDC's words, the checklist age it's from ("6 months"), and when it was seen. */
export type ReportMilestone = { text: string; age: string; at: number };
/** `milestones`: every one ticked so far, in the checklist's order. */
export type ReportBaby = {
  name: string;
  birth: number | null;
  /** The due date, for a baby born early. */
  due?: number | null;
  sex: BabySex | null;
  milestones?: readonly ReportMilestone[];
};

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
const day = (t: number) => new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
const date = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
const when = (t: number) => `${day(t)}, ${time(t)}`;
const avg = (n: number, days: number) =>
  days > 0 ? (n / days).toLocaleString(undefined, { maximumFractionDigits: 1 }) : '—';

type Day = {
  day: number;
  nursing: number;
  nursingSec: number;
  bottles: number;
  bottleML: number;
  formulaML: number;
  /** Breast milk and formula in one bottle. */
  mixedML: number;
  solids: number;
  diapers: number;
  pee: number;
  poop: number;
  sleepSec: number;
  naps: number;
};

export function reportHTML(log: readonly Entry[], baby: ReportBaby, days: number, now = Date.now()): string {
  const end = addDays(startOfDay(now), 1);
  const start = addDays(end, -days);
  const inRange = log.filter((e) => e.at >= start && e.at < end);
  const keys: number[] = [];
  for (let d = start; d < end; d = addDays(d, 1)) keys.push(d);
  const byDay = new Map<number, Day>(
    keys.map((d) => [
      d,
      {
        day: d,
        nursing: 0,
        nursingSec: 0,
        bottles: 0,
        bottleML: 0,
        formulaML: 0,
        mixedML: 0,
        solids: 0,
        diapers: 0,
        pee: 0,
        poop: 0,
        sleepSec: 0,
        naps: 0,
      },
    ]),
  );
  const sleeps = sleepDays(log, start, end, now);
  for (const s of sleeps) {
    const d = byDay.get(s.day)!;
    d.sleepSec = s.napSec + s.nightSec;
    d.naps = s.naps;
  }
  const feeds: FeedEntry[] = [];
  const diapers: DiaperEntry[] = [];
  const events: EventEntry[] = [];
  for (const e of inRange) {
    const d = byDay.get(startOfDay(e.at));
    if (!d) continue;
    if (isFeed(e)) {
      if (e.endAt === null) continue;
      feeds.push(e);
      d.nursing++;
      d.nursingSec += totalSeconds(e, now);
    } else if (isDiaper(e)) {
      diapers.push(e);
      d.diapers++;
      if (e.pee) d.pee++;
      if (e.poop) d.poop++;
    } else if (isEvent(e)) {
      events.push(e);
      if (e.kind === 'bottle' && !eventIsRunning(e)) {
        d.bottles++;
        if (e.contents === 'formula') d.formulaML += e.amountML ?? 0;
        else if (e.contents === 'mixed') d.mixedML += e.amountML ?? 0;
        else d.bottleML += e.amountML ?? 0;
      }
      if (e.kind === 'solids') d.solids++;
    }
  }
  const rows = [...byDay.values()];
  const fedDays = rows.filter((r) => r.nursing + r.bottles > 0).length;
  const changedDays = rows.filter((r) => r.diapers > 0).length;
  const sleptDays = rows.filter((r) => r.sleepSec > 0).length;
  const sum = (f: (r: Day) => number) => rows.reduce((t, r) => t + f(r), 0);
  const of = (kind: EventEntry['kind']) => events.filter((e) => e.kind === kind);

  // In order: what the visit is for (questions to ask), then the period's figures, then the baby's records, then day by day.
  const sections: string[] = [];

  // Ask the doctor: everything still to ask, whenever it was noted, and what was asked in this period.
  const open = toAsk(log);
  const askedHere = asked(log).filter((q) => q.askedAt! >= start && q.askedAt! < end);
  if (open.length || askedHere.length)
    sections.push(
      section(
        'Questions',
        [
          ...open.map((q) => fact(`Noted ${date(q.at)}`, esc(q.text))),
          ...askedHere.map((q) => fact(`Asked ${date(q.askedAt!)}`, `<span class="note">${esc(q.text)}</span>`)),
        ].join(''),
      ),
    );

  // Feeds
  if (fedDays > 0) {
    const lines = [
      fact(
        'Feeds a day',
        avg(
          sum((r) => r.nursing + r.bottles),
          fedDays,
        ),
        `nursing and bottles, over ${plural(fedDays, 'day')} with feeds logged`,
      ),
    ];
    // Nursing and bottles each averaged over the days that had them, so a mostly-bottle week doesn't shrink nursing.
    const nursedDays = rows.filter((r) => r.nursing > 0).length;
    const bottleDays = rows.filter((r) => r.bottles > 0).length;
    if (feeds.length && nursedDays > 0) {
      const sessions = sum((r) => r.nursing);
      lines.push(
        fact(
          'Nursing a day',
          duration(sum((r) => r.nursingSec) / nursedDays),
          `${avg(sessions, nursedDays)} ${sessions === nursedDays ? 'session' : 'sessions'}, over ${plural(nursedDays, 'day')} with nursing logged`,
        ),
      );
      const left = feeds.reduce((t, f) => t + sideSeconds(f, 'left', now), 0);
      const right = feeds.reduce((t, f) => t + sideSeconds(f, 'right', now), 0);
      if (left + right > 0)
        lines.push(
          fact(
            'Left and right',
            `${Math.round((left / (left + right)) * 100)}% left`,
            `${duration(left)} left, ${duration(right)} right in all`,
          ),
        );
    }
    const bottles = sum((r) => r.bottles);
    if (bottles > 0 && bottleDays > 0) {
      const breast = sum((r) => r.bottleML);
      const formula = sum((r) => r.formulaML);
      const mixed = sum((r) => r.mixedML);
      lines.push(
        fact(
          'Bottle volume a day',
          volume((breast + formula + mixed) / bottleDays),
          [
            breast > 0 && `breast milk ${volume(breast / bottleDays)}`,
            formula > 0 && `formula ${volume(formula / bottleDays)}`,
            mixed > 0 && `mixed ${volume(mixed / bottleDays)}`,
            `${avg(bottles, bottleDays)} ${bottles === bottleDays ? 'bottle' : 'bottles'}, over ${plural(bottleDays, 'day')} with bottles logged`,
          ]
            .filter(Boolean)
            .join(', '),
        ),
      );
    }
    sections.push(section('Feeds', lines.join('')));
  }

  const solids = of('solids');
  if (solids.length) {
    const tried = foodsTried(log).filter((f) => f.first >= start && f.first < end);
    const reactions = solids.filter((e) => e.possibleAllergy);
    const lines = [fact('Solids', plural(solids.length, 'meal'), `over ${plural(days, 'day')}`)];
    if (tried.length) lines.push(fact('First tried', tried.map((f) => `${esc(f.food)} (${date(f.first)})`).join(', ')));
    for (const e of reactions)
      lines.push(fact('Possible reaction', `${esc(e.foods)}, ${when(e.at)}`, e.note ? esc(e.note) : undefined, true));
    const disliked = solids.filter((e) => e.reaction === 'disliked').map((e) => esc(e.foods));
    if (disliked.length) lines.push(fact(REACTION_TITLES.disliked, disliked.join(', ')));
    sections.push(section('Solid food', lines.join('')));
  }

  // Diapers
  if (changedDays > 0) {
    const lines = [
      fact(
        'Diapers a day',
        avg(
          sum((r) => r.diapers),
          changedDays,
        ),
        `over ${plural(changedDays, 'day')} with diapers logged`,
      ),
      fact(
        'Wet a day',
        avg(
          sum((r) => r.pee),
          changedDays,
        ),
      ),
      fact(
        'Dirty a day',
        avg(
          sum((r) => r.poop),
          changedDays,
        ),
      ),
    ];
    const warn = diapers.filter((d) => d.poopColor === 'red' || d.poopColor === 'white' || d.poopColor === 'black');
    for (const d of warn)
      lines.push(fact(`${capitalize(d.poopColor!)} poop`, when(d.at), d.note ? esc(d.note) : undefined, true));
    const consistent = diapers.filter((d) => d.poop && d.poopConsistency);
    if (consistent.length) {
      const counts = new Map<string, number>();
      for (const d of consistent) counts.set(d.poopConsistency!, (counts.get(d.poopConsistency!) ?? 0) + 1);
      lines.push(
        fact(
          'Poop consistency',
          [...counts].map(([k, n]) => `${k} ${n}`).join(', '),
          `of ${plural(consistent.length, 'poop')} with it noted`,
        ),
      );
    }
    sections.push(section('Diapers', lines.join('')));
  }

  const potty = of('potty');
  if (potty.length) {
    const accidents = potty.filter((e) => e.outcome === 'accident').length;
    // In the potty only when something came of the sit; a sit with nothing is counted on its own.
    const inPotty = potty.filter((e) => e.outcome !== 'accident' && (e.pee || e.poop)).length;
    const nothing = potty.length - accidents - inPotty;
    sections.push(
      section(
        'Potty',
        fact(
          'Tries',
          String(potty.length),
          `${inPotty} in the potty, ${nothing} with nothing, ${plural(accidents, 'accident')}`,
        ),
      ),
    );
  }

  // Sleep
  if (sleptDays > 0) {
    const longest = Math.max(...sleeps.map((s) => s.longestSec));
    sections.push(
      section(
        'Sleep',
        [
          fact(
            'Sleep a day',
            duration(sum((r) => r.sleepSec) / sleptDays),
            `over ${plural(sleptDays, 'day')} with sleep logged`,
          ),
          fact(
            'Night sleep a day',
            duration(sleeps.reduce((t, s) => t + s.nightSec, 0) / sleptDays),
            `from ${nightText()}`,
          ),
          fact(
            'Naps a day',
            avg(
              sum((r) => r.naps),
              sleptDays,
            ),
          ),
          fact('Longest sleep', duration(longest)),
        ].join(''),
      ),
    );
  }

  // Growth: every measurement in the period, with the WHO percentile when the birth date and sex are set.
  const growth = of('growth').sort((a, b) => a.at - b.at);
  const lastGrowth = log.find((e): e is EventEntry => isEvent(e) && e.kind === 'growth');
  const shownGrowth = growth.length ? growth : lastGrowth ? [lastGrowth] : [];
  if (shownGrowth.length) {
    const pct = (metric: 'weight' | 'length' | 'head', at: number, v: number) => {
      if (baby.birth === null || !baby.sex) return '';
      const row = lms(metric, baby.sex, months(baby.birth, at));
      return row ? ` <span class="muted">(${describePercentile(percentile(zScore(row, v)))})</span>` : '';
    };
    const body = shownGrowth
      .map((g) => {
        const parts = [
          g.weightKG !== null && `Weight ${weight(g.weightKG)}${pct('weight', g.at, g.weightKG)}`,
          g.lengthCM !== null && `Length ${length(g.lengthCM)}${pct('length', g.at, g.lengthCM)}`,
          g.headCM !== null && `Head ${length(g.headCM)}${pct('head', g.at, g.headCM)}`,
        ].filter(Boolean);
        // A well visit can be logged with nothing measured; it still says so.
        return fact(
          date(g.at),
          parts.join('<br>') || 'Well visit',
          g.wellVisit && parts.length ? 'well visit' : undefined,
        );
      })
      .join('');
    const note = growth.length ? '' : '<p class="muted">None in this period; the latest measurement.</p>';
    const who =
      baby.birth !== null && baby.sex
        ? '<p class="muted">Percentiles: WHO Child Growth Standards, by age since birth.</p>'
        : '';
    sections.push(section('Growth', body + note + who));
  }

  // The next well-child checkup by age, so the visit can be booked from the report.
  const nextVisit = nextWellVisit(log, baby.birth, now);
  if (nextVisit)
    sections.push(
      section(
        'Next checkup',
        fact(
          date(nextVisit.at),
          esc(nextVisit.name),
          nextVisit.at < startOfDay(now) ? 'by age, not logged yet' : 'by age',
        ) + '<p class="muted">From the birth date, at the AAP’s well-child visit ages.</p>',
      ),
    );

  // First weeks: under about three weeks old, by day of life.
  const first = firstWeeksSection(log, baby.birth, now);
  if (first) sections.push(first);

  const temps = of('temperature').sort((a, b) => a.at - b.at);
  if (temps.length)
    sections.push(
      section(
        'Temperature',
        temps
          .map((t) =>
            fact(
              when(t.at),
              `${t.temperatureC !== null ? temperature(t.temperatureC) : '—'}${t.method ? `, ${methodTitle(t.method).toLowerCase()}` : ''}`,
              isFever(t) ? `Fever (${temperature(38)} or higher)` : undefined,
              isFever(t),
            ),
          )
          .join(''),
      ),
    );

  const meds = of('medicine').sort((a, b) => a.at - b.at);
  if (meds.length)
    sections.push(
      section(
        'Medicine',
        meds.map((m) => fact(when(m.at), esc([m.name, m.dose].filter(Boolean).join(', ') || 'Medicine'))).join(''),
      ),
    );

  // Milestones: every one ticked so far, not only this period, since the checklist is a record of firsts.
  if (baby.milestones?.length)
    sections.push(
      section(
        'Milestones',
        baby.milestones.map((m) => fact(date(m.at), esc(m.text), `by ${m.age}`)).join('') +
          '<p class="muted">Ticked in Sprig against the CDC’s “Learn the Signs. Act Early.” milestone checklists (what most children do by each age), dated when first seen. All ticked so far, not only this period.</p>',
      ),
    );

  // Vaccines: every one recorded, not only this period, as a record the pediatrician can check against theirs.
  const vaccines = log.filter((e): e is EventEntry => isEvent(e) && e.kind === 'vaccine').sort((a, b) => a.at - b.at);
  if (vaccines.length)
    sections.push(
      section(
        'Vaccines',
        vaccines
          .map((v) =>
            fact(
              date(v.at),
              esc(v.name || 'Vaccine'),
              esc([v.lot ? `Lot ${v.lot}` : '', v.note].filter(Boolean).join(' · ')) || undefined,
            ),
          )
          .join('') + '<p class="muted">As recorded in Sprig. All so far, not only this period.</p>',
      ),
    );

  const noted = inRange.filter((e) => e.note.trim()).sort((a, b) => a.at - b.at);
  if (noted.length)
    sections.push(section('Notes', noted.map((e) => fact(when(e.at), esc(e.note), kindName(e))).join('')));

  // Day by day
  const table = `
    <table>
      <thead><tr><th>Day</th><th>Feeds</th><th>Nursing</th><th>Bottles</th><th>Wet</th><th>Dirty</th><th>Sleep</th></tr></thead>
      <tbody>${rows
        .map((r) => {
          const feedsLogged = r.nursing + r.bottles > 0;
          const cell = (logged: boolean, v: string) => `<td>${logged ? v : '<span class="muted">—</span>'}</td>`;
          return `<tr><td>${day(r.day)}</td>${cell(feedsLogged, String(r.nursing + r.bottles))}${cell(r.nursing > 0, duration(r.nursingSec))}${cell(r.bottles > 0, volume(r.bottleML + r.formulaML + r.mixedML))}${cell(r.diapers > 0, String(r.pee))}${cell(r.diapers > 0, String(r.poop))}${cell(r.sleepSec > 0, duration(r.sleepSec))}</tr>`;
        })
        .join('')}</tbody>
    </table>
    <p class="muted">— means nothing of that kind was logged that day, which isn’t the same as none happening.</p>`;
  sections.push(section('Day by day', table));

  const who = baby.name || 'Baby';
  const about = [
    baby.birth !== null && `Born ${date(baby.birth)} (${age(baby.birth, now) ?? ''})`,
    baby.birth !== null &&
      baby.due != null &&
      correctedAge(baby.birth, baby.due, now) !== null &&
      `Due ${date(baby.due)} (${correctedAge(baby.birth, baby.due, now)})`,
    baby.sex && capitalize(baby.sex),
  ]
    .filter(Boolean)
    .join(' · ');

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { font-family: -apple-system, 'Helvetica Neue', Roboto, sans-serif; color: ${light.ink}; font-size: 11pt; margin: ${SPACE.end}px; }
  h1 { font-size: 20pt; margin: 0 0 ${SPACE.part}px; }
  h2 { font-size: 13pt; margin: ${SPACE.apart}px 0 ${SPACE.near}px; padding-top: ${SPACE.inset}px; border-top: 1px solid ${light.hairline}; }
  .muted { color: ${light.secondary}; font-size: 9.5pt; }
  .fact { display: flex; gap: ${SPACE.inset}px; padding: ${SPACE.part}px 0; }
  .fact .label { width: 170px; color: ${light.secondary}; flex-shrink: 0; }
  .fact .value { font-weight: 600; }
  .fact.alert .value { color: ${light.berry}; }
  .fact .note { color: ${light.secondary}; font-weight: 400; }
  table { border-collapse: collapse; width: 100%; font-size: 10pt; }
  th, td { text-align: left; padding: ${SPACE.part}px ${SPACE.near}px; border-bottom: 1px solid ${light.hairline}; font-variant-numeric: tabular-nums; }
  th { color: ${light.secondary}; font-weight: 500; }
</style></head><body>
  <h1>${esc(who)}</h1>
  <p class="muted">${esc(about)}${about ? '<br>' : ''}Logged in Sprig · ${date(start)} to ${date(end - 1)} (${plural(days, 'day')}) · made ${date(now)}</p>
  ${sections.join('\n')}
</body></html>`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function fact(label: string, value: string, note?: string, alert?: boolean) {
  return `<div class="fact${alert ? ' alert' : ''}"><div class="label">${label}</div><div class="value">${value}${note ? ` <span class="note">· ${note}</span>` : ''}</div></div>`;
}

const section = (title: string, body: string) => `<h2>${title}</h2>${body}`;

function kindName(e: Entry) {
  if (e.kind === 'feed') return 'Nursing';
  if (e.kind === 'diaper') return 'Diaper';
  if (e.kind === 'sleep') return sleepName(e);
  return KIND_TITLES[e.kind];
}
