// The reminders this phone has turned on, and the household's one-off reminders, as local notifications on this
// phone. After every change to the log (a tap, a widget, a partner's change arriving by sync) the upcoming ones are
// worked out again from the log, so a feed logged on either phone moves the feed reminder on both, and a one-off
// reminder set on either phone goes off on both.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { currentBaby } from '../data/babies';
import { duration, time } from '../data/format';
import { eventIsRunning, feedIsActive, isFeed, isFinishedBottle, runningSegment } from '../data/model';
import type { Entry, EventEntry } from '../data/schema';
import { reminders as oneOffs, type Reminder } from '../data/reminders';
import { getSettings, sleepTargetsOf, type Reminders } from '../data/settings';
import { isNight, nextNap, sleepPlan, typicalDay } from '../data/sleep';
import { activeFeed, lastEvent, runningEvent, startOfDay } from '../data/queries';
import * as Shared from '@sprig/shared';
import { inFreezer, milkBags, type MilkBag } from '../data/milkBags';
import { medicines, scheduleOf, type Medicine } from '../data/medicines';
import { dueDoses, nextDoses } from './medicine';
import { bottleRule, bottleUseBy, FREEZER_BEST_MONTHS, monthsAfter } from '../data/milk';
import { contentsTitle } from '../data/describe';
import { onClocks } from '../data/zone';
import { volume } from '../data/units';

const PREFIX = 'sprig-reminder-';
const MIN = 60_000;

export type Planned = { id: string; at: number; title: string; body: string };

/** The household's things a reminder may be about besides the log: the freezer's bags and the shown baby's medicines. */
export type Extras = { bags: readonly MilkBag[]; medicines: readonly Medicine[] };

/**
 * Android's channel for each kind, so the phone's own notification settings list the same kinds as Settings ›
 * Notifications, and a parent can silence one there and keep the others loud.
 */
const CHANNELS = {
  // Not 'feed': that id is the ongoing notification's (modules/feed-notification), quiet by design.
  'feed-due': 'Feed due',
  medicine: 'Medicine',
  'wind-down': 'Wind-down',
  // The id every reminder shared before each kind had its own: one-offs keep it, and the parent's choices for it.
  reminders: 'Reminders',
  pump: 'Time to pump',
  timers: 'Timer left running',
  bottle: 'Bottle use-by',
  freezer: 'Freezer',
} as const;
export type Channel = keyof typeof CHANNELS;

/** The channel a planned reminder goes out on, by its id. */
export function channelOf(id: string): Channel {
  if (id.startsWith('feed')) return 'feed-due';
  if (id.startsWith('medicine') || id.startsWith('course')) return 'medicine';
  if (id === 'nap' || id === 'bedtime') return 'wind-down';
  if (id.startsWith('pump')) return 'pump';
  if (id.startsWith('running')) return 'timers';
  if (id.startsWith('bottle')) return 'bottle';
  if (id.startsWith('freezer')) return 'freezer';
  return 'reminders';
}

/** When the next feed is due: `minutes` after the last feed started, nursing or bottle (`nightMinutes` after one that
 * started in the household's night, when set). Null with no feed yet or while one runs, bottle included. Today shows it
 * as "Due by", and the feed reminder goes off then. */
export function feedDue(
  log: readonly Entry[],
  feed: Reminders['feed'],
): { at: number; from: number; gap: number } | null {
  if (log.some((e) => (isFeed(e) && feedIsActive(e)) || (e.kind === 'bottle' && eventIsRunning(e)))) return null;
  const last = log.find((e) => isFeed(e) || isFinishedBottle(e));
  if (!last) return null;
  const gap = feed.nightMinutes && isNight(last.at) ? feed.nightMinutes : feed.minutes;
  return { at: last.at + gap * MIN, from: last.at, gap };
}

/** The reminders due after `now`, from the log, this phone's settings and the household's one-off reminders. Pure,
 * so it can be tested and shown. */
