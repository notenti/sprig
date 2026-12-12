import React from 'react';
import { FlexWidget, SvgWidget, TextWidget, type HexColor, type WidgetRepresentation } from 'react-native-android-widget';
import { sideName } from '../../data/model';
import type { Side } from '../../data/schema';
import { sideHeartSvg } from '../../ui/hearts';
import { solid, tint, type Palette } from '../../ui/palette';
import { widgetPalettes } from './palettes';
import { FINISH, LOG_BOTH, LOG_PEE, LOG_POOP, PAUSE, startAction } from '../actions';
import type { WidgetState } from '../snapshot';

// Like the iPhone's small Quick Log widget: start the side up next (or, during a feed,
// pause, resume and finish), and log a pee, poop or both. The diaper counts confirm a tap.

export const QUICK_LOG_NAME = 'QuickLog';

const FONT = 'AlloVariable';
const hex = (c: string) => c as HexColor;

type Look = 'solid' | 'tinted' | 'outline';

// The `ui` skill, as on Today: Start is solid (a strong tint at Midnight, through solid()), Resume tinted,
// the side that's running outlined.
function Pill({ action, label, a11y, color, look: kind, c, glyph }: { action: string; label: string; a11y: string; color: string; look: Look; c: Palette; glyph?: Side }) {
  const look = kind === 'solid' ? solid(c, color) : { fill: tint(color), ink: color };
  return (
    <FlexWidget
      clickAction={action}
      accessibilityLabel={a11y}
      style={{
        flex: 1,
        height: 'match_parent',
        backgroundColor: hex(look.fill),
        borderRadius: 14,
        ...(kind === 'outline' ? { borderWidth: 2, borderColor: hex(color) } : {}),
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {glyph && <SvgWidget svg={sideHeartSvg(glyph, look.ink === c.paper ? { left: c.paper, right: c.paper } : { left: c.pine, right: c.amber }, undefined, 15)} style={{ width: 15, height: 15, marginRight: 6 }} />}
      <TextWidget text={label} style={{ fontSize: 15, fontFamily: FONT, fontWeight: '600', color: hex(look.ink) }} />
    </FlexWidget>
  );
}

/** Pee and poop solid in their colors, as on Today; both (no color) on wash. */
function Diaper({ action, label, color, c }: { action: string; label: string; color: string | null; c: Palette }) {
  const look = color ? solid(c, color) : { fill: c.wash, ink: c.ink };
  return (
    <FlexWidget
      clickAction={action}
      accessibilityLabel={`Log ${label.toLowerCase()}`}
      style={{ flex: 1, height: 'match_parent', backgroundColor: hex(look.fill), borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}
    >
      <TextWidget text={label} style={{ fontSize: 14, fontFamily: FONT, fontWeight: '600', color: hex(look.ink) }} />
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
              <Pill action={PAUSE} label="Pause" a11y={`Pause ${sideName(side).toLowerCase()} side`} color={color(side)} look="outline" c={c} glyph={side} />
            ) : (
              <Pill action={startAction(side)} label="Resume" a11y={`Resume ${sideName(side).toLowerCase()} side`} color={color(side)} look="tinted" c={c} glyph={side} />
            )}
            <FlexWidget style={{ width: 6 }} />
            <FlexWidget
              clickAction={FINISH}
              accessibilityLabel="Finish the feed"
              style={{ width: 64, height: 'match_parent', backgroundColor: hex(solid(c, c.ink).fill), borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}
            >
              <TextWidget text="Done" style={{ fontSize: 14, fontFamily: FONT, fontWeight: '600', color: hex(solid(c, c.ink).ink) }} />
            </FlexWidget>
          </FlexWidget>
        ) : (
          <Pill action={startAction(side)} label={`Start ${sideName(side)}`} a11y={`Start ${sideName(side).toLowerCase()} side`} color={color(side)} look="solid" c={c} glyph={side} />
        )}
      </FlexWidget>
      <TextWidget
        text={`${plural(s.todayPee, 'pee')} · ${plural(s.todayPoop, 'poop')} today`}
        style={{ fontSize: 12, fontFamily: FONT, color: hex(c.secondary), marginTop: 6, marginBottom: 4 }}
      />
      <FlexWidget style={{ flex: 2, width: 'match_parent', flexDirection: 'row' }}>
        <Diaper action={LOG_PEE} label="Pee" color={c.rain} c={c} />
        <FlexWidget style={{ width: 6 }} />
        <Diaper action={LOG_POOP} label="Poop" color={c.bark} c={c} />
        <FlexWidget style={{ width: 6 }} />
        <Diaper action={LOG_BOTH} label="Both" color={null} c={c} />
      </FlexWidget>
    </FlexWidget>
  );
}

export function renderQuickLog(s: WidgetState): WidgetRepresentation {
  const c = widgetPalettes();
  return { light: <QuickLog s={s} c={c.light} />, dark: <QuickLog s={s} c={c.dark} /> };
}
