# Motion

How Sprig moves, and how we know it moves well. The ui skill (`.claude/skills/ui/SKILL.md` §8–9) has the rules for
tiles and reveals. This page covers everything else, and the tools that hold motion to it.

## What motion is for

A tired parent with one hand needs to know three things, at once and without reading: **it heard me**, **it did what
I meant**, and **here is what changed**. Motion is only for those three. Each moving thing has to answer one of them,
or it goes.

1. **Answer in the first frame.** A touch shows on the frame it lands: the button gives, the row dims. All of it runs
   on the UI thread (Reanimated), never waiting on JavaScript.
2. **Show the consequence where the eye already is.** Log a pee and the Pee count rolls up one, "since diaper" rolls
   back to 0m, and the new row grows in at the top of Today so far. The parent sees what the tap did without hunting
   for it.
3. **Things come from somewhere and go somewhere.** Rows grow in and fold away, and the rows around them ride along.
   A choice's thumb slides to what's picked. Nothing blinks into place.
4. **Physics, not timelines.** Movement is springs, chosen by name for what they do. They can be interrupted, and they
   carry a finger's speed (the menu). Durations are only for fades.
5. **Quiet at night.** At Midnight, nothing moves unless a parent made it: a clock counting up on its own changes in
   place, but a reset still rolls. Nothing loops at Midnight.
6. **Reduce Motion keeps the meaning and drops the travel.** Heights snap, words swap, figures change in place. The
   haptics and the fills stay.

The joy is in getting these right: the count that ticks up under your thumb, the row that lands with a small pop, the
check that rolls in when a dose is given, the knock when the ruler hits its end. Every one of them is a confirmation,
not decoration.

## Springs

Every spring is a named token in `apps/mobile/src/ui/physics.ts`, with its intent: how far past its target it goes, and
how long it takes to come to rest (within half a point in 100).

| Spring    | Over   | Rests in | For                                                                                   |
| --------- | ------ | -------- | ------------------------------------------------------------------------------------- |
| `tile`    | 5.5 %  | 240 ms   | The belt, unfolds, a word rolling (`Roll`). The user chose "about 6 % over and back". |
| `fold`    | 0      | 270 ms   | Leaving: a lane, a half, a card, a row. Never comes back into view.                   |
| `press`   | 0      | 140 ms   | A finger landing: gives at once and holds still.                                      |
| `release` | 6.9 %  | 250 ms   | Letting go: springs back up with a little life. Also a new row's badge landing.       |
| `digit`   | 0.8 %  | 260 ms   | A figure rolling to its new value.                                                    |
| `thumb`   | 0.3 %  | 165 ms   | A segmented choice's thumb.                                                           |
| `slide`   | 0      | 300 ms   | The menu, carried on from the finger's speed.                                         |
| `sheet`   | 0.5 %  | 385 ms   | The + sheet rising.                                                                   |
| `arrive`  | 1 %    | 475 ms   | Today settling in as it opens, a note arriving.                                       |
| `dawn`    | 1 %    | 1090 ms  | Today's greeting: the sun coming up or going down, the moon turning in.               |
| `row`     | 0.6 %  | 265 ms   | A row growing into a list, rows moving to their new place.                            |
| `carry`   | 0      | 180 ms   | Something carried easing after the finger, never past it.                             |
| `squash`  | 21.8 % | 388 ms   | Sprout landing from a hop: a soft body wobbling back to its shape.                    |
| `leaf`    | 17.7 % | 597 ms   | Sprout's leaves and arms swinging to a new mood's pose.                               |

Don't write a spring inline. If nothing here fits, add a token with its intent, and say what it's for.

## Haptics

Every buzz is one word from `apps/mobile/src/ui/haptics.ts`, so the same thing always feels the same:

| Word     | Feels like             | When                                                                                        |
| -------- | ---------------------- | ------------------------------------------------------------------------------------------- |
| `select` | a click                | one step along: a minute on the ruler, a choice picked, a slot opening under a carried item |
| `notch`  | a light tap            | a bigger step: every 5 minutes on the ruler                                                 |
| `act`    | a medium tap           | something starts, stops or turns now: a side started or paused, Diaper opening its choices  |
| `logged` | the success double tap | saved to the record: a diaper, a dose, a finished feed or sleep, a form's Save              |
| `undo`   | a soft tap             | taken back: Undo                                                                            |
| `hold`   | a heavy thump          | a hold has landed and the thing opens                                                       |
| `build`  | soft taps              | building up under a held finger before the hold lands (the + sheet)                         |
| `edge`   | a rigid knock          | as far as it goes: the ruler's end                                                          |

