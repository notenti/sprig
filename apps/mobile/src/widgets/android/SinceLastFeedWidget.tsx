import React from 'react';
import { FlexWidget, TextWidget, type WidgetRepresentation } from 'react-native-android-widget';
import { since, sinceFigure, time } from '../../data/format';
import { feedingTitle, sideName } from '../../data/model';
import type { Glyph } from '../../ui/glyphs';
import type { Palette } from '../../ui/palette';
import { widgetPalettes } from './palettes';
import { FINISH, LOG_POOP, LOG_PEE, PAUSE, POTTY_PEE, POTTY_POOP, startAction } from '../actions';
import { lastDiaper, lastFedAt, peeNote, type WidgetState } from '../snapshot';
import {
  FONT,
  Frame,
  PAD,
  G,
  hex,
  Label,
  Row,
  sideColor,
  sideLook,
  solidLook,
  Space,
  Tile,
  tintedLook,
  type Size,
} from './parts';
import { SPACE } from '../../ui/space';

export const WIDGET_NAME = 'SinceLastFeed';

// Today's since strip over a row of its buttons: "3h 26m / since feed" and "2h 42m / since diaper" (or, while
// potty training, "since pee", and the pee and poop buttons log a trip to the potty),
// each after a glyph of the last one, with the clock time under it when there's room. Idle: start the
// side up next, log a pee or a poop. During a feed: pause or resume the side, Done, and pee and poop
// when there's room. The strip's times are as of the last redraw (every change, and every 30 minutes);
// a running feed shows the time it began instead, which doesn't go stale.
function SinceLastFeed({ s, now, c, size }: { s: WidgetState; now: number; c: Palette; size: Size }) {
  const n = s.nursing;
  const fed = lastFedAt(s);
  const bottleIsLatest = s.lastBottle !== null && s.lastBottle === fed;
  const tall = size.height >= 150;
  const wide = size.width >= 240;
  // Tiles as tall as the widget allows under the strip, up to Today's 96, at least a 48 tap.
  const tileHeight = Math.max(48, Math.min(96, size.height - 2 * PAD - (tall ? 64 : 48) - SPACE.inset));
  const diaper = lastDiaper(s);
  const running = n?.runningSide ?? null;
  const side = n ? (n.runningSide ?? n.lastSide ?? s.nextSide) : s.nextSide;
  const pee = (
    <Tile
      key="pee"
      action={s.potty ? POTTY_PEE : LOG_PEE}
      a11y={s.potty ? 'Log pee in the potty' : 'Log pee'}
      look={solidLook(c, c.rain)}
      glyph="pee"
      label="Pee"
      c={c}
    />
  );
  const poop = (
    <Tile
      key="poop"
      action={s.potty ? POTTY_POOP : LOG_POOP}
      a11y={s.potty ? 'Log poop in the potty' : 'Log poop'}
      look={solidLook(c, c.bark)}
      glyph="poop"
      label="Poop"
      c={c}
    />
  );
  const tiles = n
    ? [
        running ? (
          <Tile
            key="side"
            action={PAUSE}
            a11y={`Pause ${sideName(side).toLowerCase()} side`}
            look={sideLook(c, sideColor(c, side))}
            glyph="pause"
            label="Pause"
            sub={sideName(side)}
            c={c}
          />
        ) : (
          <Tile
            key="side"
            action={startAction(side)}
            a11y={`Resume ${sideName(side).toLowerCase()} side`}
            look={tintedLook(sideColor(c, side))}
            glyph="play"
            label="Resume"
            sub={sideName(side)}
            c={c}
          />
        ),
        <Tile
          key="done"
          action={FINISH}
          a11y="Finish the feed"
          look={solidLook(c, c.ink)}
          glyph="check"
          label="Done"
          c={c}
        />,
        ...(wide ? [pee, poop] : []),
      ]
    : [
        <Tile
          key="start"
          action={startAction(s.nextSide)}
          a11y={`Start ${sideName(s.nextSide).toLowerCase()} side`}
          look={sideLook(c, sideColor(c, s.nextSide))}
          glyph="play"
          label="Start"
          sub={sideName(s.nextSide)}
          c={c}
        />,
        pee,
        poop,
      ];
  return (
    <Frame c={c}>
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent' }}>
        {n ? (
          <Column
            value={time(s.nursingStart ?? now)}
            glyph={running ? 'nursing' : 'pause'}
            glyphColor={running ? sideColor(c, running) : c.secondary}
            line={feedingTitle(running)}
            lineColor={running ? sideColor(c, running) : c.secondary}
            note={tall ? 'Started' : null}
            c={c}
          />
        ) : (
          <Column
            value={fed === null ? '—' : sinceFigure(fed, now)}
            glyph={bottleIsLatest ? 'bottle' : 'nursing'}
            glyphColor={bottleIsLatest ? c.heather : c.ink}
            line="since feed"
            note={tall ? (fed === null ? 'No feed yet' : `${bottleIsLatest ? 'Bottle at' : 'At'} ${time(fed)}`) : null}
            c={c}
          />
        )}
        <Rule c={c} />
        {s.potty ? (
          <Column
            value={s.lastPee === null ? '—' : sinceFigure(s.lastPee, now)}
            glyph="pee"
            glyphColor={c.rain}
            line="since pee"
            note={tall ? peeNote(s, time) : null}
            c={c}
          />
        ) : (
          <Column
            value={diaper ? sinceFigure(diaper.at, now) : '—'}
            glyph={diaper?.kind === 'poop' ? 'poop' : diaper?.kind === 'pee' ? 'pee' : 'peeAndPoop'}
            glyphColor={diaper?.kind === 'poop' ? c.bark : c.rain}
            second={c.bark}
            line="since diaper"
            note={tall ? diaperNote(diaper, now) : null}
            c={c}
          />
        )}
      </FlexWidget>
      <Space flex={1} />
      <Row height={tileHeight}>{tiles}</Row>
    </Frame>
  );
}

