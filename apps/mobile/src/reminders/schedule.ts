// The reminders this phone has turned on, and the household's one-off reminders, as local notifications on this
// phone. After every change to the log (a tap, a widget, a partner's change arriving by sync) the upcoming ones are
// worked out again from the log, so a feed logged on either phone moves the feed reminder on both, and a one-off
// reminder set on either phone goes off on both.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { currentBaby } from '../data/babies';
import { duration, time } from '../data/format';
import { eventIsRunning, feedIsActive, isFeed, isFinishedBottle } from '../data/model';
import type { Entry, EventEntry } from '../data/schema';
import { reminders as oneOffs, type Reminder } from '../data/reminders';
import { getSettings, sleepTargetsOf, type Reminders } from '../data/settings';
import { isNight, nextNap, sleepPlan, typicalDay } from '../data/sleep';
import { startOfDay } from '../data/queries';
import { dueDoses, nextDoses } from './medicine';
import { bottleRule, bottleUseBy } from '../data/milk';
import { contentsTitle } from '../data/describe';
import { onClocks } from '../data/zone';

const PREFIX = 'sprig-reminder-';
const CHANNEL = 'reminders';
const MIN = 60_000;

export type Planned = { id: string; at: number; title: string; body: string };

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
  // Whole seconds, as the system keeps them; and not one due in the next moment, which it would refuse.
  return out
    .map((p) => ({ ...p, at: Math.round(p.at / 1000) * 1000 }))
    .filter((p) => p.at > now + 2000)
    .sort((a, b) => a.at - b.at);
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

let channelMade = false;
async function channel() {
  if (Platform.OS !== 'android' || channelMade) return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Reminders',
    importance: AndroidImportance.HIGH,
  });
  channelMade = true;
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

const anyOn = (r: Reminders, custom: readonly Reminder[], log: readonly Entry[], now: number) =>
  r.feed.on ||
  r.medicine.on ||
  r.windDown.on ||
  (r.oneOff.on && custom.some((c) => c.at > now)) ||
  !!runningBottle(log);
let running: Promise<void> = Promise.resolve();

/** Replaces this phone's scheduled reminders with the ones due now. Safe to call after every change. */
export function syncReminders(log: readonly Entry[]) {
  running = running.then(() => sync(log)).catch(() => undefined);
  return running;
}

async function sync(log: readonly Entry[]) {
  const r = getSettings().reminders;
  const custom = oneOffs();
  const now = Date.now();
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const ours = scheduled.filter((n) => n.identifier.startsWith(PREFIX));
  if (!anyOn(r, custom, log, now)) {
    await Promise.all(ours.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
    return;
  }
  if (permission === null) permission = (await Notifications.getPermissionsAsync()).granted;
  if (!permission) return;
  await channel();
  const planned = plannedReminders(log, getSettings().reminders, oneOffs(), currentBaby().name, now);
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
        channelId: CHANNEL,
      },
    }).catch((error) => {
      if (__DEV__) console.warn('Reminder not scheduled', identifier, error);
    });
  }
}
