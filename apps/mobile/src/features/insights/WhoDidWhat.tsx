// Who did what, on History's Range when turned on in Settings › Sharing: night feeds and diaper changes in the range
// by who logged them (src/data/who.ts). Plain counts in a few rows, no chart and no judgment.
import { useMemo } from 'react';
import { View } from 'react-native';
import { author } from '../../data/author';
import { memberNames } from '../../data/members';
import type { Entry } from '../../data/schema';
import { whoDidWhat, type WhoRow } from '../../data/who';
import { Hairline, SectionHead } from '../../ui/components';
import { Text, SPACE } from '../../ui/theme';
import type * as S from './stats';

const COL = 96;

export function WhoDidWhat({ log, interval }: { log: readonly Entry[]; interval: S.Interval }) {
  const { rows, unrecorded } = useMemo(
    () => whoDidWhat(log, interval.start, interval.end, author(), memberNames()),
    [log, interval],
  );
  const all: WhoRow[] =
    unrecorded.nightFeeds + unrecorded.diapers > 0 ? [...rows, { who: 'Not recorded', ...unrecorded }] : rows;
  const feeds = all.reduce((n, r) => n + r.nightFeeds, 0);
  const diapers = all.reduce((n, r) => n + r.diapers, 0);
  const sub =
    feeds + diapers === 0
      ? 'Nothing logged in this range'
      : `${plural(feeds, 'night feed')}, ${plural(diapers, 'diaper change')}`;
  return (
    <View>
      <Hairline />
      <View style={{ height: SPACE.section }} />
      <SectionHead title="Who did what" sub={sub} />
      {all.length > 0 && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingBottom: SPACE.near }}>
            <View style={{ flex: 1 }} />
            <Text variant="footnote" weight={600} tone="secondary" style={{ width: COL, textAlign: 'right' }}>
              Night feeds
            </Text>
            <Text variant="footnote" weight={600} tone="secondary" style={{ width: COL, textAlign: 'right' }}>
              Diapers
            </Text>
          </View>
          {all.map((r, i) => (
            <View key={r.who}>
              {i > 0 && <Hairline />}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  minHeight: 44,
                  paddingVertical: SPACE.near,
                }}
                accessible
                accessibilityLabel={`${r.who}: ${plural(r.nightFeeds, 'night feed')}, ${plural(r.diapers, 'diaper change')}`}
              >
                <Text
                  variant="subheadline"
                  weight={600}
                  tone={r.who === 'Not recorded' ? 'secondary' : undefined}
                  numberOfLines={1}
                  style={{ flex: 1 }}
                >
                  {r.who}
                </Text>
                <Text variant="body" weight={600} figures style={{ width: COL, textAlign: 'right' }}>
                  {r.nightFeeds}
                </Text>
                <Text variant="body" weight={600} figures style={{ width: COL, textAlign: 'right' }}>
                  {r.diapers}
                </Text>
              </View>
            </View>
          ))}
        </>
      )}
      <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.near, paddingBottom: SPACE.section }}>
        A night feed starts between 7 pm and 6 am, as in The nights; bottles count. Not recorded is what was logged
        before sharing, or on a phone that wasn’t signed in.
      </Text>
    </View>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
