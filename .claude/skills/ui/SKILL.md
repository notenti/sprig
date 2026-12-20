---
name: ui
description: Sprig's UI design system (Clear sight): which things get color, solid vs tinted vs wash vs outline, section headings, spacing (SPACE tokens), tiles, entry rows, type, Midnight, and how things reveal more (they unfold in place). Use before building or restyling any screen, sheet, row, button or widget in apps/mobile, and when reviewing whether a piece of UI fits.
---

# Sprig's UI

Today is the reference screen: its Feed block, Diaper buttons and Today so far tiles are the
patterns below. When a rule here and an older screen disagree, the screen is wrong.

Everything comes from `src/ui/palette.ts` and `src/ui/theme.tsx` (the iPhone widget's copy is
`targets/widget/Theme.swift`, which must keep the same hex values), and space from `src/ui/space.ts`
(§4). Never write a hex value, a font family, an `rgba()` or a number for space in a screen. Glyphs: follow the `icons` skill.

## 1. Color says what a thing is, by family

| Color     | Means                                                        | Palette key |
| --------- | ------------------------------------------------------------ | ----------- |
| Green     | the left side                                                | `pine`      |
| Orange    | the right side                                               | `amber`     |
| Pink      | bottle, and the rest of feeding: pumping, solids             | `heather`   |
| Blue      | pee                                                          | `rain`      |
| Brown     | poop                                                         | `bark`      |
| Violet    | a diaper or the potty (the act)                              | `iris`      |
| Deep blue | sleep (a true blue, kept clear of pee and iris)              | `dusk`      |
| Aqua      | care and play: tummy time, bath (lighter than pine and rain) | `tide`      |

Health (medicine, temperature, growth, vaccines, questions), actions, a running timer, navigation and settings
are ink. A running tummy-time card on Today stays ink; a running sleep lives in Today's Sleep section, outlined in its blue, as a running feed is in Feed. There are no
color keys for them: use `ink`. Every color is named for what it does (`ink`, `secondary`, `tertiary`) or for its
family; never add a second name for the same value.
Iris is the act, rain and bark what came of it: Today's Diaper and Potty tiles, a dry diaper, a
sit on the potty, the Diapers and In the potty counts. A pee or poop diaper still shows its pee or
poop color, and a both diaper is those two together (the pee-then-poop split on a badge), never iris. An accident
is ink. The fever and poop-color warnings stay as they are (`CLAUDE.md` › Data rules).

