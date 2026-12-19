// Today for twins (or more): babies born the same day, shown side by side (babies.ts `togetherBabies`). Each baby
// keeps their own log; every button here names the baby it's for and writes through the Tracker inside `forBaby`,
// so a twin's feed is an ordinary feed in their own table, exactly as if it were logged on their own Today.
//
// Babies are told apart by name and mark (their initial on their color). The family colors stay the family's: a
// side is green or orange, pee blue and poop brown, whichever twin it's for.
import { randomUUID as uuid } from 'expo-crypto';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { shortNames, type Baby } from '../../data/babies';
import { since, sinceFigure, time } from '../../data/format';
import { forBaby, useBabiesEntries, useBabyEntries } from '../../data/log';
import {
  isPaused,
  lastSide,
  nextStartSide,
  other,
  runningSide,
  sideName,
  totalSeconds,
  type DiaperKind,
} from '../../data/model';
import {
  activeFeed,
  dayCounts,
  lastEvent,
  lastFinishedFeed,
  lastPee,
  lastPoop,
  onDay,
  runningEvent,
} from '../../data/queries';
import type { Entry, FeedEntry, Side } from '../../data/schema';
import { store } from '../../data/store';
import * as Tracker from '../../data/tracker';
import { DiaperGlyph, Hairline, LineButton, SectionHead, useNow, HeadButton } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { Press } from '../../ui/press';
import { PRESS_SCALE } from '../../ui/physics';
import { Icon, sideColor, solid, Text, TILE, TILE_H, usePalette, SPACE } from '../../ui/theme';
import { tint } from '../../ui/palette';
import { BabyMark } from '../babies/BabyMark';
import { babyTitle } from '../babies/BabySwitcher';
import { UNDO_MS, useCountdown } from '../../ui/countdown';

/** How long "Pee for Ben · Undo" stays after a tap. */

/** A baby's name as the household knows it ("Baby 2" until one is typed). */
const useTitles = (babies: Baby[]) => babies.map((b, i) => babyTitle(b, i));

/** What a baby's own log says Today needs: their feed, the last one, the next side, the last diaper. */
function useBaby(b: Baby) {
  return summary(useBabyEntries(b.id));
}

function summary(log: Entry[]) {
  const feed = activeFeed(log);
  const last = lastFinishedFeed(log);
  const bottle = lastEvent(log, 'bottle');
  const fedAt = Math.max(last?.at ?? 0, bottle && bottle.durationSeconds !== null ? bottle.at : 0) || undefined;
  const pee = lastPee(log)?.at;
  const poop = lastPoop(log)?.at;
  const diaperAt = Math.max(pee ?? 0, poop ?? 0) || undefined;
  return {
    log,
    feed,
    last,
    next: nextStartSide(last),
    fedAt,
    diaperAt,
    pee,
    poop,
  };
}

// MARK: Since strip

/** Since feed and since diaper, a row for each baby, under one pair of headings. */
export function TogetherStrip({ babies }: { babies: Baby[] }) {
  const c = usePalette();
  const now = useNow(1000);
  return (
    <View style={{ gap: SPACE.near }}>
      <View style={{ flexDirection: 'row', paddingLeft: LABEL }}>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.part,
          }}
        >
          <Icon name="nursing" text="subheadline" />
          <Text variant="subheadline" weight={600}>
            since feed
          </Text>
        </View>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.part,
          }}
        >
          <DiaperGlyph kind="both" text="subheadline" />
          <Text variant="subheadline" weight={600}>
            since diaper
          </Text>
        </View>
      </View>
      {babies.map((b, i) => (
        <View key={b.id ?? 'first'}>
          {i > 0 && <Hairline />}
          <StripRow baby={b} index={i} now={now} c={c} />
        </View>
      ))}
    </View>
  );
}

/** The width of the name column, so both babies' figures line up under their headings. */
const LABEL = 64;