export function plannedReminders(
  log: readonly Entry[],
  r: Reminders,
  custom: readonly Reminder[],
  babyName: string,
  now = Date.now(),
  extras: Extras = { bags: [], medicines: [] },
): Planned[] {
  const out: Planned[] = [];
  const who = babyName || 'the baby';
  if (r.feed.on) {
    const due = feedDue(log, r.feed);
    if (due) {
      if (r.feed.lead > 0) {
        out.push({
          id: 'feed-soon',
          at: due.at - r.feed.lead * MIN,
          title: `Feed due by ${time(due.at)}`,
          body: `${duration(r.feed.lead * 60)} to go. Last feed started at ${time(due.from)}.`,
        });
      }
      out.push({
        id: 'feed',
        at: due.at,
        title: r.feed.lead > 0 ? 'Feed due now' : 'Feed',
        body: `${duration(due.gap * 60)} since ${who}’s last feed started, at ${time(due.from)}.`,
      });
    }
  }
  if (r.medicine.on) {
    for (const dose of nextDoses(log)) {
      out.push({
        id: `medicine-${dose.name.toLowerCase()}`,
        at: dose.at,
        title: dose.name,
        body: `The next dose is allowed now.`,
      });
    }
    // On a schedule: each time a dose is due over the next two days, but not one already given (early).
    for (const { medicine, at } of dueDoses(log, now, now + 48 * 60 * MIN)) {
      out.push({
        id: `medicine-${medicine.id}-${at}`,
        at,
        title: medicine.name,
        body: medicine.dose ? `${medicine.dose} is due now.` : 'A dose is due now.',
      });
    }
  }
  if (r.windDown.on) {
    const nap = nextNap(log, now);
    if (nap) {
      out.push({
        id: 'nap',
        at: nap.from - r.windDown.minutes * MIN,
        title: 'Nap soon',
        body: `${who} usually naps after ${duration(nap.shortMin * 60)}–${duration(nap.longMin * 60)} awake: from about ${time(nap.from)}.`,
      });
    }
    const plan = sleepPlan(sleepTargetsOf(getSettings()), typicalDay(onClocks(log), now));
    if (plan) {
      let bed = startOfDay(now) + plan.bedtime * MIN;
      if (bed - r.windDown.minutes * MIN <= now) bed += 24 * 60 * MIN;
      out.push({
        id: 'bedtime',
        at: bed - r.windDown.minutes * MIN,
        title: 'Bedtime soon',
        body: `Bedtime is ${time(bed)}.`,
      });
    }
  }
  // A bottle being fed reminds at its use-by on every phone, with no switch: it's over within the hour or two.
  const bottle = runningBottle(log);
  const useBy = bottle && bottleUseBy(bottle);
  if (bottle?.contents && useBy) {
    out.push({
      id: `bottle-${bottle.id}`,
      at: useBy,
      title: `${contentsTitle(bottle.contents)} bottle past its use-by`,
      body: `Started at ${time(bottle.at)}. ${bottleRule(bottle.contents)}`,
    });
  }
  if (r.oneOff.on)
    for (const c of custom)
      out.push({
        id: `custom-${c.id}`,
        at: c.at,
        title: c.title || 'Reminder',
        body: babyName ? babyName : 'Sprig',
      });
  if (r.pump.on) {
    const last = lastEvent(log as Entry[], 'pump');
    if (last && !eventIsRunning(last))
      out.push({
        id: 'pump',
        at: last.at + r.pump.minutes * MIN,
        title: 'Time to pump',
        body: `${duration(r.pump.minutes * 60)} since the last session started, at ${time(last.at)}.`,
      });
  }
  if (r.leftRunning.on) out.push(...leftRunning(log, who));
  if (r.courseEnd.on) {
    for (const m of extras.medicines) {
      const s = m.finished ? null : scheduleOf(m);
      const end = s && Shared.courseEnd(s);
      if (!end) continue;
      // The morning of the last day, at 8 AM.
      const at = startOfDay(end - 1) + 8 * 60 * MIN;
      out.push({ id: `course-${m.id}`, at, title: `Last day of ${m.name}`, body: 'The course ends today.' });
    }
  }
  if (r.freezer.on) {
    for (const b of inFreezer(extras.bags)) {
      const best = monthsAfter(b.pumpedAt, FREEZER_BEST_MONTHS);
      // The morning before, at 9 AM.
      const at = startOfDay(best) - 24 * 60 * MIN + 9 * 60 * MIN;
      out.push({
        id: `freezer-${b.id}`,
        at,
        title: 'A freezer bag is past its best tomorrow',
        body: `${volume(b.amountML)}, pumped ${new Date(b.pumpedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}. Use it first.`,
      });
    }
  }
  // Whole seconds, as the system keeps them; and not one due in the next moment, which it would refuse.
  return out
    .map((p) => ({ ...p, at: Math.round(p.at / 1000) * 1000 }))
    .filter((p) => p.at > now + 2000)
    .sort((a, b) => a.at - b.at);
}

/** How long before a timer looks forgotten. */
const FEED_LONG = 60 * MIN;
const PAUSED_LONG = 15 * MIN;
const NAP_LONG = 3 * 60 * MIN;
const NIGHT_LONG = 13 * 60 * MIN;
const TUMMY_LONG = 30 * MIN;
const PUMP_LONG = 45 * MIN;

