// Times and lengths as Sprig writes them.

/** "45m", "1h 5m", "2h", "40s" */
export function duration(seconds: number) {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return `${m}m`;
  return total > 0 ? `${total}s` : '0m';
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "4:05", "1:02:09" */
export function clock(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/**
 * "just now", "25m ago", "1h 20m ago", "1d 6h ago", "3 days ago", "—". Past a day minutes stop mattering, so it's days
 * and hours; from two days on, whole days.
 */
export function ago(at: number | null | undefined, now = Date.now()) {
  if (at == null) return '—';
  const s = (now - at) / 1000;
  if (s < 60) return 'just now';
  const total = Math.floor(s / 60);
  const d = Math.floor(total / 1440);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (d >= 2) return `${d} days ago`;
  if (d === 1) return h % 24 === 0 ? '1d ago' : `1d ${h % 24}h ago`;
  if (h === 0) return `${m}m ago`;
  return m === 0 ? `${h}h ago` : `${h}h ${m}m ago`;
}

/** Elapsed time without "ago", for labelled columns: "just now", "25m", "1h 20m", "1d 6h", "3d". */
export function since(at: number | null | undefined, now = Date.now()) {
  if (at != null && now - at >= 2 * 86_400_000) return `${Math.floor((now - at) / 86_400_000)}d`;
  const text = ago(at, now);
  return text.endsWith(' ago') ? text.slice(0, -4) : text;
}

/** A since figure that reads before "since feed" (Today's strip, the widgets): "0m" for the first minute, not "just now". */
export const sinceFigure = (at: number, now = Date.now()) => (now - at < 60_000 ? '0m' : since(at, now));

/** "2:15 PM" in the phone's locale. */
export const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** A time with its day when that isn't today: "2:15 PM", "2:15 PM tomorrow", "2:15 PM yesterday", "Mar 4, 2:15 PM". */
export function timeOnDay(at: number, now = Date.now()) {
  const day = (t: number) => {
    const d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const days = Math.round((day(at) - day(now)) / 86_400_000);
  if (days === 0) return time(at);
  if (days === 1) return `${time(at)} tomorrow`;
  if (days === -1) return `${time(at)} yesterday`;
  return dateTime(at);
}

/** "Today", "Yesterday", or "Tuesday, March 4". */
export function dayTitle(day: number, now = Date.now()) {
  const today = new Date(now);
  const d = new Date(day);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, today)) return 'Today';
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (sameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

/** "Mar 4, 2:15 PM" */
export const dateTime = (at: number) =>
  new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "5 days old", "7 weeks old", "4 months old": days for two weeks, weeks to three months. */
export function age(birth: number, now = Date.now()) {
  const days = Math.floor((now - birth) / 86_400_000);
  if (days < 0) return null;
  if (days < 14) return days === 1 ? '1 day old' : `${days} days old`;
  const b = new Date(birth), n = new Date(now);
  const months = (n.getFullYear() - b.getFullYear()) * 12 + n.getMonth() - b.getMonth() - (n.getDate() < b.getDate() ? 1 : 0);
  if (months < 3) return `${Math.floor(days / 7)} weeks old`;
  if (months < 24) return `${months} months old`;
  const years = Math.floor(months / 12);
  return years === 1 ? '1 year old' : `${years} years old`;
}
