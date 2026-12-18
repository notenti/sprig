// One entry in Today so far: its glyph in a round badge, what it was, and the time on the right with how long ago
// under it ("10m ago", moving on with Today's minute clock), so nobody has to do the sum at 3 a.m. A nursing feed
// shows its sides as a pine/amber bar in the order they were fed, with each side's total under it. Tap to open it
// here, with what can be done to it (`OpenRow`). Touch and hold the latest sleep and it goes on as if never stopped
// (Woke up tapped by mistake, or a feed started while the baby slept on): its card is back at the top of Today.
import { View } from 'react-native';
import { OpenRow } from '../OpenRow';
import { entryDetail, entryTitle, feedSidesDetail } from '../../data/describe';
import { ago, time } from '../../data/format';
import { isPaused, runs } from '../../data/model';
import { canResumeFeed, canResumeSleep } from '../../data/queries';
import * as Tracker from '../../data/tracker';
import type { Entry, FeedEntry } from '../../data/schema';
import { useNow } from '../../ui/components';
import { Text, usePalette, SPACE, ROW_TEXT } from '../../ui/theme';
import { EntryBadge } from '../EntryRow';
import { Pop } from '../../ui/arrive';
import { otherZone, shiftOf, shortZone, zonePlace } from '../../data/zone';

/** A feed's sides as one bar: each turn on a side is a segment as long as the time spent there. */
function SidesBar({ f, now }: { f: FeedEntry; now: number }) {
  const c = usePalette();
  const turns = runs(f, now).filter((r) => r.seconds > 0);
  if (!turns.length) return null;
  return (
    <View
      style={{ /* drawn: the sides bar */ flexDirection: 'row', height: 6, gap: 2, marginTop: 5, marginBottom: 1 }}
      importantForAccessibility="no-hide-descendants"
    >
      {turns.map((r, i) => (
        <View
          key={i}
          style={{
            flexGrow: r.seconds,
            flexBasis: 0,
            minWidth: 3,
            borderRadius: 3,
            backgroundColor: r.side === 'left' ? c.pine : c.amber,
          }}
        />
      ))}
    </View>
  );
}

type RowProps = {
  e: Entry;
  log: readonly Entry[];
  now: number;
  open: boolean;
  onToggle: () => void;
};

export function TodayRow(p: RowProps) {
  // A feed that's running redraws every second, so its bar and totals keep up with the timer above.
  return p.e.kind === 'feed' && p.e.endAt === null ? <LiveRow {...p} /> : <Row {...p} />;
}

function LiveRow(p: RowProps) {
  const now = useNow(1000);
  return <Row {...p} now={Math.max(now, p.now)} />;
}

function Row({ e, log, now, open, onToggle }: RowProps) {
  const c = usePalette();
  const feed = e.kind === 'feed' ? e : null;
  const running = feed !== null && feed.endAt === null && !isPaused(feed);
  const title = entryTitle(e, now);
  const detail = feed ? feedSidesDetail(feed, now) : entryDetail(e, now);
  // Today's clock moves by the minute, so a sleep stopped seconds ago can go on already (resumeSleep checks the time).
  const resumable = canResumeSleep(log as Entry[], e, now + 60_000);
  // A feed Done'd by mistake: held, it keeps going (for half an hour after it ended).
  const feedResumable = canResumeFeed(log as Entry[], e, now + 60_000);
  // Logged on another clock (a partner somewhere else): the time as it read there, and that clock's short name.
  const zone = otherZone(e);
  const shown = zone ? e.at + shiftOf(zone, e.at) : e.at;
  const under = zone ? `${shortZone(zone, e.at)} · ${ago(e.at, now)}` : ago(e.at, now);
  return (
    <OpenRow
      e={e}
      log={log}
      now={now}
      open={open}
      inset={ROW_TEXT}
      onToggle={onToggle}
      hold={
        resumable
          ? { onHold: () => Tracker.resumeSleep(e.id), label: 'Keep sleeping', glyph: 'sleep' }
          : feedResumable
            ? { onHold: () => Tracker.keepFeeding(e.id), label: 'Keep feeding', glyph: 'feed' }
            : undefined
      }
      label={[`${time(shown)}${zone ? ` ${zonePlace(zone)} time` : ''}, ${ago(e.at, now)}`, title, detail]
        .filter(Boolean)
        .join(', ')}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: SPACE.inset, gap: SPACE.inset }}
      face={
        <>
          <Pop>
            <EntryBadge e={e} />
          </Pop>
          <View style={{ flex: 1, gap: SPACE.part }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
              {running && (
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 4,
                    backgroundColor: c.ink,
                  }}
                />
              )}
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
          <View style={{ alignItems: 'flex-end', gap: SPACE.part }}>
            <Text variant="body" weight={600} figures>
              {time(shown)}
            </Text>
            <Text variant="footnote" tone="secondary" figures numberOfLines={1}>
              {under}
            </Text>
          </View>
        </>
      }
    />
  );
}