/** A timer that looks forgotten: a feed running an hour or paused a quarter of one, a nap or a night far past any
 *  usual one, tummy time or pumping long past its usual length. Each says once, at that point. */
function leftRunning(log: readonly Entry[], who: string): Planned[] {
  const out: Planned[] = [];
  const feed = activeFeed(log as Entry[]);
  if (feed) {
    const run = runningSegment(feed);
    if (run)
      out.push({
        id: `running-feed-${feed.id}`,
        at: feed.at + FEED_LONG,
        title: 'Still feeding?',
        body: `The feed has run an hour, since ${time(feed.at)}. Done saves it.`,
      });
    else {
      const paused = Math.max(...feed.segments.map((x) => x.end ?? 0));
      if (paused > 0)
        out.push({
          id: `running-paused-${feed.id}-${paused}`,
          at: paused + PAUSED_LONG,
          title: 'Feed paused',
          body: `Paused since ${time(paused)}. Resume it, or Done saves it.`,
        });
    }
  }
  const sleep = runningEvent(log as Entry[], 'sleep');
  if (sleep) {
    const night = sleep.sleepType ? sleep.sleepType === 'night' : isNight(sleep.at);
    out.push({
      id: `running-sleep-${sleep.id}`,
      at: sleep.at + (night ? NIGHT_LONG : NAP_LONG),
      title: `Is ${who} still asleep?`,
      body: `The sleep timer has run since ${time(sleep.at)}. Woke up saves it.`,
    });
  }
  const tummy = runningEvent(log as Entry[], 'tummyTime');
  if (tummy)
    out.push({
      id: `running-tummy-${tummy.id}`,
      at: tummy.at + TUMMY_LONG,
      title: 'Tummy time still running',
      body: `Since ${time(tummy.at)}. Stop saves it.`,
    });
  const pump = runningEvent(log as Entry[], 'pump');
  if (pump)
    out.push({
      id: `running-pump-${pump.id}`,
      at: pump.at + PUMP_LONG,
      title: 'Still pumping?',
      body: `Since ${time(pump.at)}. Done asks how much.`,
    });
  return out;
}

let permission: boolean | null = null;

/** Asks once, when a reminder is turned on. */
export async function askForReminders(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return (permission = true);
  if (!current.canAskAgain) return (permission = false);
  const asked = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return (permission = asked.granted);
}

let channelsMade = false;
async function channels() {
  if (Platform.OS !== 'android' || channelsMade) return;
  for (const [id, name] of Object.entries(CHANNELS))
    await Notifications.setNotificationChannelAsync(id, { name, importance: AndroidImportance.HIGH });
  channelsMade = true;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const runningBottle = (log: readonly Entry[]) =>
  log.find((e): e is EventEntry => e.kind === 'bottle' && eventIsRunning(e));

let running: Promise<void> = Promise.resolve();

/** Replaces this phone's scheduled reminders with the ones due now. Safe to call after every change. */
export function syncReminders(log: readonly Entry[]) {
  running = running.then(() => sync(log)).catch(() => undefined);
  return running;
}

/** The freezer's bags and the shown baby's medicines, as the reminders need them. */
export const extras = (): Extras => ({ bags: milkBags(), medicines: medicines() });

async function sync(log: readonly Entry[]) {
  const r = getSettings().reminders;
  const custom = oneOffs();
  const now = Date.now();
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const ours = scheduled.filter((n) => n.identifier.startsWith(PREFIX));
  const planned = plannedReminders(log, r, custom, currentBaby().name, now, extras());
  if (planned.length === 0) {
    await Promise.all(ours.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
    return;
  }
  if (permission === null) permission = (await Notifications.getPermissionsAsync()).granted;
  if (!permission) return;
  await channels();
  const wanted = new Map(planned.map((p) => [PREFIX + p.id, p]));
  // Leave ones that haven't changed, so a sync doesn't reshuffle them.
  for (const n of ours) {
    const p = wanted.get(n.identifier);
    // The time is read back from the content: iOS reports a date trigger as an interval from when it was set.
    const at = (n.content.data as { at?: unknown } | null)?.at;
    if (p && at === p.at && n.content.body === p.body) wanted.delete(n.identifier);
    else await Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => undefined);
  }
  for (const [identifier, p] of wanted) {
    // One that fails doesn't keep the rest from being set.
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title: p.title, body: p.body, sound: true, data: { at: p.at } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: p.at,
        channelId: channelOf(p.id),
      },
    }).catch((error) => {
      if (__DEV__) console.warn('Reminder not scheduled', identifier, error);
    });
  }
}