function StripRow({
  baby,
  index,
  now,
  c,
}: {
  baby: Baby;
  index: number;
  now: number;
  c: ReturnType<typeof usePalette>;
}) {
  const s = useBaby(baby);
  const name = babyTitle(baby, index);
  const feeding = s.feed;
  const feedFigure = feeding
    ? clockShort(totalSeconds(feeding, now))
    : s.fedAt !== undefined
      ? sinceFigure(s.fedAt, now)
      : '—';
  const running = feeding ? runningSide(feeding) : null;
  const diaperKind: DiaperKind | null =
    s.diaperAt === undefined ? null : s.pee === s.poop ? 'both' : s.diaperAt === s.pee ? 'pee' : 'poop';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        paddingVertical: SPACE.near,
      }}
      accessible
      accessibilityLabel={`${name}: ${feeding ? `feeding, ${feedFigure}` : `${feedFigure} since feed, ${sideName(s.next).toLowerCase()} next`}. ${s.diaperAt === undefined ? 'No diaper yet' : `${sinceFigure(s.diaperAt, now)} since diaper`}.`}
    >
      <View
        style={{
          width: LABEL,
          alignItems: 'flex-start',
          gap: SPACE.part,
          paddingTop: SPACE.part,
        }}
      >
        <BabyMark baby={baby} role="solo" text="body" />
        <Text variant="footnote" weight={700} numberOfLines={1}>
          {name}
        </Text>
      </View>
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text size={28} weight={600} figures numberOfLines={1}>
          {feedFigure}
        </Text>
        <Text variant="footnote" tone="secondary" numberOfLines={1}>
          {feeding ? (
            <Text variant="footnote" weight={600} color={running ? sideColor(c, running) : c.secondary}>
              {running ? `Feeding · ${sideName(running).toLowerCase()}` : 'Feeding · paused'}
            </Text>
          ) : s.fedAt === undefined ? (
            'No feed yet'
          ) : (
            <>
              {time(s.fedAt)} ·{' '}
              <Text variant="footnote" weight={600} color={sideColor(c, s.next)}>
                {sideName(s.next).toLowerCase()} next
              </Text>
            </>
          )}
        </Text>
      </View>
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text size={28} weight={600} figures numberOfLines={1}>
          {s.diaperAt === undefined ? '—' : sinceFigure(s.diaperAt, now)}
        </Text>
        <Text variant="footnote" tone="secondary" numberOfLines={1}>
          {diaperKind === null
            ? 'No diaper yet'
            : diaperKind === 'both'
              ? 'pee and poop'
              : diaperKind === 'pee'
                ? `pee${s.poop !== undefined ? ` · poop ${since(s.poop, now)}` : ''}`
                : `poop${s.pee !== undefined ? ` · pee ${since(s.pee, now)}` : ''}`}
        </Text>
      </View>
    </View>
  );
}

/** "12s" through the first minute, then "8m", "1h 5m": the strip's notation. */
const clockShort = (seconds: number) =>
  seconds < 60 ? `${Math.max(0, Math.floor(seconds))}s` : since(Date.now() - seconds * 1000);

// MARK: Feed

/**
 * Feeding twins. Between feeds: Start both (each baby on their own next side), and a tile per baby to start just
 * them. While either feeds: a tile per baby with their clock, tap to pause or go on, hold for their other side and
 * Done; Swap sides and Pause both under them; Done on the heading ends every feed running.
 */
