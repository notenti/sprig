// Times and lengths as Sprig writes them.
import { getCalendars, getLocales } from 'expo-localization';
import { getSettings } from './settings';

/**
 * 24-hour times? An explicit choice wins; Automatic follows the phone's own 24-hour switch, which the JS locale
 * alone doesn't carry (an en-US phone with 24-hour time on still formats 12-hour).
 */
export function uses24Hour(): boolean {
  const format = getSettings().timeFormat;
  if (format !== 'automatic') return format === '24h';
  return getCalendars()[0]?.uses24hourClock ?? false;
}

/** Hour and minute, in the 12- or 24-hour clock this phone shows. Every clock time goes through this. */
export const clockOptions = (): Intl.DateTimeFormatOptions =>
  uses24Hour()
    ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
    : { hour: 'numeric', minute: '2-digit', hourCycle: 'h12' };

/**
 * A time typed on the number pad ("435", "4:35", "1635", "7"), put on the clock near `value`: on its day or the day
 * before, and on a 12-hour clock the morning or the afternoon, whichever is closest to `value` without going past
 * `max` or before `min`. Null when it isn't a time.
 */
export function typedTime(text: string, value: number, max: number, min = -Infinity): number | null {
  const digits = text.replace(/\D/g, '');
  if (!digits || digits.length > 4) return null;
  const h = Number(digits.length <= 2 ? digits : digits.slice(0, -2));
  const m = digits.length <= 2 ? 0 : Number(digits.slice(-2));
  if (h > 23 || m > 59) return null;
  // "4" on a 12-hour clock could be 4 AM or 4 PM; "16" or "0" can only be one.
  const hours = !uses24Hour() && h >= 1 && h <= 12 ? [h % 12, (h % 12) + 12] : [h];
  let best: number | null = null;
  for (const back of [0, 1]) {
    for (const hour of hours) {
      const d = new Date(value);
      d.setDate(d.getDate() - back);
      d.setHours(hour, m, 0, 0);
      const t = d.getTime();
      if (t > max || t < min) continue;
      if (best === null || Math.abs(t - value) < Math.abs(best - value)) best = t;
    }
  }
  return best;
}

/** "45m", "1h 5m", "2h", "40s"; past a day "1d 6h", and from two days whole days, "3d", like `since`. */
export function duration(seconds: number) {
  const total = Math.max(0, Math.round(seconds));
  const d = Math.floor(total / 86_400);
  if (d >= 2) return `${d}d`;
  if (d === 1) {
    const rest = Math.floor((total % 86_400) / 3600);
    return rest > 0 ? `1d ${rest}h` : '1d';
  }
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

/**
 * For the iPhone's own time picker, which takes no 12/24-hour flag: the phone's locale with the hour cycle chosen,
 * or undefined (the phone's own) on Automatic.
 */
export function clockLocale(): string | undefined {
  const format = getSettings().timeFormat;
  if (format === 'automatic') return undefined;
  const tag = (getLocales()[0]?.languageTag ?? 'en-US').replace(/-/g, '_');
  return `${tag}@hours=${format === '24h' ? 'h23' : 'h12'}`;
}

/** "2:15 PM" or "14:15", in the phone's locale. */
export const time = (at: number) => new Date(at).toLocaleTimeString([], clockOptions());

/** Two times as a span, the day period once when both share it: "2:49–3:05 PM", "11:40 AM–12:10 PM", "14:49–15:05". */
export function timeSpan(from: number, to: number) {
  const a = time(from);
  const b = time(to);
  const period = (t: string) => /\d(\s+\D+)$/u.exec(t)?.[1];
  const shared = period(a);
  return shared && shared === period(b) ? `${a.slice(0, -shared.length)}–${b}` : `${a}–${b}`;
}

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

/** "Mar 4, 2:15 PM" or "Mar 4, 14:15" */
export const dateTime = (at: number) =>
  new Date(at).toLocaleString([], { month: 'short', day: 'numeric', ...clockOptions() });

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * A baby born early's corrected age, counted from the due date in the same steps as `age`: "6 weeks corrected". Null
 * without a due date, when it's no later than the birth, before the due date has come ("Due in 3 weeks" instead), and
 * from two years corrected on.
 */
export function correctedAge(birth: number | null, due: number | null, now = Date.now()): string | null {
  if (birth == null || due == null || due <= birth) return null;
  if (now < due) {
    const days = Math.ceil((due - now) / 86_400_000);
    if (days < 14) return days === 1 ? 'Due tomorrow' : `Due in ${days} days`;
    return `Due in ${Math.floor(days / 7)} weeks`;
  }
  const corrected = age(due, now);
  if (corrected === null || / years? old$/.test(corrected)) return null;
  return corrected.replace(/ old$/, ' corrected');
}

/** "5 days old", "7 weeks old", "4 months old": days for two weeks, weeks to three months. */
export function age(birth: number, now = Date.now()) {
  const days = Math.floor((now - birth) / 86_400_000);
  if (days < 0) return null;
  if (days < 14) return days === 1 ? '1 day old' : `${days} days old`;
  const b = new Date(birth),
    n = new Date(now);
  const months =
    (n.getFullYear() - b.getFullYear()) * 12 + n.getMonth() - b.getMonth() - (n.getDate() < b.getDate() ? 1 : 0);
  if (months < 3) return `${Math.floor(days / 7)} weeks old`;
  if (months < 24) return `${months} months old`;
  const years = Math.floor(months / 12);
  return years === 1 ? '1 year old' : `${years} years old`;
}
