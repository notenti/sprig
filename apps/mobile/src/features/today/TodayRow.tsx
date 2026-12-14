// One entry in Today so far: its glyph in a round badge, what it was, and the time on the right. A nursing feed
// shows its sides as a pine/amber bar in the order they were fed, with each side's total under it. Tap to see it,
// touch and hold to edit it.
import { View } from 'react-native';
import { Press } from '../../ui/press';
import { entryDetail, entryTitle, feedSidesDetail } from '../../data/describe';
import { time } from '../../data/format';
import { isPaused, runs } from '../../data/model';
import type { Entry, FeedEntry } from '../../data/schema';
import { useNow } from '../../ui/components';
import { Text, usePalette } from '../../ui/theme';
import { EntryBadge, editEntry } from '../EntryRow';
import { Pop } from '../../ui/arrive';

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
  // A running feed is changed with its tiles on Today, not here.
  const editable = !(feed && feed.endAt === null);
  return (
    <Press
      give="fade"
      onPress={() => open(e)}
      onLongPress={editable ? () => hold(e) : undefined}
      accessibilityRole="button"
      accessibilityLabel={[time(e.at), title, detail].filter(Boolean).join(', ')}
      accessibilityHint={editable ? 'Opens it in full. Touch and hold to edit' : 'Opens it in full'}
      accessibilityActions={editable ? [{ name: 'longpress', label: 'Edit' }] : undefined}
      onAccessibilityAction={editable ? () => hold(e) : undefined}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, gap: 14 }}
    >
      <Pop>
        <EntryBadge e={e} />
      </Pop>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {running && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.ink }} />}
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
      <Text variant="body" weight={600} figures numberOfLines={1}>
        {time(e.at)}
      </Text>
    </Press>
  );
}

/** Edit a saved entry (one still running keeps running: its card on Today ends it). */
const hold = (e: Entry) => editEntry(e);
