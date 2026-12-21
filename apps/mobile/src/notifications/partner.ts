// When your partner logs (Settings › Notifications, off at first): a wake from the household (src/sync/wake.ts) brings
// the other phone's changes; this says, as a notification on this phone, what they logged of the kinds the parent
// picked: a feed started, a dose given, the baby asleep or awake, a diaper. Only what someone else logged in the last
// half hour, so catching up after a while offline doesn't ring for each old entry.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { currentBaby } from '../data/babies';
import { time } from '../data/format';
import { entries } from '../data/log';
import { memberNames } from '../data/members';
import { sideName } from '../data/model';
import type { Entry } from '../data/schema';
import { getSettings, type PartnerKind } from '../data/settings';
import { sharingState } from '../sync/session';

const RECENT = 30 * 60_000;
const CHANNEL = 'partner';

/** What the log held before a resync: every entry's id, and which sleeps were running. */
export type Before = { ids: Set<string>; asleep: Set<string> };

export function before(): Before {
  const log = entries();
  return {
    ids: new Set(log.map((e) => e.id)),
    asleep: new Set(log.filter((e) => e.kind === 'sleep' && e.durationSeconds === null).map((e) => e.id)),
  };
}

type Said = { id: string; title: string; body: string };

/** What's new since `was` worth saying, by kind. Pure on its arguments, for tests. */
export function partnerNews(
  was: Before,
  log: readonly Entry[],
  kinds: readonly PartnerKind[],
  me: string | null,
  who: string,
  now = Date.now(),
  names: Readonly<Record<string, string>> = {},
): Said[] {
  const out: Said[] = [];
  const theirs = (e: Entry) => !!(e.loggedBy || e.loggedByName) && e.loggedBy !== me;
  for (const e of log) {
    if (now - e.at > RECENT && !(e.kind === 'sleep' && was.asleep.has(e.id))) continue;
    // A sleep that was running here and has stopped: the baby woke.
    if (e.kind === 'sleep' && was.asleep.has(e.id) && e.durationSeconds !== null && kinds.includes('sleep')) {
      out.push({ id: `woke-${e.id}`, title: `${who} woke up`, body: `At ${time(e.at + e.durationSeconds * 1000)}.` });
      continue;
    }
    if (was.ids.has(e.id) || !theirs(e)) continue;
    const by = e.loggedByName ?? (e.loggedBy && names[e.loggedBy]) ?? 'Your partner';
    if (e.kind === 'feed' && kinds.includes('feed')) {
      const side = e.segments[0]?.side;
      out.push({
        id: e.id,
        title: side ? `${by} started a feed on the ${sideName(side).toLowerCase()}` : `${by} logged a feed`,
        body: `At ${time(e.at)}.`,
      });
    } else if (e.kind === 'bottle' && kinds.includes('feed')) {
      out.push({ id: e.id, title: `${by} gave a bottle`, body: `At ${time(e.at)}.` });
    } else if (e.kind === 'medicine' && kinds.includes('medicine')) {
      out.push({ id: e.id, title: `${by} gave ${e.name || 'medicine'}`, body: `At ${time(e.at)}.` });
    } else if (e.kind === 'sleep' && kinds.includes('sleep')) {
      out.push({
        id: e.id,
        title: e.durationSeconds === null ? `${who} fell asleep` : `${by} logged a sleep`,
        body: `At ${time(e.at)}.`,
      });
    } else if (e.kind === 'diaper' && kinds.includes('diaper')) {
      const what = e.pee && e.poop ? 'pee and poop' : e.poop ? 'poop' : e.pee ? 'pee' : 'dry';
      out.push({
        id: e.id,
        title: `${by} changed a diaper`,
        body: `${what.charAt(0).toUpperCase()}${what.slice(1)}, at ${time(e.at)}.`,
      });
    }
  }
  return out;
}

let channelMade = false;

/** After a resync: notifies about what the partner logged since `was`, if the parent asked for it. */
export async function tellPartnerNews(was: Before) {
  const p = getSettings().reminders.partner;
  if (!p.on || p.kinds.length === 0) return;
  const news = partnerNews(
    was,
    entries(),
    p.kinds,
    sharingState().user,
    currentBaby().name || 'The baby',
    Date.now(),
    memberNames(),
  );
  if (news.length === 0) return;
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  if (Platform.OS === 'android' && !channelMade) {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'When your partner logs',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    channelMade = true;
  }
  for (const n of news)
    await Notifications.scheduleNotificationAsync({
      identifier: `sprig-partner-${n.id}`,
      content: { title: n.title, body: n.body, sound: true },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
    }).catch(() => undefined);
}
