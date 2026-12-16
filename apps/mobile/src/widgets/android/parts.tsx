import React from 'react';
import { FlexWidget, SvgWidget, TextWidget, type HexColor } from 'react-native-android-widget';
import { glyphSvg, type Glyph } from '../../ui/glyphs';
import { light, solid, tint, type Palette } from '../../ui/palette';
import { SPACE } from '../../ui/space';

// Flex here is a LinearLayout weight: a whole number, shared after each child's own size, so a
// child that shares space has a zero size in that direction.
//
// The pieces both Android widgets are drawn from, after Today (the `ui` skill): paper, Allo, the
// since strip's columns and hairlines, and tiles with a glyph over a short word. A widget is a
// picture (react-native-android-widget renders it to a bitmap), redrawn on every change and every
// 30 minutes, so nothing on it ticks: a running feed shows when it started, not a timer.

export const FONT = 'AlloVariable';
export const hex = (c: string) => c as HexColor;

/** The launcher's own widget corner, and tiles concentric with it inside the padding. */
export const RADIUS = 24;
export const PAD = SPACE.inset;
export const GAP = SPACE.near;
export const TILE_RADIUS = RADIUS - PAD;
/** A tile's glyph, solo over its 14 dp word (1.5 ×, the spec in glyphs.ts), and the glyphs in a big
 * tile's title row: every widget button draws its glyph at this one size. */
export const TILE_GLYPH = 20;

/** Size in dp, from the widget's info; the default is a 2 × 2 or 3 × 2 widget on a phone. */
export type Size = { width: number; height: number };

export type Look = { fill: string; ink: string; border?: string };
/** The one main tap of a thing (Pee, Poop, Done): solid() gives a strong tint at Midnight. */
export const solidLook = (c: Palette, color: string): Look => solid(c, color);
/** Start and the running side: solid, and at Midnight outlined in the side's color, as on Today. */
export const sideLook = (c: Palette, color: string): Look => ({
  ...solid(c, color),
  border: c.night ? color : undefined,
});
export const tintedLook = (color: string): Look => ({ fill: tint(color), ink: color });
export const washLook = (c: Palette): Look => ({ fill: c.wash, ink: c.ink });

export function G({
  name,
  color,
  size,
  c,
  second,
}: {
  name: Glyph;
  color: string;
  size: number;
  c: Palette;
  second?: string;
}) {
  return (
    <SvgWidget svg={glyphSvg(name, color, { size, dark: c !== light, second })} style={{ width: size, height: size }} />
  );
}

/** One line of Allo; `fit` shrinks it to the width instead of cutting it off. */
export function Label({
  text,
  color,
  size = 13,
  weight = '400',
  fit,
}: {
  text: string;
  color: string;
  size?: number;
  weight?: '400' | '500' | '600' | '700';
  fit?: boolean;
}) {
  return (
    <TextWidget
      text={text}
      maxLines={1}
      truncate={fit ? undefined : 'END'}
      style={{
        fontSize: size,
        fontFamily: FONT,
        fontWeight: weight,
        color: hex(color),
        ...(fit ? { adjustsFontSizeToFit: true } : {}),
      }}
    />
  );
}

/**
 * A tile as on Today: its glyph above a short word, and under that, smaller, which side (for the
 * side tiles: "Start" over "Left"). Two colors make the glyph's second part (Both).
 */
export function Tile({
  action,
  a11y,
  look,
  glyph,
  label,
  sub,
  second,
  glyphColor,
  c,
  flex = 1,
}: {
  action: string;
  a11y: string;
  look: Look;
  glyph: Glyph;
  label: string;
  sub?: string;
  second?: string;
  /** The glyph's own color, when it differs from the word's (Both: rain and bark on wash, ink word). */
  glyphColor?: string;
  c: Palette;
  flex?: number;
}) {
  return (
    <FlexWidget
      clickAction={action}
      accessibilityLabel={a11y}
      style={{
        flex,
        width: 0,
        height: 'match_parent',
        backgroundColor: hex(look.fill),
        borderRadius: TILE_RADIUS,
        ...(look.border ? { borderWidth: 1.5, borderColor: hex(look.border) } : {}),
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <G name={glyph} color={glyphColor ?? look.ink} second={second} size={TILE_GLYPH} c={c} />
      <FlexWidget style={{ height: SPACE.part }} />
      <Label text={label} color={look.ink} size={14} weight="600" />
      {sub !== undefined && <Label text={sub} color={look.ink} size={11} weight="500" />}
    </FlexWidget>
  );
}

/** A gap; with `flex`, the rest of a column's height. */
export const Space = ({ w, h, flex }: { w?: number; h?: number; flex?: number }) => (
  <FlexWidget style={flex ? { flex, height: 0 } : { width: w ?? 0, height: h ?? 0 }} />
);

/** Tiles side by side with Today's gap between them. (The renderer can't draw fragments, so a row
 * takes an array.) */
export function Row({ height, flex, children }: { height?: number; flex?: number; children: React.ReactElement[] }) {
  return (
    <FlexWidget
      style={{
        flexDirection: 'row',
        width: 'match_parent',
        ...(flex ? { flex, height: 0 } : { height }),
      }}
    >
      {children.flatMap((child, i) => (i === 0 ? [child] : [<Space key={`gap${i}`} w={GAP} />, child]))}
    </FlexWidget>
  );
}

/** The widget's background: paper, the launcher's corner, the app opening on a tap between buttons. */
export function Frame({ c, children }: { c: Palette; children: React.ReactNode }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: hex(c.paper),
        borderRadius: RADIUS,
        padding: PAD,
        flexDirection: 'column',
      }}
    >
      {children}
    </FlexWidget>
  );
}

export const sideColor = (c: Palette, side: 'left' | 'right') => (side === 'left' ? c.pine : c.amber);
