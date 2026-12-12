import React from 'react';
import { FlexWidget, SvgWidget, TextWidget, type HexColor, type WidgetRepresentation } from 'react-native-android-widget';
import { duration, time } from '../../data/format';
import { feedingTitle, sideName } from '../../data/model';
import { glyphSvg, type Glyph } from '../../ui/glyphs';
import { light, solid, type Palette } from '../../ui/palette';
import { widgetPalettes } from './palettes';
import { LOG_PEE, LOG_POOP } from '../actions';
import { lastFedAt, type WidgetState } from '../snapshot';

export const WIDGET_NAME = 'SinceLastFeed';

const FONT = 'AlloVariable';
const hex = (c: string) => c as HexColor;

/** The widget is a picture redrawn on changes and every 30 minutes, so it shows a clock time
 * ("fed 2:15 PM") next to the elapsed time it had when drawn. */
function SinceLastFeed({ s, now, c }: { s: WidgetState; now: number; c: Palette }) {
  const fed = lastFedAt(s);
  const sides = { left: c.pine, right: c.amber };
  const nursing = s.nursing;
  const side = nursing?.runningSide ?? s.nextSide;
  // A paused feed is grey with the pause glyph, as on the iPhone widget; otherwise the side's color.
  const paused = nursing !== null && nursing.runningSide === null;
  const lineColor = paused ? c.secondary : sides[side];
  const title = nursing ? feedingTitle(nursing.runningSide) : `Start ${sideName(s.nextSide).toLowerCase()} next`;
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: hex(c.paper),
        borderRadius: 22,
        padding: 14,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
        <TextWidget text={nursing ? 'Feed started' : 'Since last feed'} style={{ fontSize: 13, fontFamily: FONT, color: hex(c.secondary) }} />
        <TextWidget
          text={fed === null && !nursing ? 'No feeds yet' : duration((now - (nursing ? (s.nursingStart ?? nursing.runningSince ?? now) : fed!)) / 1000)}
          style={{ fontSize: 28, fontFamily: FONT, fontWeight: '600', color: hex(c.ink) }}
        />
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
          <SvgWidget svg={glyphSvg(paused ? 'pause' : 'nursing', lineColor, { size: 16, dark: c !== light })} style={{ width: 16, height: 16, marginRight: 6 }} />
          <TextWidget text={title} style={{ fontSize: 14, fontFamily: FONT, fontWeight: '600', color: hex(lineColor) }} />
        </FlexWidget>
        <TextWidget
          text={fed !== null ? `Fed ${time(fed)} · ${s.todayFeeds} today` : ' '}
          style={{ fontSize: 12, fontFamily: FONT, color: hex(c.secondary) }}
        />
      </FlexWidget>
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent' }}>
        <DiaperButton action={LOG_PEE} label="Log pee" color={c.rain} glyph="pee" c={c} />
        <FlexWidget style={{ width: 8 }} />
        <DiaperButton action={LOG_POOP} label="Log poop" color={c.bark} glyph="poop" c={c} />
      </FlexWidget>
    </FlexWidget>
  );
}

/** Pee and poop solid in their colors with their glyphs, as on Today. */
function DiaperButton({ action, label, color, glyph, c }: { action: string; label: string; color: string; glyph: Glyph; c: Palette }) {
  const look = solid(c, color);
  return (
    <FlexWidget
      clickAction={action}
      accessibilityLabel={label}
      style={{
        flex: 1,
        backgroundColor: hex(look.fill),
        borderRadius: 12,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <SvgWidget svg={glyphSvg(glyph, look.ink, { size: 15, dark: c !== light })} style={{ width: 15, height: 15, marginRight: 6 }} />
      <TextWidget text={label} style={{ fontSize: 14, fontFamily: FONT, fontWeight: '600', color: hex(look.ink) }} />
    </FlexWidget>
  );
}

export function renderSinceLastFeed(s: WidgetState, now = Date.now()): WidgetRepresentation {
  const c = widgetPalettes(new Date(now));
  return {
    light: <SinceLastFeed s={s} now={now} c={c.light} />,
    dark: <SinceLastFeed s={s} now={now} c={c.dark} />,
  };
}
