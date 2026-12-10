import { ExtensionStorage } from '@bacons/apple-targets';
import { addUserInteractionListener } from 'expo-widgets';
import NursingActivity from '../widgets/NursingActivity';
import SinceLast, { emptySinceLast, type SinceLastProps, type Side } from '../widgets/SinceLast';

// SPIKE: the app side of the expo-widgets prototype. The app's own "store" is a JSON blob in the
// App Group, so it survives the app being killed. Widget taps reach it through the widget's
// props: the Log pee button appends to `pendingPee`, and the app moves those into its log.

const storage = new ExtensionStorage('group.dev.local.sprig.expo');
const APP_KEY = 'expoSpikeApp';

export type AppState = {
  nextSide: Side;
  lastFeedStart: number | null;
  lastFeedRuns: SinceLastProps['lastFeedRuns'];
  /** Every pee the app knows about, ms since 1970. */
  pees: number[];
  /** The side the Live Activity is timing, or null when no feed runs. */
  nursingSide: Side | null;
  /** What happened, newest first: where each widget or Live Activity event arrived. */
  events: string[];
};

const empty: AppState = { nextSide: 'left', lastFeedStart: null, lastFeedRuns: [], pees: [], nursingSide: null, events: [] };

export function readApp(): AppState {
  const json = storage.get(APP_KEY);
  return json ? { ...empty, ...JSON.parse(json) } : empty;
}

function writeApp(state: AppState): void {
  storage.set(APP_KEY, JSON.stringify(state));
}

export function logEvent(line: string): AppState {
  const state = readApp();
  const time = new Date().toLocaleTimeString();
  const next = { ...state, events: [`${time} ${line}`, ...state.events].slice(0, 12) };
  writeApp(next);
  return next;
}

function startOfToday(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

/**
 * Moves pees logged on the widget into the app's log, then rewrites the widget from the app.
 * Idempotent: a pee already in the log (same ms) is not added twice.
 * Not atomic: a widget tap between getTimeline and updateSnapshot is lost.
 */
export async function syncSinceLast(): Promise<AppState> {
  const timeline = await SinceLast.getTimeline();
  const pending = timeline.at(-1)?.props.pendingPee ?? [];
  const state = readApp();
  const pees = [...new Set([...state.pees, ...pending])].sort((a, b) => a - b);
  const next = pending.length ? logEvent(`imported ${pending.length} pee from widget props`) : state;
  const merged = { ...next, pees };
  writeApp(merged);
  SinceLast.updateSnapshot({
    ...emptySinceLast,
    nextSide: merged.nextSide,
    ...(merged.lastFeedStart != null && { lastFeedStart: merged.lastFeedStart }),
    lastFeedRuns: merged.lastFeedRuns,
    todayPee: pees.filter((t) => t >= startOfToday()).length,
    pendingPee: [],
  });
  return merged;
}

export async function feedNow(): Promise<AppState> {
  const state = readApp();
  const other: Side = state.nextSide === 'left' ? 'right' : 'left';
  writeApp({
    ...state,
    nextSide: other,
    lastFeedStart: Date.now(),
    lastFeedRuns: [
      { side: state.nextSide, seconds: 11 * 60 },
      { side: other, seconds: 7 * 60 },
    ],
  });
  return syncSinceLast();
}

export function startNursing(): AppState {
  const state = readApp();
  const next = { ...state, nursingSide: state.nextSide };
  writeApp(next);
  NursingActivity.start({ side: state.nextSide, sideStartedAt: Date.now() }, 'sprig://nursing');
  return next;
}

/** Live Activity buttons only send events. This is the only code that acts on them. */
export function listenToWidgetEvents(onChange: (state: AppState) => void) {
  return addUserInteractionListener(async (event) => {
    onChange(logEvent(`event ${event.source}/${event.target}`));
    if (event.source === 'SinceLast') {
      onChange(await syncSinceLast());
      return;
    }
    const [activity] = NursingActivity.getInstances();
    if (!activity) return;
    const state = readApp();
    if (event.target === 'switch') {
      const side: Side = state.nursingSide === 'left' ? 'right' : 'left';
      writeApp({ ...state, nursingSide: side });
      await activity.update({ side, sideStartedAt: Date.now() });
    } else if (event.target === 'done') {
      writeApp({ ...state, nursingSide: null });
      await activity.end('immediate');
      onChange(await feedNow());
    }
  });
}
