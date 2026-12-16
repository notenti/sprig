// One-time tips, on this phone: a line that teaches a shortcut once, right after it would have helped, and never again.
// A tip falls due when something was done the long way (a diaper's time moved back in its editor, say), shows once in
// its section's status line the next time Today shows, and is then done for good.
import { useEffect, useState } from 'react';
import { getSettings, updateSettings, useSettings } from './settings';

export type Tip = 'feed' | 'diaper';

/** What each tip says, in its section's status line. */
export const TIP_LINES: Record<Tip, string> = {
  feed: 'Next time, hold a side to start it earlier',
  diaper: 'Next time, hold Pee or Poop to log it earlier',
};

/** How recent "just now" is: something moved back within this long of happening was nearly logged on time. */
const RECENT = 60 * 60_000;

/** Marks `tip` due, unless it has been shown already. */
export function due(tip: Tip) {
  const tips = getSettings().tips;
  if (tips[tip]) return;
  updateSettings({ tips: { ...tips, [tip]: 'due' } });
}

/**
 * Whether an edit was the long way round to what holding does: something that happened within the last hour (`at`),
 * moved back from when it was logged (`was`, or now for a new entry).
 */
export function longWay(at: number, was: number | null, now = Date.now()) {
  return at >= now - RECENT && at < (was ?? now) - 60_000;
}

/**
 * The tip's line while it shows, else null. It shows from the first time a section draws it while it's due until the
 * section goes (leaving Today, or the app closing), and is marked done as soon as it's on screen. `hide` takes it away
 * sooner, once the shortcut has been used.
 */
export function useTip(tip: Tip): { line: string | null; hide: () => void } {
  const settings = useSettings();
  const [showing, setShowing] = useState(settings.tips[tip] === 'due');
  if (!showing && settings.tips[tip] === 'due') setShowing(true);
  useEffect(() => {
    if (!showing) return;
    const tips = getSettings().tips;
    if (tips[tip] === 'due') updateSettings({ tips: { ...tips, [tip]: 'done' } });
  }, [showing, tip]);
  return {
    line: showing ? TIP_LINES[tip] : null,
    hide: () => setShowing(false),
  };
}
