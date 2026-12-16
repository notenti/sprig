# Design

How Sprig looks and why. The rules Claude follows when building UI are in the `ui` skill (`.claude/skills/ui/SKILL.md`) and glyphs in the `icons` skill.

The look is clear and plain: charcoal on white, [Allo](https://github.com/joshpuckett/allo), a
rounded sans by Josh Puckett, for all text, hairlines between sections instead of cards, and
symbols instead of emoji. The palette ("Clear sight") takes its hues from Okabe and Ito's set for
color blindness, and color goes by family, wherever it shows up: green for the left side, orange for the
right, pink for bottles and the rest of feeding (pumping, solids), blue for pee, brown for poop, violet for a
diaper or the potty, deep blue for sleep and aqua for care and play (tummy time, bath). Health, actions and a running
timer are ink, so a color always means the same thing. Glyphs themselves are ink; the color is the round badge
behind them. (Until December 2026 only six things had a color; History's sleep and care charts read as black and
gray, so the families were added, each pair checked against color-blindness simulations.) The main
tap for a thing is solid (Start, Pee, Poop), its other choices tinted, neutral actions on a pale
wash; the `ui` skill (`.claude/skills/ui/SKILL.md`) has the full rules. Nursing
is one line, a breast in side profile, in one color; which side, and how long on each, is in the
words, the side colors and the sides bar. Feeds in general (nursing and bottles together) get a bib. A
diaper with both is one glyph in both colors: the pee drop behind the poop. The glyphs are Sprig's
own, drawn once (`apps/mobile/src/ui/glyphs.ts`) and the same on both phones, in the app, widgets
and Live Activity, to one spec: a 24-point grid with a 20-point live area filled like its
neighbours (narrow things drawn wider), one line weight per size (heavier and without inner detail
at 14 pt and under), and round caps, joins and corners everywhere. A glyph's size comes from how it
sits beside its text: as tall as the text inside a line of it, 1.35 × the text leading a row or
beside a title, 1.5 × alone in a button, and it grows with the phone's text size. They're outlines,
solid only for state, like a running timer or the selected place in the menu. Motion is small and respects
Reduce Motion.

Space says what goes together. Every gap, padding and margin is one of eight tokens in
`apps/mobile/src/ui/space.ts`, all multiples of 4 and named for a relationship rather than a size: the pieces of
one thing are 4 apart, things side by side 8, a control's insides 12, groups within a section 16, and a section 20
on each side of its hairline. So things that belong together always sit closer than things that don't (Gestalt's
proximity), the space inside a group is smaller than the space around it, and the same relationship looks the
same on every screen. A tile or button has an edge of its own, so its padding can be more than the gap to the next
one. `npm test` keeps it that way, and the `ui` skill (§4) has the whole scale.

The app icon follows the same rules: a flat sprig on white, the stem and leaves in pine, with
rounded ends and no gradients, gloss or shadows. Its red berries are the one color used only on the
icon, never in the app. The master is `apps/mobile/assets/source/icon.svg`, and
`node apps/mobile/scripts/icons.mts` makes every size and variant from it (iPhone dark and tinted,
Android's adaptive and themed layers, the splash images and the kit in `docs/brand/icon`, whose
README says what each file is for).

The palette, type and space live in `apps/mobile/src/ui/palette.ts`, `space.ts` and `theme.tsx`. The iPhone
widgets are SwiftUI and keep their own copy of the palette and the spacing scale in `apps/mobile/targets/widget/Theme.swift`; the website's
`site.css` keeps the spacing scale as `--space-*` variables, with three larger steps for a page's big blocks. Allo is bundled as
one variable font under the SIL Open Font License, with its roundness axis pinned at 50 (the only
value Sprig uses), which takes the file from 2.4 MB to under 1 MB. To bundle a newer Allo, pin it
the same way with fontTools (`pip install fonttools`) and copy the result over the three copies
(`apps/mobile/assets/fonts`, `apps/mobile/targets/widget`, `apps/web/public/fonts`):

```sh
fonttools varLib.instancer Allo-new.ttf ROND=50 -o AlloVariable.ttf
```