export function TogetherFeed({ babies }: { babies: Baby[] }) {
  const c = usePalette();
  const now = useNow(1000);
  const titles = useTitles(babies);
  const logs = useBabiesEntries(babies.map((b) => b.id));
  const states = babies.map((b, i) => ({ baby: b, ...summary(logs[i]) }));
  const feeding = states.filter((s) => s.feed);
  const sides = bothSides(states.map((s) => s.next));

  const startBoth = () => {
    haptic.act();
    const at = Date.now();
    store.transaction(() =>
      states.forEach((s, i) => {
        if (!s.feed) forBaby(s.baby.id, () => Tracker.start(sides[i], at));
      }),
    );
  };
  const doneAll = () => {
    haptic.logged();
    const at = Date.now();
    store.transaction(() => feeding.forEach((s) => forBaby(s.baby.id, () => Tracker.finish(at))));
  };
  const running = feeding.filter((s) => s.feed && runningSide(s.feed));
  const pauseAll = () => {
    haptic.act();
    const at = Date.now();
    store.transaction(() =>
      feeding.forEach((s) => {
        const f = s.feed!;
        const side = runningSide(f);
        // Pause what runs; with nothing running, go on where each left off.
        if (running.length ? side : !side) forBaby(s.baby.id, () => Tracker.tap(side ?? lastSide(f) ?? s.next, at));
      }),
    );
  };
  const swap = () => {
    haptic.act();
    const at = Date.now();
    store.transaction(() =>
      feeding.forEach((s) => {
        const side = runningSide(s.feed!) ?? lastSide(s.feed!);
        if (side) forBaby(s.baby.id, () => Tracker.start(other(side), at));
      }),
    );
  };

  const sub = feeding.length
    ? `Started at ${time(Math.min(...feeding.map((s) => s.feed!.at)))}`
    : states.every((s) => s.fedAt === undefined)
      ? 'Not logged yet'
      : states
          .map((s, i) => (s.fedAt === undefined ? null : `${titles[i]} at ${time(s.fedAt)}`))
          .filter(Boolean)
          .join(' · ');
  const title =
    feeding.length === 0
      ? 'Feed'
      : feeding.length === states.length
        ? 'Feeding together'
        : `Feeding · ${feeding.map((s) => titles[babies.indexOf(s.baby)]).join(' and ')}`;

  return (
    <View>
      <SectionHead title={title} sub={sub}>
        {feeding.length > 0 && (
          <LineButton
            look={{ kind: 'solid', color: c.ink }}
            compact
            onPress={doneAll}
            accessibilityLabel="Done: save every feed running"
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.part,
              }}
            >
              <Icon name="check" text="subheadline" color={solid(c, c.ink).ink} />
              <Text variant="subheadline" weight={600} color={solid(c, c.ink).ink}>
                Done
              </Text>
            </View>
          </LineButton>
        )}
      </SectionHead>
      <View style={{ gap: SPACE.near }}>
        {feeding.length === 0 && (
          <LineButton
            look={{ kind: 'solid', color: c.ink }}
            onPress={startBoth}
            style={{ minHeight: 64 }}
            accessibilityLabel={`Start ${states.length === 2 ? 'both' : 'all'}: ${states.map((s, i) => `${titles[i]} on the ${sides[i]}`).join(', ')}`}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.inset,
              }}
            >
              <Icon name="play" role="solo" text="body" color={solid(c, c.ink).ink} />
              <View style={{ gap: SPACE.part }}>
                <Text variant="title3" weight={600} color={solid(c, c.ink).ink}>
                  {states.length === 2 ? 'Start both' : 'Start all'}
                </Text>
                <Text variant="footnote" color={solid(c, c.ink).ink}>
                  {states.map((s, i) => `${titles[i]} ${sides[i]}`).join(' · ')}
                </Text>
              </View>
            </View>
          </LineButton>
        )}
        <View style={{ flexDirection: 'row', gap: SPACE.near }}>
          {states.map((s, i) =>
            s.feed ? (
              <FeedTile key={s.baby.id ?? 'first'} baby={s.baby} title={titles[i]} feed={s.feed} now={now} />
            ) : (
              <StartTile
                key={s.baby.id ?? 'first'}
                baby={s.baby}
                title={titles[i]}
                side={feeding.length ? s.next : sides[i]}
              />
            ),
          )}
        </View>
        {feeding.length > 1 && (
          <View style={{ flexDirection: 'row', gap: SPACE.near }}>
            <LineButton onPress={swap} style={{ flex: 1 }} accessibilityLabel="Swap sides for both babies">
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: SPACE.near,
                }}
              >
                <Icon name="switchSides" text="subheadline" />
                <Text variant="subheadline" weight={600}>
                  Swap sides
                </Text>
              </View>
            </LineButton>
            <LineButton onPress={pauseAll} style={{ flex: 1 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: SPACE.near,
                }}
              >
                <Icon name={running.length ? 'pause' : 'play'} text="subheadline" />
                <Text variant="subheadline" weight={600}>
                  {running.length ? 'Pause both' : 'Go on, both'}
                </Text>
              </View>
            </LineButton>
          </View>
        )}
      </View>
    </View>
  );
}

/** Each baby on their own next side, unless two are due the same one: then the first born keeps it and the next
 *  takes the other, so two babies never share a breast. A third waits (nursing is two at a time). */
function bothSides(next: Side[]): Side[] {
  const out: Side[] = [];
  for (const side of next) {
    const taken = out.slice(0, 2);
    out.push(taken.includes(side) && taken.length < 2 ? other(side) : side);
  }
  return out;
}

