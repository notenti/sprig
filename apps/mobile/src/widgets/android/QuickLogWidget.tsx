import React from 'react';
import { FlexWidget, SvgWidget, TextWidget, type HexColor, type WidgetRepresentation } from 'react-native-android-widget';
import { sideName } from '../../data/model';
import type { Side } from '../../data/schema';
import { glyphSvg, type Glyph } from '../../ui/glyphs';
import { light, solid, tint, type Palette } from '../../ui/palette';
import { widgetPalettes } from './palettes';
import { FINISH, LOG_BOTH, LOG_PEE, LOG_POOP, PAUSE, startAction } from '../actions';
import type { WidgetState } from '../snapshot';

// Like the iPhone's small Quick Log widget: start the side up next (or, during a feed,
// pause, resume and finish), and log a pee, poop or both. The diaper counts confirm a tap.

export const QUICK_LOG_NAME = 'QuickLog';

const FONT = 'AlloVariable';
const hex = (c: string) => c as HexColor;

type Look = 'solid' | 'tinted';

/** A glyph as the widget draws it: the dark stroke weight on dark palettes, as in the app. */
function G({ name, color, size, c, second, above }: { name: Glyph; color: string; size: number; c: Palette; second?: string; above?: boolean }) {
  return <SvgWidget svg={glyphSvg(name, color, { size, dark: c !== light, second })} style={{ width: size, height: size, ...(above ? { marginBottom: 3 } : { marginRight: 6 }) }} />;
}

// As Today's side tiles and the iPhone widget: Start and the side that's running are solid (a strong tint
// and an outline at Midnight, through solid()), Resume tinted; play to start or resume, pause while running.
// `side` stacks the glyph over the label and names the side under it, as on Done beside it, where the
// pill shares the row: "Resume Left" on one line doesn't fit.
function Pill({ action, label, a11y, color, look: kind, c, glyph, side }: { action: string; label: string; a11y: string; color: string; look: Look; c: Palette; glyph: Glyph; side?: string }) {
  const above = side !== undefined;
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
        ...(kind === 'solid' && c.night ? { borderWidth: 1.5, borderColor: hex(color) } : {}),
        flexDirection: above ? 'column' : 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <G name={glyph} color={look.ink} size={above ? 16 : 17} c={c} above={above} />
      <TextWidget text={label} style={{ fontSize: 15, fontFamily: FONT, fontWeight: '600', color: hex(look.ink) }} />
      {above && <TextWidget text={side} style={{ fontSize: 12, fontFamily: FONT, color: hex(look.ink) }} />}
    </FlexWidget>
  );
}

/** Pee and poop solid in their colors with their glyphs, as on Today; both on wash, its glyph in both colors.
 * The glyph sits above the word, as on Today's small tiles: a third of a small widget is too narrow for both in a row. */
function Diaper({ action, label, color, glyph, c }: { action: string; label: string; color: string | null; glyph: Glyph; c: Palette }) {
  const look = color ? solid(c, color) : { fill: c.wash, ink: c.ink };
  return (
    <FlexWidget
      clickAction={action}
      accessibilityLabel={`Log ${label.toLowerCase()}`}
      style={{ flex: 1, height: 'match_parent', backgroundColor: hex(look.fill), borderRadius: 12, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
    >
      {color ? <G name={glyph} color={look.ink} size={16} c={c} above /> : <G name={glyph} color={c.rain} second={c.bark} size={16} c={c} above />}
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
              <Pill action={PAUSE} label="Pause" a11y={`Pause ${sideName(side).toLowerCase()} side`} color={color(side)} look="solid" c={c} glyph="pause" side={sideName(side)} />
            ) : (
              <Pill action={startAction(side)} label="Resume" a11y={`Resume ${sideName(side).toLowerCase()} side`} color={color(side)} look="tinted" c={c} glyph="play" side={sideName(side)} />
            )}
            <FlexWidget style={{ width: 6 }} />
            <FlexWidget
              clickAction={FINISH}
              accessibilityLabel="Finish the feed"
              style={{ width: 64, height: 'match_parent', backgroundColor: hex(solid(c, c.ink).fill), borderRadius: 14, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
            >
              <G name="check" color={solid(c, c.ink).ink} size={16} c={c} above />
              <TextWidget text="Done" style={{ fontSize: 14, fontFamily: FONT, fontWeight: '600', color: hex(solid(c, c.ink).ink) }} />
            </FlexWidget>
          </FlexWidget>
        ) : (
          <Pill action={startAction(side)} label={`Start ${sideName(side)}`} a11y={`Start ${sideName(side).toLowerCase()} side`} color={color(side)} look="solid" c={c} glyph="play" />
        )}
      </FlexWidget>
      <TextWidget
        text={`${plural(s.todayPee, 'pee')} · ${plural(s.todayPoop, 'poop')} today`}
        style={{ fontSize: 12, fontFamily: FONT, color: hex(c.secondary), marginTop: 6, marginBottom: 4 }}
      />
      <FlexWidget style={{ flex: 2, width: 'match_parent', flexDirection: 'row' }}>
        <Diaper action={LOG_PEE} label="Pee" color={c.rain} glyph="pee" c={c} />
        <FlexWidget style={{ width: 6 }} />
        <Diaper action={LOG_POOP} label="Poop" color={c.bark} glyph="poop" c={c} />
        <FlexWidget style={{ width: 6 }} />
        <Diaper action={LOG_BOTH} label="Both" color={null} glyph="peeAndPoop" c={c} />
      </FlexWidget>
    </FlexWidget>
  );
}

export function renderQuickLog(s: WidgetState): WidgetRepresentation {
  const c = widgetPalettes();
  return { light: <QuickLog s={s} c={c.light} />, dark: <QuickLog s={s} c={c.dark} /> };
}
