// A tap on one of the feed notification's buttons, run as the headless task "SprigFeedAction"
// (registered in index.ts) with or without the app on screen.
import { flush, whenReady } from '../data/store';
import { runAction } from '../widgets/actions';
import { publishNow } from '../widgets/publish';

export async function feedActionTask({ button }: { button?: string }) {
  await whenReady();
  // Saved before the task ends, since Android may stop the process right after.
  if (runAction(button)) await flush();
  // Redraws the notification and the widgets from the log.
  await publishNow();
}
