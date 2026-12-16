// The household's pediatrician: who they are, how to reach them and where, as store values both phones share and the
// Sprig file keeps. Doctor shows them as a contact card (Call, Directions); `src/app/pediatrician.tsx` sets them.
import { Linking, Platform } from 'react-native';
import { useSyncExternalStore } from 'react';
import { VALUES } from './schema';
import { store } from './store';

export const DOCTOR_FIELDS = ['name', 'practice', 'phone', 'afterHours', 'address', 'website', 'notes'] as const;
export type DoctorField = (typeof DOCTOR_FIELDS)[number];
export type DoctorDetails = Record<DoctorField, string>;

export const DOCTOR_VALUES: Record<DoctorField, string> = {
  name: VALUES.doctorName,
  practice: VALUES.doctorPractice,
  phone: VALUES.doctorPhone,
  afterHours: VALUES.doctorAfterHours,
  address: VALUES.doctorAddress,
  website: VALUES.doctorWebsite,
  notes: VALUES.doctorNotes,
};

const text = (id: string) => {
  const v = store.getValue(id);
  return typeof v === 'string' ? v.trim() : '';
};

let cache: DoctorDetails | undefined;
function read(): DoctorDetails {
  const next = Object.fromEntries(DOCTOR_FIELDS.map((k) => [k, text(DOCTOR_VALUES[k])])) as DoctorDetails;
  if (!cache || DOCTOR_FIELDS.some((k) => cache![k] !== next[k])) cache = next;
  return cache;
}

const subscribe = (listener: () => void) => {
  const id = store.addValuesListener(listener);
  return () => void store.delListener(id);
};

export const doctorDetails = read;
export const useDoctor = () => useSyncExternalStore(subscribe, read);
export const hasDoctor = (d: DoctorDetails) => DOCTOR_FIELDS.some((k) => d[k] !== '');

/** A number to show: as typed, except bare US digits ("5551234567") read as (555) 123-4567. */
export function shownPhone(phone: string): string {
  const m = phone.trim().match(/^\+?1?(\d{3})(\d{3})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : phone;
}

/** A number as a `tel:` link: its digits and a leading +, so "(555) 123-4567 ext 2" still dials. Null without digits. */
export function telURL(phone: string): string | null {
  const digits = phone.replace(/\s*(ext|x)\.?\s*\d*$/i, '').replace(/[^\d+]/g, '');
  return /\d{3,}/.test(digits) ? `tel:${digits}` : null;
}

/** The address in the phone's maps app: Apple Maps on iPhone, the default maps app on Android. */
export function mapsURL(address: string): string | null {
  const q = encodeURIComponent(address.replace(/\s*\n\s*/g, ', ').trim());
  if (!q) return null;
  return Platform.OS === 'ios' ? `maps://?q=${q}` : `geo:0,0?q=${q}`;
}

/** A website as typed ("riversidepeds.com") as a link. */
export function webURL(site: string): string | null {
  const s = site.trim();
  if (!s || /\s/.test(s) || !s.includes('.')) return null;
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

/** Opens a link. A maps link with no maps app to take it (an Android phone without one) opens Google Maps on the web. */
export const open = (url: string | null) => {
  if (!url) return;
  Linking.openURL(url).catch(() => {
    const q = url.match(/[?&]q=([^&]*)/)?.[1];
    if (/^(geo|maps):/.test(url) && q)
      Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`).catch(() => undefined);
  });
};
