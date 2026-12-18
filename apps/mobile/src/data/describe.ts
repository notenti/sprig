// How entries read in rows and captions. Port of Event.title / detail / summary in Events.swift.
import { ago, capitalize, duration } from './format';
import {
  diaperKind,
  diaperTitle,
  elapsed,
  eventIsRunning,
  isFever,
  feedingLabel,
  pumpedML,
  runs,
  sideName,
  sideSeconds,
  totalSeconds,
} from './model';
import type {
  BottleContents,
  DiaperEntry,
  Entry,
  EventEntry,
  EventKind,
  FeedEntry,
  PottyOutcome,
  SleepMoment,
  SleepMomentKind,
  SleepPlace,
  SleepQuality,
  SolidsAmount,
  SolidsReaction,
  TemperatureMethod,
} from './schema';
import { isNight } from './sleep';
import { length, temperature, volume, weight } from './units';

export const KIND_TITLES: Record<EventKind, string> = {
  bottle: 'Bottle',
  pump: 'Pumping',
  medicine: 'Medicine',
  temperature: 'Temperature',
  growth: 'Growth',
  tummyTime: 'Tummy time',
  bath: 'Bath',
  sleep: 'Sleep',
  solids: 'Solids',
  potty: 'Potty',
  question: 'Ask the doctor',
  vaccine: 'Vaccine',
  other: 'Something else',
};

export const placeTitle = (p: SleepPlace) => capitalize(p);
export const QUALITY_TITLES: Record<SleepQuality, string> = {
  settled: 'Settled',
  fussy: 'Fussy',
  wokeOften: 'Woke a lot',
};
export const MOMENT_TITLES: Record<SleepMomentKind, string> = {
  held: 'Held',
  soothed: 'Soothed',
  awake: 'Awake',
};
/** How long a moment of a sleep took, in seconds: 0 for one with no end. */
export const momentSeconds = (m: SleepMoment) => (m.end === null ? 0 : Math.max(0, (m.end - m.start) / 1000));
/**
 * A sleep's moments in a few words, one part per kind, in the order they first happened: "Held 10m", "Awake 2× 25m".
 * Empty for none.
 */
export function momentParts(moments: readonly SleepMoment[]): string[] {
  const kinds = [...new Set(moments.map((m) => m.what))];
  return kinds.map((what) => {
    const these = moments.filter((m) => m.what === what);
    const seconds = these.reduce((sum, m) => sum + momentSeconds(m), 0);
    const times = these.length > 1 ? ` ${these.length}×` : '';
    return `${MOMENT_TITLES[what]}${times}${seconds >= 60 ? ` ${duration(seconds)}` : ''}`;
  });
}

export const SOLIDS_AMOUNT_TITLES: Record<SolidsAmount, string> = {
  taste: 'A taste',
  some: 'Some',
  lots: 'Lots',
};
export const REACTION_TITLES: Record<SolidsReaction, string> = {
  liked: 'Liked it',
  okay: 'Okay',
  disliked: 'Didn’t like it',
};
export const OUTCOME_TITLES: Record<PottyOutcome, string> = {
  potty: 'In the potty',
  accident: 'Accident',
};

/** "Nap" by day, "Night sleep" from 7 pm to 6 am. */
export const sleepName = (e: EventEntry) => (isNight(e.at) ? 'Night sleep' : 'Nap');

/** What a potty try produced: "Pee", "Poop", "Pee + poop" or "Nothing". */
export const pottyWhat = (e: { pee: boolean; poop: boolean }) =>
  e.pee && e.poop ? 'Pee + poop' : e.pee ? 'Pee' : e.poop ? 'Poop' : 'Nothing';

export const contentsTitle = (c: BottleContents) => (c === 'breastMilk' ? 'Breast milk' : 'Formula');
export const methodTitle = (m: TemperatureMethod) => capitalize(m);
export const DIAPER_AMOUNTS = ['Small', 'Medium', 'Large'];

export function eventTitle(e: EventEntry, now = Date.now()) {
  switch (e.kind) {
    case 'bottle':
      return eventIsRunning(e) ? 'Bottle, running' : e.amountML !== null ? `Bottle, ${volume(e.amountML)}` : 'Bottle';
    case 'pump':
      return `Pumped ${volume(pumpedML(e))}`;
    case 'medicine':
      return e.name || 'Medicine';
    case 'temperature':
      return e.temperatureC !== null ? temperature(e.temperatureC) : 'Temperature';
    case 'growth':
      return e.weightKG !== null ? weight(e.weightKG) : e.wellVisit ? 'Well visit' : 'Growth';
    case 'tummyTime':
      return eventIsRunning(e) ? 'Tummy time, running' : `Tummy time, ${duration(elapsed(e, now))}`;
    case 'bath':
      return 'Bath';
    case 'sleep':
      return eventIsRunning(e) ? 'Asleep' : `${sleepName(e)}, ${duration(elapsed(e, now))}`;
    case 'solids':
      return e.foods || 'Solids';
    case 'potty':
      return e.outcome === 'accident'
        ? `Accident, ${pottyWhat(e).toLowerCase()}`
        : `Potty, ${pottyWhat(e).toLowerCase()}`;
    case 'question':
      return e.text || 'Ask the doctor';
    case 'vaccine':
      return e.name || 'Vaccine';
    case 'other':
      return e.name || 'Something else';
  }
}

const withNote = (parts: string[], note: string) => {
  let text = parts.join(' · ');
  if (note) text += text ? ` — ${note}` : note;
  return text || null;
};

