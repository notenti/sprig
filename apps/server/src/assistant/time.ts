// Clock arithmetic for an assistant's answers, in a time zone the Worker doesn't share: the household's own. Times go
// out as ISO 8601 with that zone's offset, days as yyyy-mm-dd on its calendar.

const formats = new Map<string, Intl.DateTimeFormat>();
function format(zone: string): Intl.DateTimeFormat {
  let f = formats.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
    });
    formats.set(zone, f);
  }
  return f;
}

/** Whether the runtime knows this IANA zone ("America/New_York"). */
export function isTimeZone(zone: string): boolean {
  try {
    format(zone);
    return true;
  } catch {
    return false;
  }
}

type Parts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: string;
};

function partsOf(t: number, zone: string): Parts {
  const parts: Record<string, string> = {};
  for (const p of format(zone).formatToParts(new Date(t))) parts[p.type] = p.value;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
    weekday: parts.weekday ?? '',
  };
}

/** The zone's offset from UTC at `t`, in ms (east positive). */
export function offsetAt(t: number, zone: string): number {
  const p = partsOf(t, zone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(t / 1000) * 1000;
}

const pad = (n: number, width = 2) => String(Math.abs(n)).padStart(width, '0');

/** "2026-12-17T18:05:00-05:00". */
export function isoIn(t: number, zone: string): string {
  const p = partsOf(t, zone);
  const offset = Math.round(offsetAt(t, zone) / 60_000);
  const sign = offset < 0 ? '-' : '+';
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
}

/** The calendar day `t` falls on in the zone: "2026-12-17". */
export function dayIn(t: number, zone: string): string {
  const p = partsOf(t, zone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** The weekday's short name in the zone: "Thu". */
export const weekdayIn = (t: number, zone: string) => partsOf(t, zone).weekday;

/** The instant a calendar day ("2026-12-17") starts in the zone: its local midnight (or the first moment after it). */
export function startOfDayIn(day: string, zone: string): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const utcMidnight = Date.UTC(y, m - 1, d);
  let t = utcMidnight - offsetAt(utcMidnight, zone);
  // Once more at the first guess: the offset there can differ from the one at UTC midnight (a DST change between).
  t = utcMidnight - offsetAt(t, zone);
  return t;
}

/** The day after ("2026-12-31" -> "2027-01-01"). */
export function nextDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}

export const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/** "2h 40m", "5m", "3d 4h": how long, for people. Under a minute is "under a minute". */
export function span(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  if (minutes < 1) return 'under a minute';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return hours ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return mins ? `${hours}h ${mins}m` : `${hours}h`;
  return `${mins}m`;
}

export const ago = (t: number, now: number) => (t > now ? `in ${span(t - now)}` : `${span(now - t)} ago`);