**Glyphs are ink.** In rows, lists, the + sheet, Shortcuts and Together's since strip, a glyph is drawn in ink and its
color is the round badge behind it (`badge(c, color)`, `EntryBadge`, `kindColor`). A badge is stronger than
`tint` (each palette's `badgeAlpha`, strongest in dark): with the glyph ink, the badge alone says what it is. Only a big colored tile keeps its
glyph in the tile's color (Today's Feed and Diaper blocks, a diaper editor's pick buttons, Bedside).

The hues were chosen so every pair stays apart for colorblind parents (Machado simulations of deutan, protan and
tritan, ΔE in Lab): a gold for sleep was tried and dropped, as it all but matched the right side's orange, and a
first navy and teal were dropped in the simulator (teal read as left green and pee, navy went violet in dark). Check a
new color the same way before adding one; past about nine hues, colors stop meaning anything.

Use a color only where the thing itself is shown: its button, its count, its badge, its bar in a
chart. Never for decoration, emphasis or "success". If you want something to stand out and it
isn't one of the families, make it bigger or heavier, or make it solid ink.

## 2. Four strengths of fill, from loudest to quietest

| Strength    | How                                                                                         | Use it for                                                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Solid**   | `look={{ kind: 'solid', color }}`, label and glyph in `solid(c, color).ink`                 | The one tap that matters most for that thing: Start (the side up next), Pee, Poop, Done, a sheet's Save. At most one solid per thing on screen.                            |
| **Tinted**  | `tint(color)` background (`look={{ kind: 'tinted', colors: [color] }}`), label in the color | The other choices of a colored thing (the other side, Bottle), a colored count tile, an entry badge. Only for the family colors: an ink tint is too close to wash to read. |
| **Wash**    | `c.wash` background (`LineButton` default), ink label                                       | A neutral action or container: Both, an ink count tile (Feeds, Sleep), a badge for an ink kind, Segmented and Choices tracks, the header's round buttons.                  |
| **Outline** | a 1.5–2 pt border in the color on a tint                                                    | Live state only: the side that's running.                                                                                                                                  |

Solid ink (`solid(c, c.ink)`) is the action color when the action isn't one of the colored things:
Done, Save, a page's one main button (Share PDF, Start sharing, Add), a switch that's on (track
`solid(c, c.ink).fill`, thumb `solid(c, c.ink).ink`), and a selected chip in a row of filter or
pick chips (foods); unselected chips are wash. A segmented control marks its
choice with paper on the wash track instead (`Segmented`, `Choices`).

Always go through `solid()`, never `backgroundColor: c.rain` by hand: at Midnight `solid()`
returns a strong tint instead, so no block of color lights a dark room.

## 3. Screens are sections, separated by hairlines, not cards

A section is `<Hairline />`, `SPACE.section` (20) of space, then `SectionHead` (exported from
`src/features/today/Upcoming.tsx`, `SPACE.inset` above its content), then its content, then `SPACE.section` again
before the next hairline (§4).

- `SectionHead`: the title in `title2` weight 700, with an optional one-line sub in `subheadline`
  secondary that says the section's state in words ("Last fed at 7:23 PM", "Not logged yet",
  "Since midnight"). The sub is a status line, not a description of the section.
- The section's own controls sit on the heading row, right-aligned (Done and Discard while
  nursing). Don't float buttons over content.
- Today's Feed, Diaper and Sleep each open with their last one, as an entry row (`SectionHead inline` with `since`
  and `mark`): the last one's badge (its glyph and family color: a bottle heather, pee rain, poop bark, potty iris,
  a sleep dusk; a nursing feed on a wash, as it may be both sides; outlined while it runs; the section's own glyph on
  a wash before anything is logged), the title, and on the title's line the time since, big (`title`), with its word
  ("1h 32m ago", "48m ago", "2h 43m awake"). Under them, across the whole width, one footnote line says when it was
  and what ("Left then right at 8:49 AM", "Pee at 9:33 AM, poop 5h ago", "Woke at 7:28 PM from a 1h 12m nap"). Those
  three (how long since, when, what) are the heading's job. There's no separate since strip: one place per section
  says how it stands. A control (Done, Cancel, Undo) takes the figure's place at the right while the line stays; the
  title's line keeps the figure's height, so nothing moves. A big tile's second line says why that button or what's
  next ("Where you left off", "Likely 1:10–2:05 PM", "Usually 8:07 PM"), never the heading's figure again, and only
  when it tells something: no line at all rather than "Not yet", "No feeds yet", "First feed" or a count of a list
  that's right there. Nothing logged yet is said by an empty space, not a status line.
- Rounded containers are for things you tap or for one figure (tiles, badges). A list of rows is
  never boxed: rows are separated by hairlines.
- Sheets use `src/features/editor/Form.tsx` (header plus scroll view, nothing around them).
- **Settings pages are the one place rows are boxed.** `SettingsPage grouped` puts them on a quieter ground (wash in
  light, the page's black in dark and Midnight) and `SettingsGroup` gathers a few rows on a soft panel (`PANEL`
  corners, a thin seam of ground between rows, `SPACE.apart` between panels). No headings on Settings itself: the
  panels group by space. A page with more than one kind of thing may label a panel (small, grey, above it). Rows:
  `SettingsRow` opens a page and shows what it's set to on the right; `SettingsChoice` is a pick from a few (the title,
  the choice under it, a tap opens the system menu at the row), never a segmented control; `SettingsSwitch` a switch
  with an optional line saying what it does. What's on a panel in dark draws one step up (`RaisedScope`: wash and
  hairline fills step up), so a button or switch still shows on it. Settings opens with the baby's card (face, name,
  age, shared), like an account.

