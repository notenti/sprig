import React from 'react';
import { FlexWidget, SvgWidget, TextWidget, type HexColor, type WidgetRepresentation } from 'react-native-android-widget';
import { sideName } from '../../data/model';
import type { Side } from '../../data/schema';
import { sideCupsSvg } from '../../ui/cups';
import { dark, light, type Palette } from '../../ui/palette';
import type { WidgetState } from '../snapshot';

// Port of the Swift app's small Quick Log widget: start the side up next (or, during a feed,
// pause, resume and finish), and log a pee, poop or both. The diaper counts confirm a tap.

export const QUICK_LOG_NAME = 'QuickLog';
export const START_LEFT = 'START_LEFT';
export const START_RIGHT = 'START_RIGHT';
export const PAUSE = 'PAUSE';
export const FINISH = 'FINISH';
export const LOG_BOTH = 'LOG_BOTH';
export { LOG_PEE, LOG_POOP } from './SinceLastFeedWidget';

const FONT = 'AlloVariable';
const hex = (c: string) => c as HexColor;
const startAction = (side: Side) => (side === 'left' ? START_LEFT : START_RIGHT);

function Pill({ action, label, a11y, color, filled, c, glyph }: { action: string; label: string; a11y: string; color: string; filled: boolean; c: Palette; glyph?: Side }) {
  return (
    <FlexWidget
      clickAction={action}
      accessibilityLabel={a11y}
      style={{
        flex: 1,
        height: 'match_parent',
        backgroundColor: hex(filled ? color : color + '21'),
        borderRadius: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {glyph && <SvgWidget svg={sideCupsSvg(glyph, { left: filled ? c.paper : c.pine, right: filled ? c.paper : c.amber })} style={{ width: 21, height: 11, marginRight: 6 }} />}
      <TextWidget text={label} style={{ fontSize: 15, fontFamily: FONT, fontWeight: '600', color: hex(filled ? c.paper : color) }} />
    </FlexWidget>
  );
}

function Diaper({ action, label, color, c }: { action: string; label: string; color: string; c: Palette }) {
  return (
    <FlexWidget
      clickAction={action}
      accessibilityLabel={`Log ${label.toLowerCase()}`}
      style={{ flex: 1, height: 'match_parent', backgroundColor: hex(color + '21'), borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}
    >
      <TextWidget text={label} style={{ fontSize: 14, fontFamily: FONT, fontWeight: '600', color: hex(c.ink) }} />
    </FlexWidget>
  );
}

function QuickLog({ s, c }: { s: WidgetState; c: Palette }) {
  const color = (side: Side) => (side === 'left' ? c.pine : c.amber);
  const n = s.nursing;
  const side = n ? (n.runningSide ?? n.lastSide ?? s.nextSide) : s.nextSide;
  const plural = (k: number, word: string) => `${k} ${word}${k === 1 ? '' : 's'}`;
  return (
    <FlexWidget
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: hex(c.paper), borderRadius: 22, padding: 10, flexDirection: 'column' }}
    >
      <FlexWidget style={{ flex: 3, width: 'match_parent', flexDirection: 'row' }}>
        {n ? (
          // A row, not a fragment: the widget renderer can't draw fragments.
          <FlexWidget style={{ flex: 1, height: 'match_parent', flexDirection: 'row' }}>
            {n.runningSide ? (
              <Pill action={PAUSE} label="Pause" a11y={`Pause ${sideName(side).toLowerCase()} side`} color={color(side)} filled c={c} glyph={side} />
            ) : (
              <Pill action={startAction(side)} label="Resume" a11y={`Resume ${sideName(side).toLowerCase()} side`} color={color(side)} filled={false} c={c} glyph={side} />
            )}
            <FlexWidget style={{ width: 6 }} />
            <FlexWidget
              clickAction={FINISH}
              accessibilityLabel="Finish the feed"
              style={{ width: 64, height: 'match_parent', backgroundColor: hex(c.wash), borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}
            >
              <TextWidget text="Done" style={{ fontSize: 14, fontFamily: FONT, fontWeight: '600', color: hex(c.ink) }} />
            </FlexWidget>
          </FlexWidget>
        ) : (
          <Pill action={startAction(side)} label={`Start ${sideName(side)}`} a11y={`Start ${sideName(side).toLowerCase()} side`} color={color(side)} filled c={c} glyph={side} />
        )}
      </FlexWidget>
      <TextWidget
        text={`${plural(s.todayPee, 'pee')} · ${plural(s.todayPoop, 'poop')} today`}
        style={{ fontSize: 12, fontFamily: FONT, color: hex(c.secondary), marginTop: 6, marginBottom: 4 }}
      />
      <FlexWidget style={{ flex: 2, width: 'match_parent', flexDirection: 'row' }}>
        <Diaper action="LOG_PEE" label="Pee" color={c.rain} c={c} />
        <FlexWidget style={{ width: 6 }} />
        <Diaper action="LOG_POOP" label="Poop" color={c.bark} c={c} />
        <FlexWidget style={{ width: 6 }} />
        <Diaper action={LOG_BOTH} label="Both" color={c.secondary} c={c} />
      </FlexWidget>
    </FlexWidget>
  );
}

export function renderQuickLog(s: WidgetState): WidgetRepresentation {
  return { light: <QuickLog s={s} c={light} />, dark: <QuickLog s={s} c={dark} /> };
}
