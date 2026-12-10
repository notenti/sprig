# Spike: the Swift widget inside the Expo app (iOS)

**Go.** The copied "Since Last" widget builds as an extension of the Expo app, reads the snapshot the
app writes from TypeScript, and redraws on request. Throwaway code: `mobile/targets/widget/`, `src/iosWidget.ts`.

![light](img/ios-widget-light.png) ![dark](img/ios-widget-dark.png)

## What worked
- `@bacons/apple-targets` 5.0.0 with `npx expo prebuild -p ios` made the `SprigWidgets` target, with
  the App Group `group.dev.local.sprig.expo` on both targets. A Release simulator build (iPhone 17e,
  iOS 27.2) passed on the first try.
- Feed now wrote the JSON into the App Group's UserDefaults. The small widget showed "Start Right /
  Left 11m, then Right 7m / Fed just now", and a second tap flipped it to Start Left. It drew in Allo
  and woodland colors, light and dark.

## What fought back
- SDK 58 still needs CocoaPods. SwiftPM is only a preview (`npx react-native spm`, not tried). On
  Ruby 4, `pod install` crashes unless `LANG=en_US.UTF-8` is set.
- `ExtensionStorage` writes UserDefaults, not a file, so the copied `read()` reads the
  `widgetSnapshot` key instead of `widget-snapshot.json`. The JSON is the same.
- Dates must match Swift's default decoding: seconds since 2001-01-01 UTC. `day` must be local
  midnight or the widget zeroes today's counts. `day`, `nextSide` and `todayFeeds/Pee/Poop` are
  required keys. A missing one fails the decode, and the widget silently shows an empty snapshot.

## What I cut from the copy
- Verbatim: `AccessoryViews`, `SideRunsText`, `Units`, the font, and every view in `SprigWidgets.swift`.
  The bundle lost the Live Activity and the four controls.
- `WidgetSnapshot` lost `make(context:)`, `write()` and `fileURL`. `Theme` lost `Cups(feed:)` and
  `NursingActivity` lost `ContentState(feed:)`, which need SwiftData.
- `SpikeStubs.swift` replaces `Models`, `Events`, `Settings`, `SharedStore` and `Intents` with copied
  enums, `QuickLog`, the App Group defaults and no-op intents. Buttons compile but do nothing.

## Unverified
- **Widget buttons writing data**, the main phase 5 risk. In Swift they're `LiveActivityIntent`s that
  run `Tracker` in the app. In Expo the intent must sit in the app target (apple-targets `_shared/`)
  and reach JS or SQLite, maybe before the JS runtime is up.
- The Live Activity, the controls, and the medium, Quick Log and Lock Screen sizes (compiled, not placed).
- A device build, signing and EAS. A Debug build with Metro. Android wasn't run. (`expo-widgets`
  can't host hand-written SwiftUI, so it isn't an alternative without a rewrite.)