/** A baby with no feed running: their mark, name and next side. Starts just them. */
function StartTile({ baby, title, side }: { baby: Baby; title: string; side: Side }) {
  const c = usePalette();
  return (
    <Press
      scale={PRESS_SCALE.tile}
      fill={{ rest: c.wash, pressed: c.hairline }}
      onPress={() => {
        haptic.act();
        forBaby(baby.id, () => Tracker.start(side));
      }}
      accessibilityRole="button"
      accessibilityLabel={`Start ${title} on the ${side}`}
      style={{
        flex: 1,
        minHeight: TILE_H,
        borderRadius: TILE,
        padding: SPACE.inset,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.inset,
      }}
    >
      <BabyMark baby={baby} role="solo" text="body" />
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="body" weight={600} numberOfLines={1}>
          {title}
        </Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.part,
          }}
        >
          <Icon name="play" text="footnote" color={sideColor(c, side)} />
          <Text variant="footnote" weight={600} color={sideColor(c, side)}>
            Start {side}
          </Text>
        </View>
      </View>
    </Press>
  );
}

/**
 * A baby's running feed: their clock and side, outlined while a side runs. Tap pauses (or goes on). Held, the tile
 * turns over to that baby's own two choices, their other side and Done, and turns back after one or a few seconds.
 */
