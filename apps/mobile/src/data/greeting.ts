// Today's greeting: what the title says for a moment when Today opens at a new part of the day ("Good morning, Mia"),
// the two sleepy working words it rolls through first ("Yawning…", "Stretching…"), and the line under the title on a
// day worth saying something about ("Mia is 16 weeks old today"). Plain functions of the clock and the baby, so the
// words go round in turn with each greeting, so they stay fresh.
// features/today/Greeting.tsx draws it, and keeps which moment it last greeted (one greeting per part of the day).
import Storage from 'expo-sqlite/kv-store';
import { isNightHour } from '../ui/midnight';

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';

/**
 * The part of the day at `now`. Night is Midnight's hours (10 PM to 6 AM unless changed), whether or not the screen
 * dims for them, so "Good morning" waits for the parent's morning; then morning until noon, afternoon until 5 PM,
 * and evening until the night starts.
 */
export function dayPart(now: Date, nightFrom: number, nightTo: number): DayPart {
  if (nightFrom !== nightTo && isNightHour(now, nightFrom, nightTo)) return 'night';
  const h = now.getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

/** Days since 1 Jan 1970 by the phone's calendar: the same number all day, one more tomorrow. */
export function dayNumber(d: Date): number {
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/** Which moment a greeting belongs to: a part of a calendar day. Night after midnight belongs to the day before. */
export function momentKey(now: Date, part: DayPart): string {
  const day = part === 'night' && now.getHours() < 12 ? dayNumber(now) - 1 : dayNumber(now);
  return `${day}:${part}`;
}

// Each greeting is its candidates, longest first: the title shows the first that fits on one line. `{n}` is the
// baby's name; a candidate with it is skipped when the baby has none.
const GREETINGS: Record<DayPart, string[][]> = {
  morning: [
    ['Good morning, {n}', 'Morning, {n}', 'Good morning'],
    ['Rise and shine, {n}', 'Rise and shine'],
    ['Hello, sunshine'],
    ['Morning, {n}', 'Good morning'],
    ['Hi, {n}', 'Hi there'],
    ['Coffee first'],
    ['Hello, {n}', 'Hello there'],
  ],
  afternoon: [
    ['Good afternoon, {n}', 'Afternoon, {n}', 'Good afternoon'],
    ['Hey there, {n}', 'Hey there'],
    ['Afternoon, {n}', 'Good afternoon'],
    ['Hi, {n}', 'Hi there'],
    ['Hello, {n}', 'Hello there'],
  ],
  evening: [
    ['Good evening, {n}', 'Evening, {n}', 'Good evening'],
    ['Hello again, {n}', 'Hello again'],
    ['Evening, {n}', 'Good evening'],
    ['Hey, {n}', 'Hey there'],
    ['Welcome back, {n}', 'Welcome back'],
  ],
  night: [['Night shift'], ['Hello, night owl'], ['Small hours'], ['Quiet hours']],
};

// What the title rolls through before the greeting lands, in the spirit of a kettle "percolating". None at night.
const WORKING: Record<DayPart, string[]> = {
  morning: ['Yawning', 'Stretching', 'Blinking', 'Brewing', 'Waking up'],
  afternoon: ['Wiggling', 'Babbling', 'Giggling', 'Cooing', 'Kicking'],
  evening: ['Winding down', 'Snuggling', 'Swaddling', 'Splashing', 'Dimming the lights'],
  night: [],
};

const PARTS: DayPart[] = ['morning', 'afternoon', 'evening', 'night'];
const fill = (options: string[], name: string | null) =>
  options.filter((o) => name || !o.includes('{n}')).map((o) => o.replace('{n}', name ?? ''));

/**
 * A greeting's candidates, longest first: the next one in turn each time it greets (`turn` counts the greetings this
 * phone has shown), so it's never the same twice running.
 */
export function greeting(part: DayPart, turn: number, name: string | null, birthday = false): string[] {
  if (birthday) return fill(['Happy birthday, {n}', 'Happy birthday'], name);
  const pool = GREETINGS[part];
  const from = turn + PARTS.indexOf(part);
  for (let i = 0; i < pool.length; i++) {
    const got = fill(pool[(from + i) % pool.length], name);
    if (got.length) return got;
  }
  return ['Today'];
}

/** The two working words for a greeting, each with its ellipsis; none at night. The next pair in turn each time. */
export function workingWords(part: DayPart, turn: number): string[] {
  const pool = WORKING[part];
  if (pool.length < 2) return [];
  const a = (turn * 2 + PARTS.indexOf(part)) % pool.length;
  return [pool[a], pool[(a + 1) % pool.length]].map((w) => `${w}…`);
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/**
 * What's worth saying about the baby today, or null on an ordinary day: a birthday ("1 year old today"), a month
 * (to two years), a week (to twelve), 100 days, or the day they were born. Counted in calendar days on this phone.
 */
export function dayLine(
  birth: number | null,
  now: Date,
  name: string | null,
  /** Twins or more, named together: "are", "were". */
  many = false,
): { line: string; birthday: boolean } | null {
  if (birth == null) return null;
  const b = new Date(birth);
  const days = dayNumber(now) - dayNumber(b);
  if (days < 0) return null;
  const say = (what: string) =>
    name ? `${name} ${many ? 'are' : 'is'} ${what} today` : `${what[0].toUpperCase()}${what.slice(1)} today`;
  if (days === 0) return { line: name ? `${name} ${many ? 'were' : 'was'} born today` : 'Born today', birthday: false };
  // A month birthday is the same day of the month, or the month's last day for a baby born on a later one.
  const months = (now.getFullYear() - b.getFullYear()) * 12 + now.getMonth() - b.getMonth();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const onDay = now.getDate() === Math.min(b.getDate(), lastDay);
  if (onDay && months > 0 && months % 12 === 0)
    return { line: say(`${plural(months / 12, 'year')} old`), birthday: true };
  if (onDay && months > 0 && months < 24) return { line: say(`${plural(months, 'month')} old`), birthday: false };
  if (days === 100) return { line: say('100 days old'), birthday: false };
  if (days % 7 === 0 && days / 7 <= 12) return { line: say(`${plural(days / 7, 'week')} old`), birthday: false };
  return null;
}

// The moment this phone last greeted, so each part of the day greets once (expo-sqlite's key-value store).
const KEY = 'sprig.greeted';
export const lastGreeted = (): string | null => Storage.getItemSync(KEY);
/** How many greetings this phone has shown: the next words in turn come from it. */
export const greetings = (): number => Number(Storage.getItemSync(`${KEY}.count`) ?? 0) || 0;
export function setGreeted(moment: string) {
  Storage.setItemSync(KEY, moment);
  Storage.setItemSync(`${KEY}.count`, String(greetings() + 1));
}

// Debug builds (sprig://dev?do=greet): greet again now, as a given part of the day if one is named.
let debug: { part: DayPart | null; n: number } = { part: null, n: 0 };
export function greetAgain(part: DayPart | null) {
  debug = { part, n: debug.n + 1 };
  Storage.removeItemSync(KEY);
}
export const debugGreeting = () => debug;
