// When Sprig is in Midnight. The app (src/ui/theme.tsx), the Android widgets and the iPhone widget
// (targets/widget/Theme.swift, Midnight.isOn) all follow this one rule.
import { nightHours, type NightHours } from '../data/night';
import type { Settings } from '../data/settings';

const DAY = 24 * 60;
const minuteOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** Whether `d` falls in Midnight's hours: from `from` up to `to`, in minutes after midnight, across
 * midnight when `from` is later than `to` (10 PM to 6 AM). The same start and end means never. */
export function isNightHour(d: Date, from: number, to: number): boolean {
  const m = minuteOfDay(d);
  return from <= to ? m >= from && m < to : m >= from || m < to;
}

/** The next start or end of Midnight's hours after `d`, when isNightHour may change. */
export function nextNightChange(d: Date, from: number, to: number): Date {
  const m = minuteOfDay(d);
  const ahead = (b: number) => ((b - m + DAY - 1) % DAY) + 1; // 1…1440 minutes on
  const next = new Date(d);
  next.setSeconds(0, 0);
  next.setMinutes(next.getMinutes() + Math.min(ahead(from), ahead(to)));
  return next;
}

/** Chosen in Settings › Appearance, or during the baby's night (Settings › Baby's night, the household's hours)
 * unless Appearance is Light or Midnight during the night is off. */
export function isMidnight(
  s: Pick<Settings, 'appearance' | 'midnightAtNight'>,
  now: Date,
  night: NightHours = nightHours(),
): boolean {
  return (
    s.appearance === 'midnight' ||
    (s.midnightAtNight && s.appearance !== 'light' && isNightHour(now, night.from, night.until))
  );
}
