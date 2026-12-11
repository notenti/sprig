// One entry in Today so far: the time in a gutter on the left, then the glyph and what it was. A nursing feed
// shows its sides as a pine/amber bar in the order they were fed, with each side's total under it.
import { Pressable, View } from 'react-native';
import { entryDetail, entryTitle, feedSidesDetail } from '../../data/describe';
import { time } from '../../data/format';
import { isPaused, runs } from '../../data/model';
import type { Entry, FeedEntry } from '../../data/schema';
import { useNow } from '../../ui/components';
import { Text, usePalette } from '../../ui/theme';
import { EntryGlyph } from '../EntryRow';

/** A feed's sides as one bar: each turn on a side is a segment as long as the time spent there. */
function SidesBar({ f, now }: { f: FeedEntry; now: number }) {
  const c = usePalette();
  const turns = runs(f, now).filter((r) => r.seconds > 0);
  if (!turns.length) return null;
  return (
    <View style={{ flexDirection: 'row', height: 6, gap: 2, marginTop: 5, marginBottom: 1 }} importantForAccessibility="no-hide-descendants">
      {turns.map((r, i) => (
        <View
          key={i}
          style={{ flexGrow: r.seconds, flexBasis: 0, minWidth: 3, borderRadius: 3, backgroundColor: r.side === 'left' ? c.pine : c.amber }}
        />
      ))}
    </View>
  );
}

type RowProps = { e: Entry; now: number; open: (e: Entry) => void };

export function TodayRow(p: RowProps) {
  // A feed that's running redraws every second, so its bar and totals keep up with the timer above.
  return p.e.kind === 'feed' && p.e.endAt === null ? <LiveRow {...p} /> : <Row {...p} />;
}

function LiveRow(p: RowProps) {
  const now = useNow(1000);
  return <Row {...p} now={Math.max(now, p.now)} />;
}

function Row({ e, now, open }: RowProps) {
  const c = usePalette();
  const feed = e.kind === 'feed' ? e : null;
  const running = feed !== null && feed.endAt === null && !isPaused(feed);
  const title = entryTitle(e, now);
  const detail = feed ? feedSidesDetail(feed, now) : entryDetail(e, now);
  return (
    <Pressable
      onPress={() => open(e)}
      accessibilityRole="button"
      accessibilityLabel={[time(e.at), title, detail].filter(Boolean).join(', ')}
      accessibilityHint="Opens it in full"
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 11, gap: 12 })}
    >
      <Text variant="footnote" tone="secondary" figures numberOfLines={1} style={{ width: 62, paddingTop: 2 }}>
        {time(e.at)}
      </Text>
      <View style={{ minWidth: 24, alignItems: 'center', paddingTop: 1 }}>
        <EntryGlyph e={e} role="lead" text="subheadline" />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {running && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.berry }} />}
          <Text variant="subheadline" weight={600} figures numberOfLines={1}>
            {title}
          </Text>
        </View>
        {feed && <SidesBar f={feed} now={now} />}
        {detail && (
          <Text variant="footnote" tone="secondary" figures numberOfLines={2}>
            {detail}
          </Text>
        )}
      </View>
    </Pressable>
  );
}
