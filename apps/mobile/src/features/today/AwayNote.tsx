// "While you were away": when the app opens after three hours or more, a system sheet rises over Today with what
// was logged meanwhile: the feeds (the last one's time and side), the diapers and the sleep. One row each, like Today
// so far's rows, and Got it. A swipe down puts it away too (data/away.ts says when it shows). It waits for Today:
// opened on another screen, it shows on coming back. AwayNote, on Today, opens the sheet (app/while-away.tsx);
// AwaySummaryView is what the sheet shows.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { awaySummary, useAway, type AwaySummary } from '../../data/away';
import { dateTime, duration, time } from '../../data/format';
import { useEntries } from '../../data/log';
import { diaperKind } from '../../data/model';
import { startOfDay } from '../../data/queries';
import { badge } from '../../ui/palette';
import { DiaperGlyph, Hairline, LineButton } from '../../ui/components';
import { Icon, sideColor, solid, Text, usePalette, SPACE, ROW_TEXT } from '../../ui/theme';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** On Today: opens the sheet once for each away window that has something in it, while Today is in front. */
export function AwayNote() {
  const w = useAway();
  const log = useEntries();
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const has = useMemo(() => w !== null && awaySummary(log, w) !== null, [log, w]);
  // The window the sheet last opened for, so coming back to Today doesn't open it twice.
  const opened = useRef<number | null>(null);
  useEffect(() => {
    if (!w || !has || !focused || opened.current === w.from) return;
    opened.current = w.from;
    router.push('/while-away');
  }, [w, has, focused]);
  return null;
}

/** The sheet's content: the heading, a row each for feeds, diapers and sleep, and Got it. */
export function AwaySummaryView({
  from,
  to,
  s,
  onDone,
}: {
  from: number;
  to: number;
  s: AwaySummary;
  onDone: () => void;
}) {
  const c = usePalette();
  // iOS sizes the sheet clear of the home indicator; Android's runs under the gesture bar.
  const insets = useSafeAreaInsets();
  const bottom = Platform.OS === 'android' ? insets.bottom : 0;
  const since = from >= startOfDay(to) ? time(from) : dateTime(from);
  const rows = [feedRow(s), diaperRow(s), sleepRow(s)].filter((r) => r !== null);

  return (
    <View style={{ paddingHorizontal: SPACE.screen, paddingTop: SPACE.apart, paddingBottom: SPACE.group + bottom }}>
      <Text variant="title2" weight={700} accessibilityRole="header">
        While you were away
      </Text>
      <Text
        variant="subheadline"
        tone="secondary"
        figures
        style={{ marginTop: SPACE.part, paddingBottom: SPACE.inset }}
      >
        Since {since}
      </Text>
      {rows.map((r, i) => (
        <View key={r.key}>
          {i > 0 && <Hairline inset={ROW_TEXT} />}
          <View
            accessible
            accessibilityLabel={`${r.title}: ${r.figure}. ${r.spoken}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: SPACE.inset,
              gap: SPACE.inset,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: r.badge ? badge(c, c[r.badge]) : c.wash,
              }}
            >
              {r.glyph}
            </View>
            <View style={{ flex: 1, gap: SPACE.part }}>
              <Text variant="subheadline" weight={600}>
                {r.title}
              </Text>
              <Text variant="footnote" tone="secondary" figures>
                {r.detail}
              </Text>
            </View>
            <Text variant="title3" weight={600} figures>
              {r.figure}
            </Text>
          </View>
        </View>
      ))}
      <LineButton
        look={{ kind: 'solid', color: c.ink }}
        onPress={onDone}
        style={{ marginTop: SPACE.group, minHeight: 52 }}
      >
        <Text variant="body" weight={600} color={solid(c, c.ink).ink} style={{ textAlign: 'center' }}>
          Got it
        </Text>
      </LineButton>
    </View>
  );
}

type Row = {
  key: string;
  badge: 'heather' | 'rain' | 'bark' | 'iris' | null;
  glyph: ReactNode;
  title: string;
  figure: string;
  detail: ReactNode;
  spoken: string;
};

function feedRow(s: AwaySummary): Row | null {
  const last = s.lastFeed;
  if (!last) return null;
  const at = `Last ${last.bottle ? 'a bottle ' : ''}at ${time(last.at)}`;
  return {
    key: 'feed',
    badge: last.bottle ? ('heather' as const) : null,
    glyph: <FeedGlyph bottle={last.bottle} />,
    title: 'Feeds',
    figure: String(s.feeds),
    detail: last.side ? (
      <>
        {at}, ended <SideWord side={last.side} />
      </>
    ) : (
      at
    ),
    spoken: `${at}${last.side ? `, ended ${last.side}` : ''}`,
  };
}

function diaperRow(s: AwaySummary): Row | null {
  if (s.diapers + s.potty === 0) return null;
  const outcome = [s.pee ? `${s.pee} pee` : null, s.poop ? `${s.poop} poop` : null].filter(Boolean).join(', ') || 'Dry';
  const detail = s.potty && s.diapers ? `${outcome} · ${plural(s.potty, 'potty trip')}` : outcome;
  const kind = diaperKind({ pee: s.pee > 0, poop: s.poop > 0 });
  return {
    key: 'diaper',
    badge: (kind === 'poop' ? 'bark' : kind === 'dry' ? 'iris' : 'rain') as Row['badge'],
    glyph: <DiaperGlyph kind={kind} role="lead" text="body" />,
    title: s.diapers ? 'Diapers' : 'Potty',
    figure: String(s.diapers || s.potty),
    detail,
    spoken: detail,
  };
}

function sleepRow(s: AwaySummary): Row | null {
  if (s.sleeps === 0) return null;
  const finished = s.sleeps - (s.asleepSince !== null ? 1 : 0);
  const detail = [
    s.asleepSince !== null
      ? `Asleep since ${time(s.asleepSince)}`
      : s.wokeAt !== null
        ? `Woke at ${time(s.wokeAt)}`
        : null,
    finished > 1 ? `${finished} sleeps` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    key: 'sleep',
    badge: null,
    glyph: <Icon name="sleep" role="lead" text="body" />,
    title: 'Sleep',
    figure: s.sleptSec > 0 ? duration(s.sleptSec) : '—',
    detail,
    spoken: detail,
  };
}

function FeedGlyph({ bottle }: { bottle: boolean }) {
  return bottle ? <Icon name="bottle" role="lead" text="body" /> : <Icon name="nursing" role="lead" text="body" />;
}

function SideWord({ side }: { side: 'left' | 'right' }) {
  const c = usePalette();
  return (
    <Text variant="footnote" weight={600} color={sideColor(c, side)}>
      {side}
    </Text>
  );
}
