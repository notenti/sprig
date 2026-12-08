# Sprig — a simple baby log

A native SwiftUI app for iPhone (iOS 26+) that logs pee and poop diapers and times breastfeeding
on each side. Everything is stored on the device (SwiftData in an App Group; no iCloud, no server).

The look is quiet and warm: charcoal on soft paper, [Allo](https://github.com/joshpuckett/allo), a rounded sans by Josh Puckett, for
all text, hairlines between sections instead of cards, and SF Symbols glyphs instead of emoji. Each
woodland color stands for one thing and shows up wherever that thing does: pine for the left side,
amber for the right, rain blue for pee, bark for poop, berry for a running timer and moss for actions.
The palette, type, glyphs and the drawn sprig all live in `Shared/Theme.swift`. Allo is bundled
as one variable font under the SIL Open Font License (`Shared/Fonts/Allo-OFL.txt`).

## What's in it
- **Today**: time since the last feed, pee and poop; a nursing timer with a separate clock for each
  side (tap a side to start, tap the other side to switch, tap the running side to pause); one-tap
  diaper buttons with undo (hold a button to log at another time); today's log.
- **History**: everything grouped by day, tap to edit, swipe to delete, filter, CSV export.
- **Insights** (Swift Charts), by Day / Week / Month with swipe or arrows to move between periods:
  summary stats compared with the previous period, feeding and diapers by day, a time-of-day
  heatmap, a "typical day" hourly profile, a 24 h timeline for a single day, and left vs right
  balance. Tap or drag on a chart to see exact values.
- **Widgets**: "Since Last" (small, medium with buttons, Lock Screen circular / rectangular /
  inline) and "Quick Log" (small 2×2 buttons). While nursing, the buttons become a remote:
  per-side timers, Pause, Done.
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
