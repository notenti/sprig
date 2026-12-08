# Sprig — a simple baby log

A native SwiftUI app for iPhone (iOS 26+) that logs pee and poop diapers and times breastfeeding
on each side. Everything is stored on the device (SwiftData in an App Group; no iCloud, no server).

The look is quiet and warm: charcoal on white, [Allo](https://github.com/joshpuckett/allo), a rounded sans by Josh Puckett, for
all text, hairlines between sections instead of cards, and SF Symbols glyphs instead of emoji. Each
woodland color stands for one thing and shows up wherever that thing does: pine for the left side,
amber for the right, rain blue for pee, bark for poop, berry for a running timer and moss for actions.
The palette, type, glyphs and the drawn sprig all live in `Shared/Theme.swift`. Allo is bundled
as one variable font under the SIL Open Font License (`Shared/Fonts/Allo-OFL.txt`).

## What's in it
- **Today**: time since the last feed, pee and poop; nursing, where each feed starts on the side
  the last one finished on, so the sides take turns leading. Between feeds it shows the last feed's
  sides in order with their times and a Start button for the next side; while feeding it leads with
  the side in use and its time, and each side keeps its own clock (tap a side to switch, the running
  side to pause). Bottles (breast milk or formula, with the amount) count as a feed for "since"
  but don't change which breast is next. Diaper buttons open a sheet to set the time and amount.
  Tummy time is a timer (tap to start and stop; it keeps running with the app closed) with today's
  total, and bath logs a time and note. Touch and hold tummy time to add one from earlier.
  Pumping (each side and how long), medicine (name and dose, with recent ones one tap away),
  temperature (with the method, and a fever flag at 100.4 °F / 38 °C) and growth (weight, length,
  head) each show their last entry. Today's log.
- **Growth**: weight, length and head charts over time, each with the latest value and the change
  since the previous measurement (drag to read any point), and every measurement listed below.
  With a birth date and sex (Settings › Baby), each chart shades the WHO Child Growth Standards
  bands (15th–85th, 3rd–97th, dashed median, birth to 24 months) and shows the percentile. The WHO
  tables are built into the app from the CDC's copies (`tools/generate_growth_standards.py`).
- **Units**: Settings › Units, automatic from the region or set to metric or US.
- **History**: everything grouped by day, tap to edit, swipe to delete, filter (all, feeds, diapers,
  pumping, health, care), CSV export.
- **Insights** (Swift Charts), by Day / Week / Month with swipe or arrows to move between periods:
  summary stats compared with the previous period, feeding, diapers, bottle and pumped volume,
  and tummy time
  by day, a time-of-day
  heatmap, a "typical day" hourly profile, a 24 h timeline for a single day, and left vs right
  balance. Tap or drag on a chart to see exact values.
- **Widgets**: "Since Last" (small, medium with buttons, Lock Screen circular / rectangular /
  inline) and "Quick Log" (small 2×2 buttons). Between feeds they say which side to start on and
  show the last feed (a bottle when it is newer, counted in the day's feeds); while nursing they show the side in use and its time, and the buttons become
  a remote: per-side timers, Pause, Done. Settings › Ask for amount decides whether the Pee and
  Poop buttons log at once or open Sprig to set the amount.
- **Live Activity**: Lock Screen and Dynamic Island timers with Switch / Pause / Done buttons.
- **Controls** for Control Center, the Lock Screen, or the Action button: Log Pee, Log Poop,
  Start Nursing. **Siri / Shortcuts**: "Log pee in Sprig", "Start nursing on the left in Sprig",
  "Stop nursing in Sprig".

## Build
```
brew install xcodegen   # once
xcodegen generate
open Sprig.xcodeproj
```
To run on your iPhone, set your Team on both targets (Sprig and SprigWidgets) and change the bundle
IDs and the App Group (`group.dev.local.sprig` in `project.yml` and `Shared/SharedStore.swift`) to
ones under your account.

Debug builds can load 45 days of sample data: History → ⋯ → Load Sample Data, or launch with
`-seedSampleData`.

## How it fits together
- `Shared/Tracker.swift`: the only writer. Every change saves, writes a small widget snapshot JSON
  to the App Group, reloads widgets and updates the Live Activity.
- `Shared/Intents.swift`: App Intents are `LiveActivityIntent`s, so widget, control and Live
  Activity buttons run inside the app's process.
- `App/Stats.swift`: pure aggregation (per hour, per day, heatmap, summaries) behind the charts.
