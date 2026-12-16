// Time zones. Every time is stored as an instant (ms since 1970), so how long something took, how long ago it was and
// the gaps between feeds are true anywhere. What a zone changes is the clock. A new entry keeps the zone it was logged
// in (`zone`, an IANA name, set once like who logged it), and History, the rhythm, the trends and the rows show it as
// the clock read there: last night's 2:24 AM feed in New York is still 2:24 AM on Dec 20 after landing in Los
// Angeles, not 11:24 PM on Dec 19. An entry without a zone (from before, or from an older build) reads in the phone's.
//
// The trick, used throughout: an entry "on its clock" is a copy with its times moved by the difference between its
// zone and the phone's, so the usual local-time code (startOfDay, time(), getHours) reads its own wall clock. The copy
// is only ever for showing and counting by day: `original` gives back the stored entry, and nothing writes a copy.
import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { author } from './author';
import { time } from './format';
import { useEntries } from './log';
import type { Entry } from './schema';
import { getSettings, updateSettings, useSettings } from './settings';

const MIN = 60_000;
const DAY = 86_400_000;

/** The zone the phone's clock is in now ("America/Los_Angeles"), or null where it can't be told. */
export function hereZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/** The family's home zone (Settings › Display): where entries saved without a zone were logged. */
export const homeZone = (): string | null => getSettings().homeZone ?? hereZone();

/** The zone an entry was logged in: its own, or home for one saved before zones were kept. */
export const zoneOf = (e: Entry): string | null => original(e).zone ?? homeZone();

/**
 * At launch: the first time this phone runs a build that keeps zones, home is where it is now, and that's the zone
 * it has told the parent about.
 */
export function settleZones() {
  const here = hereZone();
  const s = getSettings();
  if (!here || (s.homeZone && s.zoneSeen)) return;
  updateSettings({
    homeZone: s.homeZone ?? here,
    zoneSeen: s.zoneSeen ?? here,
    zoneSince: s.zoneSince ?? Date.now(),
  });
}

/** The cell a new entry is written with: the zone it's logged in, when it can be told. */
export function zoneCells(): { zone: string } | Record<string, never> {
  const zone = hereZone();
  return zone ? { zone } : {};
}

const parts = new Map<string, Intl.DateTimeFormat | null>();
function partsIn(zone: string): Intl.DateTimeFormat | null {
  let f = parts.get(zone);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
      });
    } catch {
      f = null; // A zone this phone doesn't know: its entries read in the phone's zone.
    }
    parts.set(zone, f);
  }
  return f;
}

function exactOffset(zone: string, at: number): number | null {
  const f = partsIn(zone);
  if (!f) return null;
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(new Date(at))) if (x.type !== 'literal') p[x.type] = Number(x.value);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute);
  return Math.round((wall - Math.floor(at / MIN) * MIN) / MIN);
}

// Offsets change twice a year at most: a zone's offset is worked out at the two ends of a UTC day and, when they
// agree, kept for the whole day, so a year of entries costs a few hundred lookups, not one each.
const byDay = new Map<string, number | null>();
/** Minutes east of UTC in `zone` at `at`; null for a zone this phone doesn't know. */
export function offsetIn(zone: string, at: number): number | null {
  const day = Math.floor(at / DAY);
  const key = `${zone} ${day}`;
  let o = byDay.get(key);
  if (o === undefined) {
    const a = exactOffset(zone, day * DAY);
    o = a !== null && a === exactOffset(zone, day * DAY + DAY - 1) ? a : NaN;
    byDay.set(key, o);
  }
  return Number.isNaN(o) ? exactOffset(zone, at) : o;
}

/** Minutes east of UTC on the phone's clock at `at`: exactly what Date's local methods use. */
export const hereOffset = (at: number) => -new Date(at).getTimezoneOffset();

/** How far `zone`'s clock is ahead of the phone's at `at`, in ms: 0 for no zone, the phone's own, or one it can't read. */
export function shiftOf(zone: string | null | undefined, at: number): number {
  if (!zone) return 0;
  const o = offsetIn(zone, at);
  return o === null ? 0 : (o - hereOffset(at)) * MIN;
}

/** A zone's place, for a sentence: "Los Angeles" for America/Los_Angeles, "UTC" for UTC. */
export function zonePlace(zone: string): string {
  const last = zone.split('/').pop() ?? zone;
  return last.startsWith('GMT') || zone.startsWith('Etc/') ? shortZone(zone, Date.now()) : last.replace(/_/g, ' ');
}