## 4. Space: closer means it belongs together

Space is how a parent sees, at a glance and without reading, what goes with what (Gestalt's proximity: the eye
groups whatever sits close). So space is never picked by eye for one screen. It comes from one scale, and the step
is chosen by how closely the two things it separates belong together.

**The scale.** Every padding, margin and gap is a token from `src/ui/space.ts` (`SPACE`, also exported from
`theme.tsx`), all multiples of 4:

| Token     | pt  | Between                                                                                                     |
| --------- | --- | ----------------------------------------------------------------------------------------------------------- |
| `part`    | 4   | pieces of one thing: a title and its sub line, a glyph and its word, a label and its field                  |
| `near`    | 8   | things that belong together: tiles, chips and buttons side by side, a note under what it's about            |
| `inset`   | 12  | inside a control or row: a button's or field's padding, a row's top and bottom, a badge and its row's words |
| `group`   | 16  | groups inside one section, a tile's or pill's sides, and a sheet header's top                               |
| `section` | 20  | each side of a section's hairline                                                                           |
| `screen`  | 20  | the screen's left and right edge                                                                            |
| `apart`   | 24  | a new part of a page or sheet with no hairline to mark it                                                   |
| `end`     | 32  | under the last thing on a page                                                                              |

**Picking one.** Name the relationship first, then take its token:

1. Are they pieces of one thing (a title and its sub, a glyph and its word)? `part`.
2. Are they like things side by side, or a note about the thing above it? `near`.
3. Is it the room between a control's or row's edge and what's inside it? `inset` (a small pill's top and bottom is
   `near`; a tile's or pill's sides are `group`).
4. Are they separate groups inside one section (a list and the button under it, a form's fields and its footnote)? `group`.
5. Are they separate sections? A hairline with `section` on each side. On a page with no hairlines, `apart`.
6. The screen's edges are `screen`; the end of a page is `end`, added to the safe area where there is one
   (`insets.bottom + SPACE.end`).

**The rules.**

- **Nesting steps outwards.** The space inside a group is always smaller than the space around it, at every level:
  a title and its sub (`part`) sit closer than a heading sits to its content (`inset`), the tiles in a row closer
  than the row is to the next group, and that group closer than the next section. If something reads as belonging
  to the wrong neighbour, the space is wrong; fix it by stepping the scale, not with an in-between number.
- **A filled shape's edge groups by itself.** A tile, button, field or pill has a visible edge, so its own padding
  may be more than the gap to its siblings: tiles in a row are `near` apart with `group` sides, buttons `near`
  apart with `inset` top and bottom. That isn't a break in the rule above; inside the shape it holds again (a
  tile's glyph and word are `part`, less than its padding).
- **A section's hairline doubles the space.** A section is `section` on each side of its hairline, 40 in all, more
  than twice anything inside a section. Without a hairline, `apart` (24) still outweighs anything inside a group.
  A hairline that isn't a section break (between entry rows, between the menu's groups of places) doesn't get
  `section`: it sits in the rows' own `inset`, or has `near` either side.
- **One token per relationship, everywhere.** The same kind of thing gets the same space on every screen: every
  entry row is `inset` top and bottom with its badge `inset` from its words, every pill of a kind has the same
  padding. When two disagree, one is wrong.
- **What lines up with space is built from it.** A row's hairline starts where its words do: `ROW_TEXT` (44 pt
  badge + `inset`) or `GLYPH_ROW_TEXT` (lead glyph + `inset`), never a typed number. A negative margin that takes
  space back is a token too (`-SPACE.screen` to run a strip to the screen's edge).
- **Dense isn't a reason for odd numbers.** Something denser steps down the scale (a compact control uses `near` where
  the full one uses `inset`); it never goes to 6 or 10.
