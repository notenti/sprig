---
name: ui
description: Sprig's UI design system (Clear sight): which things get color, solid vs tinted vs wash vs outline, section headings, tiles, entry rows, type, spacing, Midnight. Use before building or restyling any screen, sheet, row, button or widget in apps/mobile, and when reviewing whether a piece of UI fits.
---

# Sprig's UI

Today is the reference screen: its Feed block, Diaper buttons and Today so far tiles are the
patterns below. When a rule here and an older screen disagree, the screen is wrong.

Everything comes from `src/ui/palette.ts` and `src/ui/theme.tsx` (the iPhone widget's copy is
`targets/widget/Theme.swift`, which must keep the same hex values). Never write a hex value, a
font family or an `rgba()` in a screen. Glyphs: follow the `icons` skill.

## 1. Color says what a thing is, and only six things have one

| Color | Means | Palette key |
| --- | --- | --- |
| Green | the left side | `pine` |
| Orange | the right side | `amber` |
| Blue | pee | `rain` |
| Brown | poop | `bark` |
| Pink | bottle | `heather` |
| Violet | a diaper or the potty (the act) | `iris` |

Everything else is ink: actions, pumping, a running timer, care and health (tummy time, bath,
medicine, temperature, growth, sleep), navigation, settings. The keys `moss`, `berry` and `clay`
still exist so old call sites keep working, but they are ink; don't reach for them to add color.
Iris is the act, rain and bark what came of it: Today's Diaper and Potty tiles, a dry diaper, a
sit on the potty, the Diapers and In the potty counts. A pee or poop diaper still shows its pee or
poop color, and a both diaper is those two together (the both glyph, or a pee-then-poop split),
never iris. An accident is ink. The fever and poop-color warnings stay as they are (`CLAUDE.md` › Data rules).

Use a color only where the thing itself is shown: its button, its count, its glyph, its bar in a
chart. Never for decoration, emphasis or "success". If you want something to stand out and it
isn't one of the six, make it bigger or heavier, or make it solid ink.

## 2. Four strengths of fill, from loudest to quietest

| Strength | How | Use it for |
| --- | --- | --- |
| **Solid** | `look={{ kind: 'solid', color }}`, label and glyph in `solid(c, color).ink` | The one tap that matters most for that thing: Start (the side up next), Pee, Poop, Done, a sheet's Save. At most one solid per thing on screen. |
| **Tinted** | `tint(color)` background (`look={{ kind: 'tinted', colors: [color] }}`), label in the color | The other choices of a colored thing (the other side, Bottle), a colored count tile, an entry badge. Only for the six colors: an ink tint is too close to wash to read. |
| **Wash** | `c.wash` background (`LineButton` default), ink label | A neutral action or container: Both, an ink count tile (Feeds, Sleep), a badge for an ink kind, Segmented and Choices tracks, the header's round buttons. |
| **Outline** | a 1.5–2 pt border in the color on a tint | Live state only: the side that's running. |

Solid ink (`solid(c, c.ink)`) is the action color when the action isn't one of the six things:
Done, Save, a page's one main button (Share PDF, Start sharing, Add), a switch that's on (track
`solid(c, c.ink).fill`, thumb `solid(c, c.ink).ink`), and a selected chip in a row of filter or
pick chips (foods); unselected chips are wash. A segmented control marks its
choice with paper on the wash track instead (`Segmented`, `Choices`).

Always go through `solid()`, never `backgroundColor: c.rain` by hand: at Midnight `solid()`
returns a strong tint instead, so no block of color lights a dark room.

## 3. Screens are sections, separated by hairlines, not cards

A section is `<Hairline />`, about 18 pt of space, then `SectionHead` (exported from
`src/features/today/Upcoming.tsx`), then its content.

- `SectionHead`: the title in `title2` weight 700, with an optional one-line sub in `subheadline`
  secondary that says the section's state in words ("Last fed at 7:23 PM", "Not logged yet",
  "Since midnight"). The sub is a status line, not a description of the section.
- The section's own controls sit on the heading row, right-aligned (Done and Discard while
  nursing). Don't float buttons over content.
- Rounded containers are for things you tap or for one figure (tiles, badges). A list of rows is
  never boxed: rows are separated by hairlines.
- Settings-like pages use `src/features/settings/Page.tsx`; sheets use
  `src/features/editor/Form.tsx` (header plus scroll view, nothing around them).

## 4. Tiles