const shorts = new Map<string, Intl.DateTimeFormat | null>();
/** A zone's short name at `at`, as the phone writes it beside a time: "EST", "PST", "GMT", "GMT+1". */
export function shortZone(zone: string, at: number): string {
  let f = shorts.get(zone);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        timeZoneName: 'short',
      });
    } catch {
      f = null;
    }
    shorts.set(zone, f);
  }
  return f?.formatToParts(new Date(at)).find((x) => x.type === 'timeZoneName')?.value ?? zone;
}

/** "3 hours", "30 minutes", "5 hours 30 minutes", "1 hour": a difference between two clocks. */
export function hoursApart(ms: number): string {
  const m = Math.round(Math.abs(ms) / MIN);
  const h = Math.floor(m / 60);
  const r = m % 60;
  const hours = h > 0 ? `${h} ${h === 1 ? 'hour' : 'hours'}` : '';
  const mins = r > 0 ? `${r} ${r === 1 ? 'minute' : 'minutes'}` : '';
  return [hours, mins].filter(Boolean).join(' ') || '0 minutes';
}

const originals = new WeakMap<Entry, Entry>();

/** The stored entry behind one on its clock (itself when it was never moved). */
export const original = (e: Entry): Entry => originals.get(e) ?? e;

/** The instant an entry started, whether or not it's on its clock. */
export const instantOf = (e: Entry): number => original(e).at;

/** "8:27 AM", or "11:27 AM EST" for an entry logged on another clock: as it read there, with its short name. */
export function entryTime(e: Entry): string {
  const z = otherZone(e);
  const at = instantOf(e);
  return z ? `${time(at + shiftOf(z, at))} ${shortZone(z, at)}` : time(e.at);
}

/** The zone an entry's clock is shown in, when it isn't the phone's: null for the phone's own clock. */
export function otherZone(e: Entry): string | null {
  const z = zoneOf(e);
  return z && shiftOf(z, instantOf(e)) !== 0 ? z : null;
}

/**
 * The entry as the clock read where it was logged: its times moved by how far that zone is from the phone's. Itself
 * when it has no zone or the same clock, and while it's running (a timer is measured against now).
 */
export function onClock(e: Entry, home = homeZone()): Entry {
  const d = shiftOf(e.zone ?? home, e.at);
  if (d === 0) return e;
  let moved: Entry;
  if (e.kind === 'feed') {
    if (e.endAt === null) return e;
    moved = {
      ...e,
      at: e.at + d,
      endAt: e.endAt + d,
      segments: e.segments.map((s) => ({
        ...s,
        start: s.start + d,
        end: s.end === null ? null : s.end + d,
      })),
    };
  } else if (e.kind === 'diaper') {
    moved = { ...e, at: e.at + d };
  } else {
    // A sleep or tummy time still going has no duration yet: it runs against now, so it stays as it is.
    if ((e.kind === 'sleep' || e.kind === 'tummyTime') && e.durationSeconds === null) return e;
    moved = {
      ...e,
      at: e.at + d,
      askedAt: e.askedAt === null ? null : e.askedAt + d,
    };
  }
  originals.set(moved, e);
  return moved;
}

let cache: { log: readonly Entry[]; key: string; out: Entry[] } | null = null;

/**
 * The newest-first log with every entry on its clock, for what's counted by the day or the hour (History, the rhythm,
 * the trends, the usual bedtime). The same array as long as the log and the phone's zone haven't changed; the log
 * itself when nothing in it was logged on another clock.
 */
export function onClocks(log: readonly Entry[]): Entry[] {
  const home = homeZone();
  const key = `${hereZone()} ${hereOffset(Date.now())} ${home}`;
  if (cache && cache.log === log && cache.key === key) return cache.out;
  let moved = false;
  const out = log.map((e) => {
    const m = onClock(e, home);
    if (m !== e) moved = true;
    return m;
  });
  const sorted = moved ? out.sort((a, b) => b.at - a.at) : (log as Entry[]);
  cache = { log, key, out: sorted };
  return sorted;
}

/** `onClocks` of the log, memoized for a screen. */
export function useOnClocks(log: readonly Entry[]): Entry[] {
  const here = useHereZone();
  const home = useSettings().homeZone;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `here` and `home` are the key: either redraws the clocks.
  return useMemo(() => onClocks(log), [log, here, home]);
}