/** "At 3:10 PM", or when the other kind was longer ago, "Poop 1d ago". */
function diaperNote(d: ReturnType<typeof lastDiaper>, now: number) {
  if (!d) return 'No diaper yet';
  if (d.other === null) return `At ${time(d.at)}`;
  return `${d.kind === 'pee' ? 'Poop' : 'Pee'} ${since(d.other, now)} ago`;
}

/** One of Today's since columns: the figure; then after a glyph of the last one, what it's since (or what's
 * running); then, when there's room, the clock time. */
function Column({
  value,
  glyph,
  glyphColor,
  second,
  line,
  lineColor,
  note,
  c,
}: {
  value: string;
  glyph: Glyph;
  glyphColor: string;
  second?: string;
  line: string;
  lineColor?: string;
  note: string | null;
  c: Palette;
}) {
  return (
    <FlexWidget style={{ flex: 1, width: 0, flexDirection: 'column' }}>
      <TextWidget
        text={value}
        maxLines={1}
        style={{ fontSize: 26, fontFamily: FONT, fontWeight: '600', color: hex(c.ink) }}
      />
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
        <G name={glyph} color={glyphColor} second={second} size={14} c={c} />
        <Space w={SPACE.part} />
        <Label text={line} color={lineColor ?? c.ink} size={13} weight="600" />
      </FlexWidget>
      {note !== null ? <Label text={note} color={c.secondary} size={12} /> : null}
    </FlexWidget>
  );
}

/** The hairline between columns, as on Today. */
function Rule({ c }: { c: Palette }) {
  return (
    <FlexWidget style={{ width: 1, height: 44, backgroundColor: hex(c.hairline), marginHorizontal: SPACE.inset }} />
  );
}

const DEFAULT: Size = { width: 260, height: 180 };

export function renderSinceLastFeed(s: WidgetState, size: Size = DEFAULT): WidgetRepresentation {
  const now = Date.now();
  const c = widgetPalettes();
  return {
    light: <SinceLastFeed s={s} now={now} c={c.light} size={size} />,
    dark: <SinceLastFeed s={s} now={now} c={c.dark} size={size} />,
  };
}
