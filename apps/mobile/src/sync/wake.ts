// A silent push from the Worker: the other parent changed the log. Sync, then redraw the widgets
// (and Android's feed notification) from it, and say what they logged if this parent asked (notifications/partner.ts), with the app on screen, in the background, or
// started just for this. Registered in index.ts, at the top level, as the task manager requires.
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { whenReady } from '../data/store';
import { drainPending } from '../widgets/pending';
import { publishNow } from '../widgets/publish';
import { resync } from './session';
import { before, tellPartnerNews } from '../notifications/partner';

const WAKE_TASK = 'sprig-wake';

TaskManager.defineTask(WAKE_TASK, async () => {
  await whenReady();
  // A Lock Screen or widget tap still queued goes in first, or the redraw below would undo it on screen.
  await drainPending({ send: false });
  const was = before();
  await resync();
  await publishNow();
  // What the partner logged, as a notification, for the kinds this parent asked for.
  await tellPartnerNews(was);
});

export function registerWakeTask() {
  Notifications.registerTaskAsync(WAKE_TASK).catch(() => undefined);
}