- **Not space:** sizes (a 44 pt target, a `TILE_H` tile, a badge), corners (`TILE`, `CORNER`) and the marks inside a
  drawing, which follow the drawing's own grid (the sides bar's 2 pt seams, the since strip's tiny bar chart, a
  glyph's parts in the `icons` skill). A line that lays out a drawing says so with a `/* drawn: … */` comment.
- **Everywhere Sprig draws.** The same scale runs through all of it:
  - Android's widgets: `SPACE` itself (`src/widgets/android/parts.tsx`: `PAD` is `inset`, `GAP` is `near`).
  - The iPhone widgets, Lock Screen widgets and Live Activity: `Space` in `targets/widget/Theme.swift`, the same
    values (`.padding(Space.inset)`, `HStack(spacing: Space.part)`). Lock Screen widgets are tiny: where a step
    doesn't fit, lines of one block go to 0 (their own leading separates them), never to 1 to 3.
  - The PDF report's CSS: `${SPACE.inset}px`.
  - The website (`apps/web/public/site.css`): `var(--space-inset)`, plus three steps only a web page needs for its
    big blocks: `--space-block` 48 (columns, a grid under its heading), `--space-band` 72 (a band's top and bottom)
    and `--space-stage` 96 (under the hero).

`npm test` (`scripts/space.mts`) fails on a bare number in a padding, margin, gap or spacer view, in a SwiftUI
`spacing:`, `.padding()` or `Spacer(minLength:)`, or in the website's CSS; on a token that isn't a multiple of 4;
and when `Theme.swift` or `site.css` stops matching `space.ts`. A new token is a change to the scale, not a fix for one screen: add one only when a new
kind of relationship needs it, and say which in `space.ts`.

## 5. Tiles

- Corner `TILE` (16) for tiles, `CORNER` (10) for ordinary buttons and segmented tracks, `PILL` for
  a pill, half its size for a circle (badges). A box that holds controls (an unfolded half, a running timer's card,
  the medicine panel) is `PANEL` (26): a control's `CORNER` plus the `SPACE.group` around it, so nested corners run
  parallel. Nothing else: no corner is picked by eye. Tiles in a row are `SPACE.near` (8) apart.
- Today's big tap tiles are `TILE_H` (76 pt: Feed, Diaper, Sleep), and their sections sit `SPACE.group` from the
  hairlines, so three stack without the top feeling heavy; a secondary bar is
  52 pt (Both); nothing tappable is under 44 × 44.
- A tile's label: glyph (`role="solo"` or `"lead"`) plus a short word, `title3` weight 600 for
  a big tile, `body` 600 for a bar.
- A count tile: label on top in `footnote` 600 (in the color, or secondary), the figure under it
  at 28 pt weight 600 with `figures`, tinted in its color or on wash (`Stat` in `Upcoming.tsx`).

## 6. Entry rows

Like `TodayRow`: a 44 pt round badge (tint of the entry's color for pee, poop and bottle,
otherwise wash) holding `EntryGlyph`; then the title in `subheadline` 600 and the detail in
`footnote` secondary; the time at the right in `body` 600 with `figures`. The badge is `SPACE.inset` from the
words, rows are `SPACE.inset` top and bottom, hairlines between them start under the words (`ROW_TEXT`), and the
whole row is the button.

A nursing feed adds its sides bar (pine and amber segments as long as each turn).

## 7. Type

- Allo for everything, through `Text` (`variant`, `weight`, `tone`, `figures`). Weights 400,
  500, 600, 700 only. Sizes are the variants' only (`TextSize`; the type check refuses any other number):
  34 screen title, 28 big figure, 22 section, 20 tile label, 17 body, 15 row, 13 secondary, and 12 for charts'
  axes and legends. Bedside's 88 is the one exception. Hierarchy can also come from tone: a lighter neutral
  before a bigger size.
- Screen title `largeTitle` 700 (the pinned header shrinks it); section `title2` 700; tile
  label `title3` 600; row title `subheadline` 600; secondary lines `footnote`/`subheadline` in
  `tone="secondary"`.
- Any number that changes (times, counts, timers) gets `figures` so it doesn't jump.
- Copy is short, plain, sentence case, and says what a button does ("Start left", "Log pee").
- No middle dots (" · ") in copy. Two facts on a line are a sentence: a comma and plain words
  ("Given at 8:10 PM, next at 2:10 AM", "3 bags, 12 oz"). A count in a heading is said in words ("3 to ask").

## 8. Midnight, dark and motion

- Check every change in light, dark and Midnight. Midnight is black with warm text and dimmed
  colors; `solid()` turns solids into tints and text is drawn one weight heavier. Don't fight it
  with hand-picked colors.
- At Midnight only the side tiles (Start, the running side) get an outline, so the side still
  reads in the dark. Pee, Poop and Done stay plain strong tints.
- Motion is small (fades, a settle, a tile growing), runs on the UI thread with Reanimated and
  stops under Reduce Motion (`useReduceMotion`). Nothing pulses at Midnight. `docs/motion.md` has the
  rest: every tappable thing answers through `Press`, figures change through `Rolling`, a list's rows
  through `useArrivals`, a save shows in its section's heading (`SectionHead saved`), springs are
  named tokens in `src/ui/physics.ts` and buzzes are words in `src/ui/haptics.ts`. `npm test` checks it.
- Tiles are solid things. When a row of tiles turns into other tiles (starting or finishing a feed,
  opening Diaper's results), it rides the belt in `src/ui/belt.tsx`: a tile never stretches, flattens,
  fades, turns or changes color; it only grows or shrinks evenly, so it keeps its shape; and the row is
  always exactly full, with nothing sliding in from outside it. The tiles a tap brings come in from the
  left and go back out to the left; the resting row leaves and comes back on the right.

## 9. Revealing more: things unfold in place

When something on screen has more to show (a running sleep's start, how it's going, a nursing side's
start), the thing itself opens up. It doesn't send you to a sheet that rises from the bottom. You
hold it, and it grows its own lower half with the controls. You finish, and it folds back up. It
should feel like the card had that half inside it all along.

- **The same surface, one shape.** The revealed half is the held thing's own fill, not a new panel,
  and nothing sits between the two: no rule, no divider, nothing that shows before the half does. On
  the ink sleep card the controls are light on ink: white ticks, chips in white at 12 %, and the
  picked chip solid paper.
  - A tile can't grow, because the row's footprint is fixed (section 8). So its half grows under the
    row as one shape with the tile (`UnderPanel`), like a drop.
  - First the tile seems to stretch: its rounded bottom corners move down, still round. Then the
    drop spreads sideways under the row, the tile's sides flaring out with concave curves into a
    panel of the same fill. Solid Poop becomes one solid brown shape; a tinted Right one tinted shape.
  - The tile's own bottom corners square off on the same frames as the drop deepens (`Box` inside
    `JoinedTo`), so no corner ever snaps.
  - A tile flush with the row's edge runs straight down that side.
  - The controls are clipped to the shape as it spreads, so nothing shows outside it.
  - It's one SVG path, redrawn every frame from the height, never abutting views: no seam (Android
    shows one) and no doubled tint.
  - Never a notch or chevron pointing at the tile, and never a panel in a different fill.
