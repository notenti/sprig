# Backlog

What's still to do, in rough order. Delete an item when it ships; git keeps the history. What Sprig does
today is in [docs/features.md](docs/features.md).

## Public release

The plan, with each step's detail and what's done: [docs/public-release.md](docs/public-release.md).

## Import from other apps

- [ ] Import from Baby Tracker (waiting on a sample export)
- [ ] Import from Glow (waiting on a sample export)
- [ ] Import from Baby Daybook (waiting on a sample export)

## Widgets and Live Activities

- [ ] Sleep in the widgets and a Live Activity, like nursing
- [ ] Tummy time timer in a Live Activity and a widget
- [ ] A running bottle timer in the Live Activity and widgets
- [ ] iPhone widgets and Live Activity on the spacing tokens: a `Space` copy in `Theme.swift` matching
      `src/ui/space.ts`, checked on a device (Lock Screen widgets have 1 to 3 pt gaps that may not fit 4)

## Sharing

- [ ] Sleep targets shared by the household (they're per phone now)

## Android

- [ ] Midnight on Android's date and time pickers and alerts (e.g. "Discard this feed?"): they follow light and dark but
      are the stock cool grey with a white selector, not Midnight's warm ink. Needs a config plugin with Midnight's
      colours, or our own picker.

## Later

- [ ] Sick-day view: wet diapers in 24 hours, a temperature curve, medicine doses in 24 hours against a limit the parent sets
- [ ] Siri and Shortcuts: log a bottle and a medicine dose
- [ ] Twins: tandem feeds, and widgets that show both babies
- [ ] Apple Watch quick log: start the next nursing side and log pee, poop or both from the wrist
