// How entries read in rows and captions. Port of Event.title / detail / summary in Events.swift.
import { ago, capitalize, duration } from './format';
import {
  diaperKind,
  diaperTitle,
  elapsed,
  eventIsRunning,
  isFever,
  isPaused,
  pumpedML,
  runs,
  sideName,
  totalSeconds,
} from './model';
import type { BottleContents, DiaperEntry, Entry, EventEntry, EventKind, FeedEntry, TemperatureMethod } from './schema';
import { length, temperature, volume, weight } from './units';

export const KIND_TITLES: Record<EventKind, string> = {
  bottle: 'Bottle',
  pump: 'Pumping',
  medicine: 'Medicine',
  temperature: 'Temperature',
  growth: 'Growth',
  tummyTime: 'Tummy time',
  bath: 'Bath',
};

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
      return e.weightKG !== null ? weight(e.weightKG) : 'Growth';
    case 'tummyTime':
      return eventIsRunning(e) ? 'Tummy time, running' : `Tummy time, ${duration(elapsed(e, now))}`;
    case 'bath':
      return 'Bath';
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
      if (e.lengthCM !== null) parts.push(`Length ${length(e.lengthCM)}`);
      if (e.headCM !== null) parts.push(`Head ${length(e.headCM)}`);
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
      return `${e.weightKG !== null ? weight(e.weightKG) : 'Measured'} · ${when}`;
    case 'tummyTime':
      return `${duration(elapsed(e, now))} · ${when}`;
    case 'bath':
      return capitalize(when);
  }
}

export function feedTitle(f: FeedEntry, now = Date.now()) {
  if (f.endAt === null) return isPaused(f) ? 'Nursing, paused' : 'Nursing, running';
  return `Nursed ${duration(totalSeconds(f, now))}`;
}

export function feedDetail(f: FeedEntry, now = Date.now()) {
  const parts = runs(f, now).map((r) => `${sideName(r.side)} ${duration(r.seconds)}`);
  return withNote(parts.length ? [parts.join(', then ')] : [], f.note);
}

export function diaperDetail(d: DiaperEntry) {
  const parts: string[] = [];
  if (d.poopColor) parts.push(capitalize(d.poopColor));
  if (d.poopConsistency) parts.push(capitalize(d.poopConsistency));
  return withNote(parts, d.note);
}

export function entryTitle(e: Entry, now = Date.now()) {
  if (e.kind === 'feed') return feedTitle(e, now);
  if (e.kind === 'diaper') return diaperTitle(diaperKind(e));
  return eventTitle(e, now);
}

export function entryDetail(e: Entry, now = Date.now()) {
  if (e.kind === 'feed') return feedDetail(e, now);
  if (e.kind === 'diaper') return diaperDetail(e);
  return eventDetail(e);
}
