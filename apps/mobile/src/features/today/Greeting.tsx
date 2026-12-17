// Today's title, with a hello. The first time Today shows in a new part of the day (morning, afternoon, evening, the
// night), the title rolls through two working words in grey ("Yawning…", "Stretching…"), lands on a greeting ("Good
// morning, Mia"), and after a few seconds rolls back to "Today". The sky in front of it acts out the part of the day
// as it does (Sky.tsx), then rests there beside "Today". At Midnight there are no working words and nothing rolls:
// the greeting and the sky fade in where they are. Under Reduce Motion the words swap in place and the sky is still.
// The page itself never waits for any of it. The words are data/greeting.ts's; on a day worth a word ("Mia is 16
// weeks old today") its line sits under the title all day.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, View } from 'react-native';
import { useBabies } from '../../data/babies';
import {
  dayLine,
  dayPart,
  debugGreeting,
  greeting,
  greetings,
  lastGreeted,
  momentKey,
  setGreeted,
  workingWords,
  type DayPart,
} from '../../data/greeting';
import { useSettings } from '../../data/settings';
import { Swap } from '../../ui/components';
import { SPRINGS } from '../../ui/physics';
import { Text, usePalette, useGlyphSize, useReduceMotion, SPACE } from '../../ui/theme';
import { Sky } from './Sky';

/** How long each working word shows before the next, and how long the greeting stays before "Today" comes back. */
const WORD_MS = 900;
const GREETING_MS = 4000;
/** The title's line: as tall as the buttons beside it, so it sits on their middle. */
export const TITLE_LINE = 44;

type Show = { faces: string[]; at: number[]; key: number; moment: string };

/** Today's part of the day and its line, kept current as the app comes back and Today comes into view. */
export function useGreeting() {
  const settings = useSettings();
  const { current: baby, together } = useBabies();
  const [now, setNow] = useState(() => new Date());
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      setNow(new Date());
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setNow(new Date()));
    // And once a minute, so the sky and the greeting turn over at noon, say, with Today open.
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => {
      sub.remove();
      clearInterval(id);
    };
  }, []);
  // Twins share the day: "Ava and Ben are 3 weeks old today".
  const names = (together.length > 1 ? together : [baby]).map((b) => b.name?.trim() ?? '');
  const name = names.every(Boolean)
    ? names.join(names.length > 2 ? ', ' : ' and ').replace(/, ([^,]*)$/, ' and $1')
    : null;
  const debug = debugGreeting();
  const part = debug.part ?? dayPart(now, settings.midnightFrom, settings.midnightTo);
  const moment = momentKey(now, part) + (debug.n ? `#${debug.n}` : '');
  const day = dayLine(baby.birth, now, name, names.length > 1);
  return { now, part, moment, name, day, focused, on: settings.greeting };
}

export function GreetingTitle({
  part,
  moment,
  name,
  birthday,
  focused,
}: {
  part: DayPart;
  moment: string;
  name: string | null;
  birthday: boolean;
  focused: boolean;
}) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const quiet = c.night;
  const sky = useGlyphSize({ role: 'inline', text: 'title' });
  const [show, setShow] = useState<Show | null>(null);
  // Due a greeting: the title starts blank for the frame it takes to measure, rather than flash "Today".
  const [face, setFace] = useState(() => (moment === lastGreeted() ? 'Today' : ' '));
  const [box, setBox] = useState(0);
  const [widths, setWidths] = useState<Record<string, number>>({});

  // The turn is read when a greeting is due; it moves on once the greeting is stored.
  const turn = show?.moment === moment ? -1 : greetings();
  const candidates = useMemo(() => greeting(part, Math.max(0, turn), name, birthday), [part, turn, name, birthday]);
  // The longest candidate that fits on the line, once they're measured; the shortest (shrunk to fit) if none does.
  const fits = candidates.find((t) => widths[t] !== undefined && widths[t] <= box);
  const measured = box > 0 && candidates.every((t) => widths[t] !== undefined);
  const hello = fits ?? candidates[candidates.length - 1];

  // Greet once per part of the day, when Today is in front and the words are measured (set while rendering, as
  // Swap does, so the first word is in the first frame).
  if (focused && measured && moment !== show?.moment && moment !== lastGreeted()) {
    const words = quiet ? [] : workingWords(part, turn);
    const faces = [...words, hello, 'Today'];
    const at = [...words.map((_, i) => i * WORD_MS), words.length * WORD_MS, words.length * WORD_MS + GREETING_MS];
    setShow({ faces, at, key: (show?.key ?? 0) + 1, moment });
  }
  useEffect(() => {
    if (show) setGreeted(show.moment);
  }, [show]);

  useEffect(() => {
    if (!show) return;
    const timers = show.faces.map((f, i) => setTimeout(() => setFace(f), show.at[i]));
    return () => timers.forEach(clearTimeout);
  }, [show]);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near, minHeight: 44 }}>
      <Sky key={show?.key ?? 0} part={part} size={sky} play={!!show && !reduce} quiet={quiet} />
      <View style={{ flex: 1 }} onLayout={(e) => setBox(e.nativeEvent.layout.width)}>
        <Swap value={face} still={quiet} spring={SPRINGS.arrive}>
          {(line) => (
            <Text
              variant="title"
              weight={700}
              tone={line.endsWith('…') ? 'secondary' : 'ink'}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{ lineHeight: TITLE_LINE }}
            >
              {line}
            </Text>
          )}
        </Swap>
        {/* Each candidate, unseen, to know which fits. */}
        <View style={{ position: 'absolute', opacity: 0, width: 2000 }} pointerEvents="none" aria-hidden>
          {candidates.map((t) => (
            <View key={t} style={{ position: 'absolute', flexDirection: 'row', alignItems: 'flex-start' }}>
              <Text
                variant="title"
                weight={700}
                numberOfLines={1}
                style={{ lineHeight: TITLE_LINE }}
                onLayout={(e) => {
                  const w = e.nativeEvent.layout.width;
                  setWidths((m) => (m[t] === w ? m : { ...m, [t]: w }));
                }}
              >
                {t}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

/** The line under the title on a day worth a word. */
export function DayLine({ line }: { line: string }) {
  return (
    <Text variant="subheadline" tone="secondary" numberOfLines={2}>
      {line}
    </Text>
  );
}