- Corner `TILE` (16) for tiles, `CORNER` (10) for ordinary buttons and segmented tracks, a full
  circle for badges. Tiles in a row have an 8 pt gap.
- Big tap tiles are at least 96 pt tall (the Feed block's, Pee and Poop); a secondary bar is
  52 pt (Both); nothing tappable is under 44 × 44.
- A tile's label: glyph (`role="solo"` or `"lead"`) plus a short word, `title3` weight 600 for
  a big tile, `body` 600 for a bar.
- A count tile: label on top in `footnote` 600 (in the color, or secondary), the figure under it
  at 28 pt weight 600 with `figures`, tinted in its color or on wash (`Stat` in `Upcoming.tsx`).

## 5. Entry rows

Like `TodayRow`: a 44 pt round badge (tint of the entry's color for pee, poop and bottle,
otherwise wash) holding `EntryGlyph`; then the title in `subheadline` 600 and the detail in
`footnote` secondary; the time at the right in `body` 600 with `figures`. Rows are 11 pt
top and bottom, hairlines between them, and the whole row is the button.

A nursing feed adds its sides bar (pine and amber segments as long as each turn).

## 6. Type

- Allo for everything, through `Text` (`variant`, `weight`, `tone`, `figures`). Weights 400,
  500, 600, 700 only.
- Screen title `largeTitle` 700 (the pinned header shrinks it); section `title2` 700; tile
  label `title3` 600; row title `subheadline` 600; secondary lines `footnote`/`subheadline` in
  `tone="secondary"`.
- Any number that changes (times, counts, timers) gets `figures` so it doesn't jump.
- Copy is short, plain, sentence case, and says what a button does ("Start left", "Log pee").

## 7. Midnight, dark and motion

- Check every change in light, dark and Midnight. Midnight is black with warm text and dimmed
  colors; `solid()` turns solids into tints and text is drawn one weight heavier. Don't fight it
  with hand-picked colors.
- At Midnight only the side tiles (Start, the running side) get an outline, so the side still
  reads in the dark. Pee, Poop and Done stay plain strong tints.
- Motion is small (fades, a settle, a tile growing), runs on the UI thread with Reanimated and
  stops under Reduce Motion (`useReduceMotion`). Nothing pulses at Midnight.
- Tiles are solid things. When a row of tiles turns into other tiles (starting or finishing a feed,
  opening Diaper's results), it rides the belt in `src/ui/belt.tsx`: a tile never stretches, flattens,
  fades, turns or changes color; it only grows or shrinks evenly, so it keeps its shape; and the row is
  always exactly full, with nothing sliding in from outside it. The tiles a tap brings come in from the
  left and go back out to the left; the resting row leaves and comes back on the right.

## 8. Widgets, Live Activity and the feed notification

Everything the app draws outside itself is a small Today, with the same colors, fills, glyphs,
words and Midnight:

- Since Last (medium) and Android's Since last feed: Today's since strip (since feed and since diaper,
  each after its glyph, with a hairline between) over a row of tiles. Quick Log: the Feed tile over Pee, Poop and Both.
  While the potty is Today's big toilet tile, since diaper becomes since pee and the pee and poop tiles log a trip to the potty.
- A tile is a glyph over a short word. Between feeds the side tile says which side to start;
  during a feed the tiles become a remote (Pause or Resume, the other side, Done).
- A running feed is named one way everywhere: "Feeding · Left", or "Feeding · paused"
  (`feedingTitle` / `feedingLabel` in `src/data/model.ts`, `feedingLabel` in Swift).
- Android widgets are pictures and can't tick, so a feed shows when it started; iPhone widgets
  and the Live Activity show a live timer.
- Android widgets are drawn with the pieces in `src/widgets/android/parts.tsx`; iPhone's in
  `targets/widget/`.

## Checklist for a new or changed piece of UI

1. Does each color stand for one of the six things, and only where that thing is shown?
2. Is there at most one solid per thing, and is it the tap people make most?
3. Sections: hairline, `SectionHead` with a status sub, controls on the heading row?
4. Targets 44 pt or more; main tiles 96 pt; corners `TILE`/`CORNER`?
5. Rows: badge, title, detail, time on the right, hairlines between?
6. Only palette keys, `Text` variants and `Icon` glyphs; no hex, emoji or system icons?
7. Looked at in light, dark and Midnight, on iPhone and Android?
8. If Today changed, did the widgets, Live Activity and feed notification follow? (Re-cut
   Android's picker previews with `scripts/widget-preview.swift` if a widget's look changed.)