- **It grows on a spring, and nothing else moves first.**
  - Only the height changes, from 0 to the content's own height, on the tiles' spring (section 8:
    about 6 % over, settled in about 420 ms). That little overshoot is what makes it feel alive.
  - The content is already laid out and the edge simply uncovers it, clipped. Nothing fades or
    slides in from elsewhere.
  - Everything below rides down with it. The top half (glyph, title, clock) doesn't move.
- **The button says what it does now.** The action that sat on the thing turns into the way out:
  Woke up becomes Done. On a tile, its play, pause or result glyph rolls to a chevron pointing up
  (`FoldGlyph`).
  - The chevron only folds. One thing does the action: the half's own button (Start right at
    2:46 PM, Log pee at 1:20 PM). A check on the tile that also confirmed was tried and dropped: two
    ways to do it, and nobody could tell what the check did.
  - Keep the button anyway: it's the one place that spells out what will happen.
  - A tap on any other tile of the row folds the half without doing anything.
  - It's the same pill, at the same size and place. The old word rolls up and out while the new one
    rolls up from below, clipped by the pill, over about 220 ms.
  - There's one action per state, and Done (or another hold) folds the half back along the same
    path.
- **A tap is only a tap.**
  - Nothing shows while the finger is down: a tap is just a tap, and nothing on the page moves
    before the hold lands. (A glimpse growing under the finger was tried and dropped: even drawn
    over the gap, it read as the tap starting something.)
  - At about 450 ms a firm haptic lands and the unfold starts.
  - Moving more than about 10 pt before that cancels it, because that's a scroll.
  - Nothing that opens when held dims or shrinks when pressed: the haptic and the unfold are the feedback.
