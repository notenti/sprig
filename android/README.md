# Sprig for Android

A native Android version of Sprig (Android 8.0 and later), written in Kotlin with plain Android
views. It follows the iOS app's design and rules: one-tap feeds and diapers, the woodland colors
(each with one meaning), Allo for all text, hairlines instead of cards, and everything kept on the
phone (no account, no cloud, no analytics, no network permission, Android backup turned off).

## Install on a phone

1. Copy `sprig.apk` to the phone (or download it there) and open it.
2. Android asks to allow installs from that app (Files, Chrome, …). Allow it, then tap Install.
3. Open Sprig. The first time you start a feed it asks to show notifications: allow it to get the
   running timer and its buttons on the lock screen.

To update, install the newer APK over the old one: the log is kept. Uninstalling deletes the log,
so export a CSV first (History › ⋯ › Export CSV).

The iPhone and Android apps don't sync (nothing leaves either phone). Each keeps its own log. To
bring a log across, export a CSV on one (History › ⋯ › Export CSV) and import it on the other
(History › ⋯ › Import CSV). An import only adds entries; it never changes or removes any. Entries
already there (same kind, same start time) are skipped, so importing the same file twice is safe,
and nothing is written until you've seen the counts and tapped Import. CSV exports don't carry
diaper amounts, so imported diapers have none, and a timer still running on the other phone is
left out.

## What's in it

- **Today**: time since the last feed, pee and poop; the Feed section (start on the suggested
  side, the other side, or a bottle; while nursing each side keeps its own clock, tap a side to
  switch or pause; Pause, Done, Discard); the bottle timer; Diaper (pee, poop, both, with amount,
  poop color and consistency, and the pediatrician note for red, white or black); the rows chosen
  in Settings › Show on Today (pumping and tummy time by default; tummy time is a timer, touch and
  hold for an earlier one); and today's log with the day ribbon (tap it to jump to that time),
  the last six hours and Show all. The + menu adds any kind of entry.
- **Day**: tap the day's counts beside Log, or a day in History, for that day's ribbon and every
  entry with the time since the previous feed. Arrows move a day at a time.
- **History**: everything by day, filter (all, feeds, diapers, pumping, health, care), tap to edit,
  touch and hold to delete, Export CSV (the same columns as the iOS export) and Import CSV (from
either app).
- **Insights**: Feeding, Diapers and Care, by day, week or month, each compared with the previous
  period. Per-day figures divide by the days elapsed so far. Charts: feeds (nursing and bottles),
  time on each side, bottle and pumped volume, left and right balance, diapers, tummy time. Days
  before the first entry and days still to come aren't charted. Tap a bar for its values.
- **Growth**: weight, length and head over time with the change since the last measurement. With
  a birth date and sex (Settings › Baby), the WHO 15th–85th and 3rd–97th percentile bands, the
  median and each measurement's percentile. Drag a chart to read any point.
- **Running timers in the notification shade** (the Live Activity's counterpart): a feed shows the
  side in use with a running clock and Pause / Switch to left or right / Done buttons. A bottle
  timer or tummy time shows its own clock (tummy time has Stop).
- **Home screen widget** ("Since last"): time since the last feed (or bottle, when newer) with
  Start on the suggested side, Pee and Poop. While nursing it shows the side and its clock, and
  the buttons become Pause, Switch and Done. Settings › Widget › Ask for amount makes Pee and Poop
  open Sprig instead of logging at once.
- **Settings**: baby (birth date, sex), units (automatic, metric, US), Show on Today, widget.
- Light and dark follow the phone.

Not ported yet (see `BACKLOG.md`): the entry detail sheets (tapping an entry opens its editor),
the hour-scale day timeline, the Insights heatmap and typical day, and voice assistant shortcuts.

## Build

The app builds with a script instead of Gradle, so it needs no AndroidX or Android Gradle Plugin:

```bash
./build.sh          # writes build/sprig.apk
```

It needs Java 17+ and an Android SDK with `platforms;android-35` and build-tools
(`ANDROID_HOME`, as Android Studio sets up). The Kotlin compiler is downloaded from Maven Central
into `~/.cache/sprig-android` on the first run. Without an SDK, point `ANDROID_JAR`, `AAPT_JAR` and
the tools at what you have (see the top of `build.sh`).

**Signing**: `signing/sprig.keystore` (password `sprigsprig`) signs every build so that updates
install over the previous version and keep the log. It's a personal sideloading key: keep the
repository private, and make a new key (and reinstall, after exporting) before publishing anywhere.

**Screenshots without a device**: `tools/shots/run.sh` runs the app in Robolectric with sample
data in a throwaway store and writes every screen, light and dark, to `build/shots`. It never
touches a phone's log.

## Layout

- `src/app/sprig/Model.kt`: entries and their raw values, the same as iOS (stored and exported).
- `Store.kt`: SQLite in the app's private storage. Rows are written one at a time by id; a row
  this version can't read is skipped, never rewritten.
- `Tracker.kt`: the only writer. Every change saves, then updates the screens, the notification
  and the widget.
- `Theme.kt`, `Ui.kt`: colors, Allo, the bra-cup glyph, the sprig, and the small view toolkit.
- `TodayScreen.kt`, `Editors.kt`, `HistoryScreen.kt` (with Day, Settings and CSV), `Insights.kt`
  (with the pure `Stats`), `Growth.kt`, `Live.kt` (notification, widget, their buttons).
- `GrowthStandardsData.kt` is generated from `Shared/GrowthStandardsData.swift` by
  `tools/growth_to_kotlin.py`. Icons are Material Symbols Rounded (Apache 2.0), made into vector
  drawables by `tools/make_icons.py`.
