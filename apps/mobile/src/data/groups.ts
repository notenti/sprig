// The groups every kind of entry belongs to. One table, so the Log's chips, the + menu and
// anything else that sorts kinds agree. Growth is logged under Health; the Baby page charts it.
import type { Entry, EntryKind } from './schema';

export type Group = 'feeds' | 'diapers' | 'sleep' | 'care' | 'health';

export const GROUPS: readonly { id: Group; title: string }[] = [
  { id: 'feeds', title: 'Feeds' },
  { id: 'diapers', title: 'Diapers' },
  { id: 'sleep', title: 'Sleep' },
  { id: 'care', title: 'Care' },
  { id: 'health', title: 'Health' },
];

/** Every kind, in group order. A `Record` so a new kind can't be left out. */
export const GROUP_OF: Record<EntryKind, Group> = {
  feed: 'feeds',
  bottle: 'feeds',
  pump: 'feeds',
  solids: 'feeds',
  diaper: 'diapers',
  potty: 'diapers',
  sleep: 'sleep',
  tummyTime: 'care',
  bath: 'care',
  other: 'care',
  medicine: 'health',
  temperature: 'health',
  symptom: 'health',
  growth: 'health',
  question: 'health',
  vaccine: 'health',
};

export const KIND_ORDER = Object.keys(GROUP_OF) as EntryKind[];

export const inGroup = (e: Entry, group: Group | null) => group === null || GROUP_OF[e.kind] === group;
