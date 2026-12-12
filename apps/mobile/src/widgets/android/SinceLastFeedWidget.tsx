import React from 'react';
import { FlexWidget, TextWidget, type WidgetRepresentation } from 'react-native-android-widget';
import { since, time } from '../../data/format';
import { feedingTitle, sideName } from '../../data/model';
import type { Palette } from '../../ui/palette';
import { widgetPalettes } from './palettes';
import { FINISH, LOG_POOP, LOG_PEE, PAUSE, startAction } from '../actions';
import { lastFedAt, type WidgetState } from '../snapshot';
import { FONT, Frame, PAD, G, hex, Label, Row, sideColor, sideLook, solidLook, Space, Tile, tintedLook, type Size } from './parts';

export const WIDGET_NAME = 'SinceLastFeed';

// Today's since strip over a row of its buttons. Idle: start the side up next, log a pee or a poop.
// During a feed: pause or resume the side, Done, and pee and poop when there's room. The strip's
// times are as of the last redraw (every change, and every 30 minutes); a running feed shows the
// time it began instead, which doesn't go stale.
function SinceLastFeed({ s, now, c, size }: { s: WidgetState; now: number; c: Palette; size: Size }) {
  const n = s.nursing;
  const fed = lastFedAt(s);
  const bottleIsLatest = s.lastBottle !== null && s.lastBottle === fed;
  const tall = size.height >= 150;
  const wide = size.width >= 240;
  // Tiles as tall as the widget allows under the strip, up to Today's 96, at least a 48 tap.
  const tileHeight = Math.max(48, Math.min(96, size.height - 2 * PAD - (tall ? 20 : 0) - 52 - 12));
  const running = n?.runningSide ?? null;
  const side = n ? (n.runningSide ?? n.lastSide ?? s.nextSide) : s.nextSide;
  const pee = <Tile key="pee" action={LOG_PEE} a11y="Log pee" look={solidLook(c, c.rain)} glyph="pee" label="Pee" c={c} />;
  const poop = <Tile key="poop" action={LOG_POOP} a11y="Log poop" look={solidLook(c, c.bark)} glyph="poop" label="Poop" c={c} />;
  const tiles = n
    ? [
        running ? (
          <Tile key="side" action={PAUSE} a11y={`Pause ${sideName(side).toLowerCase()} side`} look={sideLook(c, sideColor(c, side))} glyph="pause" label="Pause" sub={sideName(side)} c={c} />
        ) : (
          <Tile key="side" action={startAction(side)} a11y={`Resume ${sideName(side).toLowerCase()} side`} look={tintedLook(sideColor(c, side))} glyph="play" label="Resume" sub={sideName(side)} c={c} />
        ),
        <Tile key="done" action={FINISH} a11y="Finish the feed" look={solidLook(c, c.ink)} glyph="check" label="Done" c={c} />,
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
      {/* The heading names what's running, as Today's strip does under the time: "Feeding · Left". */}
      {tall ? (
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
          {n ? <G name={running ? 'nursing' : 'pause'} color={running ? sideColor(c, running) : c.secondary} size={14} c={c} /> : null}
          {n ? <Space w={5} /> : null}
          <Label text={n ? feedingTitle(running) : 'Since last'} color={running ? sideColor(c, running) : c.secondary} size={13} weight="600" />
        </FlexWidget>
      ) : null}
      {tall ? <Space h={2} /> : null}
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', alignItems: 'center' }}>
        <Column
          value={n ? time(s.nursingStart ?? now) : fed === null ? '—' : since(fed, now)}
          label={n ? (tall ? 'Started' : feedingTitle(running)) : bottleIsLatest ? 'Bottle' : 'Feed'}
          mark={running && !tall ? sideColor(c, running) : undefined}
          c={c}
          flex={4}
        />
        <Rule c={c} />
        <Column value={since(s.lastPee, now)} label="Pee" c={c} />
        <Rule c={c} />
        <Column value={since(s.lastPoop, now)} label="Poop" c={c} />
      </FlexWidget>
      <Space flex={1} />
      <Row height={tileHeight}>{tiles}</Row>
    </Frame>
  );
}

/** One of Today's since columns: the figure, then what it's for, after the running side's mark. */
function Column({ value, label, mark, c, flex = 3 }: { value: string; label: string; mark?: string; c: Palette; flex?: number }) {
  return (
    <FlexWidget style={{ flex, width: 0, flexDirection: 'column' }}>
      <TextWidget text={value} maxLines={1} style={{ fontSize: 24, fontFamily: FONT, fontWeight: '600', color: hex(c.ink), adjustsFontSizeToFit: true }} />
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
        {mark ? <G name="nursing" color={mark} size={13} c={c} /> : null}
        {mark ? <Space w={4} /> : null}
        <Label text={label} color={c.secondary} size={12} />
      </FlexWidget>
    </FlexWidget>
  );
}

/** The hairline between columns, as on Today. */
function Rule({ c }: { c: Palette }) {
  return <FlexWidget style={{ width: 1, height: 36, backgroundColor: hex(c.hairline), marginHorizontal: 10 }} />;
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