export function eventDetail(e: EventEntry): string | null {
  const parts: string[] = [];
  switch (e.kind) {
    case 'bottle':
      if (e.contents) parts.push(contentsTitle(e.contents));
      if (!eventIsRunning(e) && e.durationSeconds) parts.push(duration(e.durationSeconds));
      break;
    case 'pump':
      if (e.leftML) parts.push(`L ${volume(e.leftML)}`);
      if (e.rightML) parts.push(`R ${volume(e.rightML)}`);
      if (e.durationSeconds) parts.push(duration(e.durationSeconds));
      break;
    case 'medicine':
      if (e.dose) parts.push(e.dose);
      break;
    case 'temperature':
      if (isFever(e)) parts.push('Fever');
      if (e.method) parts.push(methodTitle(e.method));
      break;
    case 'growth':
      if (e.wellVisit && e.weightKG !== null) parts.push('Well visit');
      if (e.lengthCM !== null) parts.push(`Length ${length(e.lengthCM)}`);
      if (e.headCM !== null) parts.push(`Head ${length(e.headCM)}`);
      break;
    case 'sleep':
      if (e.place) parts.push(placeTitle(e.place));
      if (e.sleepQuality) parts.push(QUALITY_TITLES[e.sleepQuality]);
      parts.push(...momentParts(e.moments));
      break;
    case 'solids':
      if (e.solidsAmount) parts.push(SOLIDS_AMOUNT_TITLES[e.solidsAmount]);
      if (e.reaction) parts.push(REACTION_TITLES[e.reaction]);
      if (e.possibleAllergy) parts.push('Possible reaction');
      break;
    case 'potty':
      if (e.prompted !== null) parts.push(e.prompted ? 'Prompted' : 'Asked to go');
      break;
    case 'question':
      parts.push(e.askedAt !== null ? `Asked ${askedOn(e.askedAt)}` : 'To ask the doctor');
      break;
    case 'vaccine':
      parts.push('Vaccine');
      if (e.lot) parts.push(`Lot ${e.lot}`);
      break;
    case 'other':
      break;
  }
  return withNote(parts, e.note);
}

/** Under a quick-log button: the last value and how long ago. */
export function eventSummary(e: EventEntry, now = Date.now()) {
  const when = ago(e.at, now);
  switch (e.kind) {
    case 'bottle':
      return eventIsRunning(e)
        ? `Running · ${duration(elapsed(e, now))}`
        : `${e.amountML !== null ? volume(e.amountML) : 'Bottle'} · ${when}`;
    case 'pump':
      return `${volume(pumpedML(e))} · ${when}`;
    case 'medicine':
      return `${e.name || 'Given'} · ${when}`;
    case 'temperature':
      return `${e.temperatureC !== null ? temperature(e.temperatureC) : '—'} · ${when}`;
    case 'growth':
      return `${e.weightKG !== null ? weight(e.weightKG) : e.wellVisit ? 'Well visit' : 'Measured'} · ${when}`;
    case 'tummyTime':
      return `${duration(elapsed(e, now))} · ${when}`;
    case 'bath':
      return capitalize(when);
    case 'sleep':
      return eventIsRunning(e)
        ? `Asleep · ${duration(elapsed(e, now))}`
        : `${sleepName(e)} ${duration(elapsed(e, now))} · ${when}`;
    case 'solids':
      return `${e.foods || 'Solids'} · ${when}`;
    case 'potty':
      return `${e.outcome === 'accident' ? 'Accident' : 'Potty'} · ${when}`;
    case 'question':
      return `${e.text || 'Ask the doctor'} · ${when}`;
    case 'vaccine':
      return `${e.name || 'Vaccine'} · ${when}`;
    case 'other':
      return `${e.name || 'Something else'} · ${when}`;
  }
}

/** "Dec 12": the day a question was asked. */
export const askedOn = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });

export function feedTitle(f: FeedEntry, now = Date.now()) {
  if (f.endAt === null) return feedingLabel(f);
  return `Nursed ${duration(totalSeconds(f, now))}`;
}

export function feedDetail(f: FeedEntry, now = Date.now()) {
  const parts = runs(f, now).map((r) => `${sideName(r.side)} ${duration(r.seconds)}`);
  return withNote(parts.length ? [parts.join(', then ')] : [], f.note);
}

/** A feed's time on each side, left first ("Left 1m · Right 12m"), for when a bar shows the order. */
export function feedSidesDetail(f: FeedEntry, now = Date.now()) {
  const parts = (['left', 'right'] as const)
    .map((side) => ({ side, seconds: sideSeconds(f, side, now) }))
    .filter((s) => s.seconds > 0)
    .map((s) => `${sideName(s.side)} ${duration(s.seconds)}`);
  return withNote(parts, f.note);
}

export function diaperDetail(d: DiaperEntry) {
  const parts: string[] = [];
  if (d.poopColor) parts.push(capitalize(d.poopColor));
  if (d.poopConsistency) parts.push(capitalize(d.poopConsistency));
  return withNote(parts, d.note);
}

export function entryTitle(e: Entry, now = Date.now()) {
  if (e.kind === 'feed') return feedTitle(e, now);
  if (e.kind === 'diaper') return diaperKind(e) === 'dry' ? 'Dry diaper' : diaperTitle(diaperKind(e));
  return eventTitle(e, now);
}

export function entryDetail(e: Entry, now = Date.now()) {
  const detail = e.kind === 'feed' ? feedDetail(e, now) : e.kind === 'diaper' ? diaperDetail(e) : eventDetail(e);
  // A caregiver's entry says who logged it. A partner's doesn't: in a shared baby that's most of them.
  if (!e.loggedByName) return detail;
  return detail ? `By ${e.loggedByName} · ${detail}` : `By ${e.loggedByName}`;
}