/** The phone's zone, looked at again each time the app comes to the front (after a flight, say). */
export function useHereZone(): string | null {
  const [here, setHere] = useState(hereZone);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setHere(hereZone()));
    return () => sub.remove();
  }, []);
  return here;
}

/**
 * Where the clocks changed between two entries next to each other (by when they happened): the zone moved to and by
 * how much, plus ahead (forward) or behind. Null when both read the same clock.
 */
export function clockChange(before: Entry, after: Entry): { zone: string; ms: number } | null {
  const a = original(before);
  const b = original(after);
  const za = zoneOf(a);
  const zb = zoneOf(b);
  if (!za || !zb || za === zb) return null;
  const oa = offsetIn(za, b.at);
  const ob = offsetIn(zb, b.at);
  if (oa === null || ob === null || oa === ob) return null;
  return { zone: zb, ms: (ob - oa) * MIN };
}

/** Where "a" clock is against the phone's: "3 hours behind home", "5 hours ahead of you". */
const relation = (ms: number, what: string) => `${hoursApart(ms)} ${ms > 0 ? 'ahead of' : 'behind'} ${what}`;

/**
 * `text` is the note on one line ("You're on Los Angeles time now · 3 hours behind home"); `title` and `detail` are
 * its two halves. `dismiss` (Got it) is there only for a new zone: the baby's clock goes by itself.
 */
export type ZoneNote = {
  key: string;
  title: string;
  detail: string | null;
  text: string;
  dismiss?: () => void;
};

/**
 * What Today says about clocks, if anything (it shows one note at most; whatever draws Today's top line can show it):
 * - the phone is in a new zone since it last said: "You're on Los Angeles time now", "3 hours behind home.", Got it;
 * - otherwise, the newest entry, logged by someone else in the last 12 hours, is on another clock: the baby is
 *   somewhere else, and "8:40 AM there" stops a partner reading their 3 AM as 10 PM. It goes when the clocks agree.
 * A new zone with the same clock (New York to Toronto) passes without a word.
 */
export function zoneNote(log: readonly Entry[], now: number, babyName: string | null): ZoneNote | null {
  const here = hereZone();
  const s = getSettings();
  if (!here) return null;
  if (s.zoneSeen && s.zoneSeen !== here) {
    const seen = s.zoneSeen;
    const dismiss = () => updateSettings({ zoneSeen: here, zoneSince: Date.now() });
    const was = offsetIn(seen, now);
    if (was !== null && was === hereOffset(now)) {
      // The same clock under another name (New York to Toronto): nothing to say. Noted after this render.
      setTimeout(dismiss, 0);
    } else {
      const home = s.homeZone;
      const toHome = home ? shiftOf(home, now) : 0;
      return note(
        `here:${here}`,
        `You're on ${zonePlace(here)} time now`,
        !home || home === here || toHome === 0 ? null : capitalize(relation(-toHome, 'home')),
        dismiss,
      );
    }
  }
  const me = author();
  // The newest entry, even one logged a moment after `now` was last read (it's read once a minute).
  const newest = log[0];
  if (!newest || now - instantOf(newest) > 12 * 3600_000 || instantOf(newest) < (s.zoneSince ?? 0)) return null;
  const o = original(newest);
  const theirs = (o.loggedBy && o.loggedBy !== me) || o.loggedByName;
  if (!theirs || !o.zone) return null;
  const ahead = shiftOf(o.zone, now);
  if (ahead === 0) return null;
  const there = time(now + ahead);
  return note(
    `baby:${o.zone}`,
    `${babyName ?? 'The baby'}'s on ${zonePlace(o.zone)} time`,
    `${there} there, ${relation(ahead, 'you')}`,
  );
}

const note = (key: string, title: string, detail: string | null, dismiss?: () => void): ZoneNote => ({
  key,
  title,
  detail,
  text: detail ? `${title} · ${detail}` : title,
  dismiss,
});

/** Today's note about clocks (`zoneNote`), kept up to date as the log, the settings, the zone and the minute change. */
export function useZoneNote(babyName: string | null): ZoneNote | null {
  const log = useEntries();
  const settings = useSettings();
  const here = useHereZone();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- settings and here are read inside through getSettings and hereZone.
  return useMemo(() => zoneNote(log, now, babyName), [log, settings, here, now, babyName]);
}

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