- **Taught once, where it would have helped.** Long-press can't be seen, so it isn't labelled on
  every tile. When someone does the long way what a hold does (moves a diaper's time back in its
  editor, or a feed's start), the section's status line says once, the next time Today shows, "Next
  time, hold Pee or Poop to log it earlier". Then never again (`src/data/tips.ts`).
- **Ending says so, then folds away.** When a running thing is stopped from its card (Woke up,
  Stop), it doesn't vanish.
  - It's saved the moment it's tapped.
  - The card stays about a second: its clock stops, its title turns to the past ("Slept from 1:40 PM")
    and the pill rolls to a check with how long it lasted.
  - Then the card folds up from the bottom, critically damped (`FoldAway`), and what's below rides up
    into its place.
- **Changes save as they're made.** An unfolded thing is live, so there's no Save. Folding it is
  only putting it away.
- **Time reads left to right.** A time control in a reveal is the ruler (`TimeRuler`): earlier is
  to the left, and the start as it was (or now) is at the right end.
  - You drag the marker left to go back, and the stretch it adds fills in.
  - A tick for every minute and a taller one every 5, with a selection haptic per minute and a
    light impact on each 5.
- **Reduce Motion** keeps all of it but drops the travel: the height snaps open and the words swap
  without rolling.
- **What stays a sheet.** A sheet is still right for a whole form: adding an entry from the
  - sheet, or editing a saved one in full by holding its row. Nothing on Today raises a sheet
    when it's held. The reveal is for the few things you
    change while something is happening, on the thing that's happening.
- **In code**, with Reanimated on the UI thread:
  - measure the half with `onLayout` and spring its container's height with `withSpring(h, SPRING)`
    (`src/ui/unfold.tsx`), with `overflow: 'hidden'`;
  - roll a label with two stacked `Text`s in a clipped box, each animating `translateY` between
    `0` and `±100 %` of the line height.
  - The pieces are in `src/ui/unfold.tsx`: `Unfold`, `Roll`, `useHold` (with its `charge`, the
    growth), `UnderPanel`, `Box` and `JoinedTo`, and `useLinger` (keeps the tile
    joined until the fold has finished). `EarlierPanel` and
    `StartedRuler` in `src/features/today/Unfolds.tsx` are the halves Today uses.

## 10. Widgets, Live Activity and the feed notification

Everything the app draws outside itself is a small Today, with the same colors, fills, glyphs,
words and Midnight:

- Since Last (medium) and Android's Since last feed: a since strip (since feed and since diaper,
  each after its glyph, with a hairline between) over a row of tiles. Quick Log: the Feed tile over Pee, Poop and Both.
  While the potty is Today's big toilet tile, since diaper becomes since pee and the pee and poop tiles log a trip to the potty.
