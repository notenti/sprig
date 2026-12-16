// The household's pediatrician: a name (or practice) and a phone number, two store values shared by both phones and
// kept in the Sprig file. Doctor shows them with a Call button; `src/app/pediatrician.tsx` sets them.
import { useSyncExternalStore } from 'react';
import { VALUES } from './schema';
import { store } from './store';

export type DoctorDetails = { name: string; phone: string };

const text = (id: string) => {
  const v = store.getValue(id);
  return typeof v === 'string' ? v.trim() : '';
};

let cache: DoctorDetails | undefined;
const read = () => {
  const next = { name: text(VALUES.doctorName), phone: text(VALUES.doctorPhone) };
  if (!cache || cache.name !== next.name || cache.phone !== next.phone) cache = next;
  return cache;
};

const subscribe = (listener: () => void) => {
  const id = store.addValuesListener(listener);
  return () => void store.delListener(id);
};

export const doctorDetails = read;
export const useDoctor = () => useSyncExternalStore(subscribe, read);

/** The number as a `tel:` link: digits and a leading +, so "(555) 123-4567 ext 2" still dials. Null without digits. */
export function telURL(phone: string): string | null {
  const digits = phone.replace(/(ext|x).*$/i, '').replace(/[^\d+]/g, '');
  return /\d{3,}/.test(digits) ? `tel:${digits}` : null;
}