function FeedTile({ baby, title, feed, now }: { baby: Baby; title: string; feed: FeedEntry; now: number }) {
  const c = usePalette();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setOpen(false), 10_000);
    return () => clearTimeout(t);
  }, [open, feed]);
  const side = runningSide(feed);
  const shownSide = side ?? lastSide(feed) ?? 'left';
  const color = sideColor(c, shownSide);
  const paused = isPaused(feed);
  if (open)
    return (
      <View
        style={{
          flex: 1,
          minHeight: FEED_TILE,
          borderRadius: TILE,
          backgroundColor: tint(color),
          padding: SPACE.near,
          gap: SPACE.near,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.near,
            paddingHorizontal: SPACE.part,
          }}
        >
          <BabyMark baby={baby} text="footnote" role="lead" />
          <Text variant="footnote" weight={700} numberOfLines={1}>
            {title}
          </Text>
        </View>
        <LineButton
          compact
          style={{ backgroundColor: c.paper }}
          onPress={() => {
            haptic.act();
            forBaby(baby.id, () => Tracker.start(other(shownSide)));
            setOpen(false);
          }}
        >
          <Text
            variant="subheadline"
            weight={600}
            color={sideColor(c, other(shownSide))}
            style={{ textAlign: 'center' }}
          >
            {sideName(other(shownSide))} side
          </Text>
        </LineButton>
        <LineButton
          compact
          look={{ kind: 'solid', color: c.ink }}
          onPress={() => {
            haptic.logged();
            forBaby(baby.id, () => Tracker.finish());
            setOpen(false);
          }}
          accessibilityLabel={`Done for ${title}`}
        >
          <Text variant="subheadline" weight={600} color={solid(c, c.ink).ink} style={{ textAlign: 'center' }}>
            Done for {title}
          </Text>
        </LineButton>
      </View>
    );
  return (
    <Press
      scale={PRESS_SCALE.tile}
      fill={{ rest: tint(color), pressed: tint(color, true) }}
      onPress={() => {
        haptic.act();
        forBaby(baby.id, () => Tracker.tap(shownSide));
      }}
      onLongPress={() => {
        haptic.hold();
        setOpen(true);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${paused ? 'paused' : `feeding on the ${shownSide}`}`}
      accessibilityHint={`${paused ? 'Goes on' : 'Pauses'}. Hold for the other side or Done.`}
      accessibilityActions={[
        { name: 'other', label: `${sideName(other(shownSide))} side` },
        { name: 'done', label: `Done for ${title}` },
      ]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'other') forBaby(baby.id, () => Tracker.start(other(shownSide)));
        if (e.nativeEvent.actionName === 'done') forBaby(baby.id, () => Tracker.finish());
      }}
      style={{
        flex: 1,
        minHeight: FEED_TILE,
        borderRadius: TILE,
        borderWidth: 2,
        borderColor: paused ? 'transparent' : color,
        alignItems: 'center',
        justifyContent: 'center',
        gap: SPACE.part,
        padding: SPACE.near,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
        <BabyMark baby={baby} text="footnote" role="lead" />
        <Text variant="subheadline" weight={700} numberOfLines={1}>
          {title}
        </Text>
      </View>
      <Text size={28} weight={600} figures color={color}>
        {clockFor(totalSeconds(feed, now))}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
        {paused && <Icon name="pause" text="footnote" color={color} />}
        <Text variant="footnote" weight={600} color={color}>
          {sideName(shownSide)}
          {paused ? ' · paused' : ''}
        </Text>
      </View>
    </Press>
  );
}

/** Both faces of a feeding tile (the clock, and held: other side and Done) are this tall, so holding one never moves
 *  the row. */
const FEED_TILE = 144;

const clockFor = (seconds: number) => {
  const t = Math.max(0, Math.floor(seconds));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
};

// MARK: Diaper

type Logged = {
  id: string;
  babyId: string | null;
  title: string;
  kind: DiaperKind;
};

/**
 * A row for each baby: Pee, Poop and Pee + poop, one tap each, under their name. "Both" is kept for babies, so the
 * diaper's own both is "Pee + poop" here. Each tap says whose it was, with Undo, for a tap on the wrong twin.
 */
export function TogetherDiaper({ babies }: { babies: Baby[] }) {
  const c = usePalette();
  const titles = useTitles(babies);
  const [logged, setLogged] = useState<Logged | null>(null);
  useEffect(() => {
    if (!logged) return;
    const t = setTimeout(() => setLogged(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [logged]);
  const loggedLeft = useCountdown(UNDO_MS, !!logged);
  const logs = useBabiesEntries(babies.map((b) => b.id));
  const lasts = logs.map((log) => {
    return Math.max(lastPee(log)?.at ?? 0, lastPoop(log)?.at ?? 0) || undefined;
  });
  const sub = lasts.every((x) => x === undefined)
    ? 'Not logged yet'
    : lasts
        .map((at, i) => (at === undefined ? null : `${titles[i]} at ${time(at)}`))
        .filter(Boolean)
        .join(' · ');
  const log = (b: Baby, i: number, kind: DiaperKind) => {
    const id = uuid().toLowerCase();
    forBaby(b.id, () => Tracker.logDiaper(kind, Date.now(), id));
    haptic.logged();
    setLogged({ id, babyId: b.id, title: titles[i], kind });
  };
  return (
    <View>
      <SectionHead title="Diaper" sub={sub} />
      <View style={{ gap: SPACE.group }}>
        {babies.map((b, i) => (
          <View key={b.id ?? 'first'} style={{ gap: SPACE.near }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.near,
              }}
            >
              <BabyMark baby={b} role="lead" text="subheadline" />
              <Text variant="subheadline" weight={700}>
                {titles[i]}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: SPACE.near }}>
              <DiaperTile
                kind="pee"
                label="Pee"
                color={c.rain}
                solidFill
                onPress={() => log(b, i, 'pee')}
                who={titles[i]}
              />
              <DiaperTile
                kind="poop"
                label="Poop"
                color={c.bark}
                solidFill
                onPress={() => log(b, i, 'poop')}
                who={titles[i]}
              />
              <DiaperTile
                kind="both"
                label="Pee + poop"
                color={c.ink}
                onPress={() => log(b, i, 'both')}
                who={titles[i]}
              />
            </View>
          </View>
        ))}
      </View>
      {logged && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.near,
            paddingTop: SPACE.inset,
          }}
        >
          <Icon name="check" text="subheadline" />
          <Text variant="subheadline" weight={600} style={{ flex: 1 }} accessibilityLiveRegion="polite">
            {logged.kind === 'both' ? 'Pee + poop' : logged.kind === 'pee' ? 'Pee' : 'Poop'} for {logged.title}
          </Text>
          <HeadButton
            title="Undo"
            ring={loggedLeft}
            onPress={() => {
              haptic.undo();
              forBaby(logged.babyId, () => Tracker.remove(logged.id));
              setLogged(null);
            }}
            label={`Undo the diaper for ${logged.title}`}
          />
        </View>
      )}
    </View>
  );
}

function DiaperTile({
  kind,
  label,
  color,
  solidFill,
  onPress,
  who,
}: {
  kind: DiaperKind;
  label: string;
  color: string;
  solidFill?: boolean;
  onPress: () => void;
  who: string;
}) {
  const c = usePalette();
  const look = solidFill ? solid(c, color) : { fill: c.wash, ink: c.ink };
  return (
    <Press
      scale={PRESS_SCALE.tile}
      fill={{ rest: look.fill, pressed: solidFill ? look.fill : c.hairline }}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label} for ${who}`}
      style={{
        flex: 1,
        minHeight: TILE_H,
        borderRadius: TILE,
        alignItems: 'center',
        justifyContent: 'center',
        gap: SPACE.part,
      }}
    >
      {kind === 'both' ? (
        <DiaperGlyph kind="both" colored role="solo" text="body" />
      ) : (
        <Icon name={kind === 'pee' ? 'pee' : 'poop'} role="solo" text="body" color={look.ink} />
      )}
      <Text variant="subheadline" weight={600} color={look.ink} numberOfLines={1}>
        {label}
      </Text>
    </Press>
  );
}