- A tile is a glyph over a short word. Between feeds the side tile says which side to start;
  during a feed the tiles become a remote (Pause or Resume, the other side, Done).
- A running feed is named one way everywhere: "Feeding left", or "Feeding paused"
  (`feedingTitle` / `feedingLabel` in `src/data/model.ts`, `feedingLabel` in Swift).
- Android widgets are pictures and can't tick, so a feed shows when it started; iPhone widgets
  and the Live Activity show the feed's time. Outside the app that time always says its units, in the since
  strip's notation: "3m 2s", "1h 2m", or "3m" where there's no room; never a bare 3:02, which beside the phone's
  clock reads as a time of day. The Live Activity and island tick by the second; Home and Lock Screen widgets
  can't, so they show minutes, moved on by their minute-by-minute timeline. Today keeps the stopwatch, since its
  tile says what the number is.
- Android widgets are drawn with the pieces in `src/widgets/android/parts.tsx`, on the app's `SPACE` tokens;
  iPhone's in `targets/widget/`, on the same scale through `Space` in `Theme.swift` (§4).

## 11. One way to do each thing

Sprig should feel made by one hand. When a screen needs one of these, it uses the shared piece, never a copy of it:

| Need                                 | Use                                                                                                                                                                         |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Are you sure?"                      | `confirm()` (`src/ui/confirm.ts`): "Delete this feed?", an optional line, then Cancel and the action in full ("Delete feed")                                                |
| Delete or untick in an editor        | `DeleteButton` (`what`, and `verb` for Untick): trash glyph and words, asks first                                                                                           |
| A round glyph button (header, sheet) | `RoundButton`: 44 pt, wash; `prominent` for Save                                                                                                                            |
| A control on a section heading's row | `HeadButton` (Done is `solid`, Undo, Edit) and `TrashButton`; never a hand-styled `LineButton`                                                                              |
| Taking something back                | Undo for `UNDO_MS` (8 s, `src/ui/countdown.tsx`) with the `CountdownRing` on its button (not on a half-width Shortcuts tile: no room). Keep sleeping is the one longer wait |
| A list row's lead                    | `GlyphBadge` (44 pt, ink glyph on its badge or wash), title `subheadline` 600, detail `footnote` secondary, `inset` rows                                                    |
| An on/off switch                     | `Toggle` (Sprig's colors, and it clicks)                                                                                                                                    |
| A pick in a row of chips             | `Choices` / `ManyChoices` / `Segmented` (each clicks, `haptic.select`)                                                                                                      |
| A length of time in words            | `duration()`: "10m", "1h 30m", never "10 min", "1 h" or "1½ hr"                                                                                                             |
| A range                              | `range()`: "8:53 AM – 9:22 AM", "3–5"; spoken labels say "from … to …"                                                                                                      |

Copy: a sheet's title and the button that opens it say the same, with no article ("Add bag", "Edit bag"); apostrophes
are curly (’); a button names what it does ("Log pee", "Delete reminder").

## Checklist for a new or changed piece of UI

1. Does each color stand for its family, and only where that thing is shown?
2. Is there at most one solid per thing, and is it the tap people make most?
3. Sections: hairline with `section` either side, `SectionHead` with a status sub, controls on the heading row?
4. Every space a `SPACE` token, chosen by how closely the two things belong together, smaller inside than around?
5. Targets 44 pt or more; main tiles `TILE_H`; corners `TILE`/`CORNER`?
6. Rows: badge, title, detail, time on the right, hairlines between?
7. Only palette keys, `Text` variants and `Icon` glyphs; no hex, emoji or system icons?
8. Looked at in light, dark and Midnight, on iPhone and Android?
9. Does anything with more to show unfold in place (same surface, one shape, grows down on the
   spring, the button rolls to its new word), rather than raising a
   sheet?
10. If Today changed, did the widgets, Live Activity and feed notification follow? (Re-cut
    Android's picker previews with `scripts/widget-preview.swift` if a widget's look changed.)
