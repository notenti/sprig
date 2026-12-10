# Spike: Android widget in TypeScript

Can the Expo app (`mobile/`, SDK 58, RN 0.88) carry an Android home screen widget written in TSX
with `react-native-android-widget` 0.26.1, and can the app update it? **Yes. Go.**

## What's there
- `mobile/widgets/android/`: the widget (`SinceLastFeedWidget.tsx`, light and dark from
  `Shared/Theme.swift`), its headless task handler, and `state.ts` (`expo-sqlite/kv-store`, read
  by both the app and the widget task). `App.tsx` has Feed now and Add widget to home screen.
  `app.json` holds the library's config plugin (3x2 cells) and the toolchain pins below.

## What worked (debug and minified release builds, `sprig36` emulator, API 36)
- `tsc`, `expo prebuild --platform android` and `gradlew assembleDebug` / `assembleRelease`.
- Add widget opens the system pin prompt; the widget draws on add ([prompt](img/android-pin-prompt.png),
  [added](img/android-widget-added.png)).
- Log diaper on the widget writes the store and redraws ([tap](img/android-widget-diaper-tap.png));
  the app then shows the same diaper. Feed now in the app redraws the widget
  ([after feed](img/android-widget-after-app-feed.png)).
- With the app process killed, a tap cold-starts it and redraws. Broadcast to redraw took about
  1.0 s in debug (Metro) and 0.1 s in release, on an emulator on an M4 Max (measured from logcat;
  expect slower on a phone). The release build needs no Metro; a debug widget task does.
- Dark mode switches with no redraw: the library draws both bitmaps up front
  ([dark](img/android-widget-dark.png)).

## What fought back
- Toolchain. Expo SDK 58's module AARs need compileSdk 37 (`platforms;android-37.0`). RN 0.88
  wants NDK 27.1.12297006; this Mac has 28.2, so a local plugin (`mobile/plugins/`) sets
  `ndkVersion`, and build-tools is pinned to 36.0.0. Drop both pins once the defaults are installed.
- The time doesn't tick. The widget is a bitmap, so "0m" still read 0m two minutes later
  ([stale](img/android-widget-stale.png)) until something redrew it. Redraws come from app writes,
  taps and a 30-minute minimum period. Phase 5 must pick: an absolute time ("fed 2:15"), frequent
  scheduled redraws, or a native `Chronometer` (not in this library).
- The first tap after adding was eaten: the library redraws at the right size and drops it.

## Still unverified
- A real phone and other launchers (Samsung One UI), Doze and battery saver delaying the
  WorkManager task, and the 30-minute periodic update actually firing.
- The iOS build with these imports (the library no-ops off Android, but nothing ran on iOS here).
- Two writers racing (app and widget task) on the kv-store read-modify-write.