// MARK: Running timers

/** Each twin's running sleep or tummy time, one line each with how long and the way to end it. */
export function TogetherTimers({ babies }: { babies: Baby[] }) {
  const rows = babies.map((b, i) => <TimerRow key={b.id ?? 'first'} baby={b} title={babyTitle(b, i)} />);
  return <View style={{ gap: SPACE.near }}>{rows}</View>;
}

function TimerRow({ baby, title }: { baby: Baby; title: string }) {
  const c = usePalette();
  const log = useBabyEntries(baby.id);
  const now = useNow(30_000);
  const timers = (['sleep', 'tummyTime'] as const).flatMap((k) => {
    const e = runningEvent(log, k);
    return e ? [e] : [];
  });
  if (!timers.length) return null;
  return (
    <>
      {timers.map((e) => (
        <View
          key={e.id}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.inset,
            borderRadius: TILE,
            backgroundColor: solid(c, c.ink).fill,
            padding: SPACE.inset,
          }}
        >
          <BabyMark baby={baby} role="solo" text="body" />
          <View style={{ flex: 1, gap: SPACE.part }}>
            <Text variant="subheadline" weight={700} color={solid(c, c.ink).ink}>
              {title} · {e.kind === 'sleep' ? 'asleep' : 'tummy time'}
            </Text>
            <Text variant="footnote" color={solid(c, c.ink).ink} figures>
              {since(e.at, now)} · since {time(e.at)}
            </Text>
          </View>
          <LineButton
            compact
            style={{ backgroundColor: c.paper }}
            onPress={() => {
              haptic.logged();
              forBaby(baby.id, () => Tracker.stopTimer(e.kind as 'sleep' | 'tummyTime'));
            }}
            accessibilityLabel={`${e.kind === 'sleep' ? 'Woke up' : 'Done'}: ${title}`}
          >
            <Text variant="subheadline" weight={600}>
              {e.kind === 'sleep' ? 'Woke up' : 'Done'}
            </Text>
          </LineButton>
        </View>
      ))}
    </>
  );
}

// MARK: Today so far

/** Since midnight, a line for each baby: feeds, pee, poop. Each baby's own; never added together. */
export function TogetherSoFar({ babies, day }: { babies: Baby[]; day: number }) {
  const titles = useTitles(babies);
  const short = shortNames(babies, babyTitle);
  return (
    <View>
      <SectionHead title="Today so far" sub="Since midnight" />
      <View>
        {babies.map((b, i) => (
          <SoFarRow
            key={b.id ?? 'first'}
            baby={b}
            title={titles[i]}
            letters={short[i].slice(0, 2)}
            day={day}
            first={i === 0}
          />
        ))}
      </View>
    </View>
  );
}

function SoFarRow({
  baby,
  title,
  letters,
  day,
  first,
}: {
  baby: Baby;
  title: string;
  letters: string;
  day: number;
  first: boolean;
}) {
  const c = usePalette();
  const log = useBabyEntries(baby.id);
  const counts = dayCounts(onDay(log, day));
  const cells: [string, number, string][] = [
    ['Feeds', counts.feeds, c.ink],
    ['Pee', counts.pee, c.rain],
    ['Poop', counts.poop, c.bark],
  ];
  return (
    <View>
      {!first && <Hairline />}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.inset,
          paddingVertical: SPACE.inset,
        }}
      >
        <BabyMark baby={baby} letters={letters} role="solo" text="body" />
        <Text variant="body" weight={600} style={{ width: 72 }} numberOfLines={1}>
          {title}
        </Text>
        {cells.map(([label, n, color]) => (
          <View key={label} style={{ flex: 1, gap: SPACE.part }}>
            <Text variant="footnote" weight={600} color={color === c.ink ? c.secondary : color}>
              {label}
            </Text>
            <Text variant="title3" weight={600} figures color={color}>
              {n}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
