// "While you were away": a few quiet lines under the since strip when the app opens after three hours or more,
// saying what was logged meanwhile: the feeds (the last one's time and side), the diapers and the sleep. Ink, with
// color only on the glyphs and the side, as everywhere. A tap on it, or scrolling Today, puts it away
// (data/away.ts says when it shows).
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { awaySummary, dismissAway, useAway, type AwaySummary } from '../../data/away';
import { dateTime, duration, time } from '../../data/format';
import { useEntries } from '../../data/log';
import { diaperKind } from '../../data/model';
import { startOfDay } from '../../data/queries';
import { DiaperGlyph } from '../../ui/components';
import { Icon, sideColor, Text, usePalette, useReduceMotion } from '../../ui/theme';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function AwayNote() {
  const w = useAway();
  const log = useEntries();
  const reduce = useReduceMotion();
  const s = useMemo(() => (w ? awaySummary(log, w) : null), [log, w]);
  if (!w || !s) return null;
  const since = w.from >= startOfDay(w.to) ? time(w.from) : dateTime(w.from);
  const lines = [feedLine(s), diaperLine(s), sleepLine(s)].filter((l) => l !== null);
  return (
    <Reanimated.View entering={reduce ? undefined : FadeIn.duration(200)} exiting={reduce ? undefined : FadeOut.duration(160)}>
      <Pressable
        onPress={dismissAway}
        accessibilityRole="button"
        accessibilityLabel={`While you were away, since ${since}. ${lines.map((l) => l.spoken).join('. ')}.`}
        accessibilityHint="Hides this"
        style={{ gap: 8, paddingBottom: 16 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text variant="subheadline" weight={600} style={{ flex: 1 }}>
            While you were away
          </Text>
          <Text variant="footnote" tone="secondary" figures>
            Since {since}
          </Text>
        </View>
        {lines.map((l) => (
          <View key={l.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {l.glyph}
            <Text variant="footnote" style={{ flex: 1 }}>
              {l.text}
            </Text>
          </View>
        ))}
      </Pressable>
    </Reanimated.View>
  );
}

type Line = { key: string; glyph: React.ReactNode; text: React.ReactNode; spoken: string };

function feedLine(s: AwaySummary): Line | null {
  const last = s.lastFeed;
  if (!last) return null;
  const count = plural(s.feeds, 'feed');
  return {
    key: 'feed',
    glyph: <FeedGlyph bottle={last.bottle} />,
    text: (
      <>
        {count} · last {last.bottle ? 'a bottle ' : ''}at {time(last.at)}
        {last.side ? (
          <>
            , ended <SideWord side={last.side} />
          </>
        ) : null}
      </>
    ),
    spoken: `${count}, last ${last.bottle ? 'a bottle ' : ''}at ${time(last.at)}${last.side ? `, ended ${last.side}` : ''}`,
  };
}

function diaperLine(s: AwaySummary): Line | null {
  if (s.diapers + s.potty === 0) return null;
  const what = [s.diapers ? plural(s.diapers, 'diaper') : null, s.potty ? plural(s.potty, 'potty trip') : null].filter(Boolean).join(', ');
  const outcome = [s.pee ? `${s.pee} pee` : null, s.poop ? `${s.poop} poop` : null].filter(Boolean).join(', ');
  const text = outcome ? `${what} · ${outcome}` : what;
  return { key: 'diaper', glyph: <DiaperGlyph kind={diaperKind({ pee: s.pee > 0, poop: s.poop > 0 })} role="lead" text="footnote" />, text, spoken: text };
}

function sleepLine(s: AwaySummary): Line | null {
  if (s.sleeps === 0) return null;
  const finished = s.sleeps - (s.asleepSince !== null ? 1 : 0);
  const parts: string[] = [];
  if (finished === 1) parts.push(`Slept ${duration(s.sleptSec)}`);
  else if (finished > 1) parts.push(`${finished} sleeps, ${duration(s.sleptSec)} in all`);
  if (s.asleepSince !== null) parts.push(`${parts.length ? 'asleep' : 'Asleep'} since ${time(s.asleepSince)}`);
  const text = parts.join(' · ');
  return { key: 'sleep', glyph: <Icon name="sleep" role="lead" text="footnote" />, text, spoken: text };
}

function FeedGlyph({ bottle }: { bottle: boolean }) {
  const c = usePalette();
  return bottle ? <Icon name="bottle" role="lead" text="footnote" color={c.heather} /> : <Icon name="nursing" role="lead" text="footnote" />;
}

function SideWord({ side }: { side: 'left' | 'right' }) {
  const c = usePalette();
  return (
    <Text variant="footnote" weight={600} color={sideColor(c, side)}>
      {side}
    </Text>
  );
}