`logged` means it's in the baby's record. Don't use it for anything else, so it stays trustworthy.

## The pieces

- **`Press`** (`src/ui/press.tsx`). Every tappable thing answers through it. `give="scale"` is for buttons and tiles:
  they give 5 % (3 % for big tiles) and their fill deepens, then they spring back. `give="fade"` is for rows and links:
  they dim at once and fade back over 220 ms. `give="none"` is for things that open when held (§9: a tap is only a tap).
  `LineButton` and `PillButton` are built on it.
- **`Rolling`** (`src/ui/rolling.tsx`). Figures that roll a character at a time: up when the value grows, down when it
  shrinks. Only the characters that changed move. `ticking` marks a figure that changes by itself as time passes (a
  clock, "since feed"). `fit` shrinks it to its space. It's used by the since strip, the count tiles and every running
  clock.
- **`useArrivals` and `Arrive`** (`src/ui/arrive.tsx`). A list's rows grow in and fold away in place, and the rows
  around them ride along. `Pop` lands a new row's badge a beat after the row opens. `ROW_LAYOUT` slides rows to their
  new place (To do's done items).
- **`SectionHead`'s `saved`** (`src/ui/components.tsx`). Where a tap saved something, the section's heading says so,
  right under the thumb: pass the saved entry's id and the line under the title rolls up to its new words (`Swap`),
  with a small ink check that opens in front of them and folds away after 2.6 s. Feed and Diaper use it. The heading
  is already where the eye is, and it says what was saved, so nothing needs to slide in over the screen. It is the
  visual partner of `haptic.logged`.
- **`AddedBadge` and `Flash`** (`src/features/timeline/JustAdded.tsx`). Something added afterwards in History's Day
  says it's new where it landed: its badge lands on `release` and rolls to an ink check, and a wash lies behind the
  row, for `MS.added` (1.6 s); then the check rolls back to the badge and the wash fades over `MS.unmark`. `useFresh`
  tells which rows are new. The visual partner of the Save's `haptic.logged`.
- **`pressedSolid`** (`src/ui/palette.ts`). A solid fill's pressed shade: a little deeper by day, a stronger wash at
  Midnight. `Press` takes it as `fill.pressed` for solid buttons and chosen chips.
- **`Turn`** (`src/ui/arrive.tsx`). Something that steps to its next or previous page (a day in History, Welcome's
  two steps) brings the new page in from the side it stepped toward, a 32-point nudge on `row` fading up from 30 %.
  The page is keyed, so the nudge starts in the frame the page is first drawn.
- **`Sprout`** (`src/features/sprout/Sprout.tsx`), Sprig's character, is the one thing that moves for its own sake,
  so it lives only where the app talks to you (Welcome and its questions, an empty day in History) and never beside a
  baby's face. Its moods are states it holds: `idle` breathes (`MS.breath`), sways (`MS.sway`), blinks and glances, and
  every 7 to 13 s does something of its own (a yawn, a stretch, a shake of its leaves, a look up at its berries, a
  little dance, a curious tilt, a beam), dozing off after 45 s alone; it sprouts up out of the ground on `release` when it
  first appears, leaves unfurling, and its leaves trail every hop; `happy` hops (`MS.hop`, a thrown ball's arc) and lands on `squash`, arms
  wiggling; `waiting` waves (`MS.wave`) leaning into it, looks about, taps a foot and bounces now and then; `sleepy`
  droops on `leaf`, breathes slower, nods off (`MS.nod`) and floats z's up (`MS.snore`). It crouches under a finger and its eyes and a lean follow it (a finger that moves off is a scroll, not a tap); a tap hops, three quick taps flip it in the air, a hold
  makes it giggle until let go. On Welcome's questions it looks toward wherever the parent taps and greets each page
  with a small hop. At Midnight it sleeps and is still; under Reduce Motion it keeps each mood's face and pose, with
  nothing travelling or looping. The motion lab shows each mood.
- **`Segmented`** has a thumb that slides on `thumb`.
- **The drawer** follows the finger and closes at the speed it's thrown.

## Every moment, audited

| Moment                                       | Before                                                                                     | Now                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tap any button or chip                       | The fill swapped on the JS thread; nothing moved                                           | Gives under the finger on the UI thread, and the fill deepens and fades back                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Tap a row or link                            | Blinked to 60 % and back                                                                   | Dims at once, fades back over 220 ms                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Log a pee or poop                            | The count and "since" figure swapped; the row appeared at once; the heading's line swapped | The heading's line rolls up to "Pee at 4:52 PM" with a check in front, the count rolls up, "since" rolls back to 0m, the row grows in with its badge landing, and the oldest folds away. The check folds away after a couple of seconds                                                                                                                                                                                                                                                                                                   |
| Tap a solid button or chosen chip            | Nothing, or it blinked                                                                     | Its fill deepens under the finger (`pressedSolid`) and fades back                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Finish a feed or sleep                       | Medium tap; the row appeared at once                                                       | The success haptic (it's saved); the row grows in; Feeds rolls up                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Running clocks                               | Digits swapped every second                                                                | Each digit that changes rolls; at Midnight they change in place                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Give a dose in To do                         | Glyph and strike swapped; the row jumped to the end                                        | The glyph rolls to a check, a strike draws across, and the row slides down to join what's done                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Undo a dose                                  | Medium tap                                                                                 | Soft tap, and all of the above in reverse                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Segmented choice                             | The thumb jumped                                                                           | The thumb slides on `thumb`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Menu drawer                                  | JS `Animated` timing, 240 / 200 ms, ignoring the swipe                                     | UI-thread spring carrying the swipe's speed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Time ruler at its end                        | Nothing                                                                                    | One rigid knock                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| A hold landing (+ sheet, Shortcuts)          | Medium                                                                                     | `hold`, the same as every hold                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Shortcuts                                    | Tiles slid to a new slot on a 220 ms timing                                                | Tiles spring to their slot, and from under the finger when dropped; a lifted tile springs back down                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Display's Midnight hours                     | Rows below slid on a 220 ms timing                                                         | They ride `row`, like every list                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Step a day in History                        | The list swapped in place                                                                  | The new day comes in from the side you stepped toward: earlier from the left                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| History's Today pill                         | Appeared and vanished                                                                      | Pops up from small once you step off today, and shrinks away when you go back; a pill there as the screen opens is simply there                                                                                                                                                                                                                                                                                                                                                                                                           |
| Carry something missed onto a day in History | (new)                                                                                      | The + unfolds its chips and rolls to a close mark. A chip lifts off on `release` and eases after the finger on `carry`; the rows part on `row` where it would land (the gap only moves once the finger passes a row's middle), a `select` tick at each new slot; let go, it glides into the gap. What's dropped unfolds in place as its card; on its ruler 15- and 5-minute steps `notch`, minutes `select`, going fine is one `act`, an end `edge`. a choice or an amount `select` (`edge` at its end). Save is `logged`, Discard `undo` |
| Welcome's steps                              | Swapped in place                                                                           | The baby step comes in from the right; Back brings the first in from the left                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Ticking off a milestone                      | The circle turned ink at once                                                              | The ink fills out from the middle, the check lands a beat later and a little spray of ink flies off it (`Burst`, only for rare happy things; still at Midnight)                                                                                                                                                                                                                                                                                                                                                                           |
| Today's hello                                | (new)                                                                                      | The title rolls through two working words, nearly a second each, and lands on the greeting (`Swap` on `arrive`), then rolls back to Today after 4 s; the sky acts out the part of the day (the sun rising or setting and the moon turning on `dawn`, rays landing one by one on `release`). At Midnight both fade in where they are over `MS.quiet`; Reduce Motion swaps the words and the sky is still                                                                                                                                   |
| A new growth measurement                     | The figure changed in place                                                                | It rolls to the new value (`Rolling`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Springs                                      | 7 inline configs, 3 of them copies                                                         | 10 named tokens, each with its intent, checked by `npm test`                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

## Measuring it

- **`npm test`** runs `apps/mobile/scripts/motion.mts --check`. It steps every spring through its physics and fails
  if one drifts from its intent (1 point of overshoot, 15 % of settle time). It also fails on these rules: haptics only
  through `haptic`; no spring written inline; no React Native `Animated`; nothing that loops without reading Reduce
  Motion; no `opacity: pressed ?` blink. Run it without `--check` for the table of springs and where each is used.
- **`npm run verify -- record start <name>`**, act, then **`record stop [ms] [from] [to]`**. This records the
  Simulator and cuts it into a contact sheet, one frame every `ms` (33 is every other frame at 60 fps), each labelled
  with its time. Overshoot, settling, a frame that flashes in the wrong place: you can read them all straight off the
  sheet. `apps/mobile/scripts/frames.swift` does the cutting (AVFoundation, no ffmpeg) and can recut a video with a
  crop: `swift apps/mobile/scripts/frames.swift <video> <sheet.png> 33 7.6 8.3 220 0.58 0.98`.
- **The motion lab**, `sprig://motion` or `npm run verify -- open /motion` in a debug build. It draws every spring's
  curve from the same physics, with a tile to tap and feel each one. Below that are the figures, the thumb, the rows
  and every haptic word, to try one at a time.
