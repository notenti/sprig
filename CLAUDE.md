# Sprig

A native SwiftUI baby log for iPhone (iOS 26+, Swift 6). Three things matter, in this order when
they pull against each other:

1. **Simplicity.** A tired parent, one hand, 3 a.m. The common actions (start a feed, log a diaper)
   are one tap. Don't add a setting, screen or field when a good default will do. New log types go
   in the + menu or behind Settings › Show on Today, not as new permanent Today sections.
2. **Usability.** Big targets, clear state (what's running, which side is next, how long since the
   last feed), nothing that needs explaining. Every widget/Live Activity button says what it does.
3. **Data.** Logs are the baby's health record: never lose, corrupt or silently reshape them.
   Everything stays on the device (no iCloud, no server, no analytics). Insights must be honest:
   label units and periods, compare like with like, don't chart what wasn't recorded.

`README.md` describes every feature and the design language; `BACKLOG.md` is the to-do list (tick
items there when they're done). Read both before larger changes.

## Build and run

The Xcode project is generated from `project.yml` and git-ignored. After adding, removing or
renaming a file, or editing `project.yml`, regenerate:

```bash
xcodegen generate
```

```bash
xcodebuild -project Sprig.xcodeproj -scheme Sprig -destination 'generic/platform=iOS Simulator' -derivedDataPath build build
```

- Without `Config/Local.xcconfig` it builds for the simulator only. That file holds the user's
  Team ID and bundle prefix: never commit it or print its values.
- Debug launch arguments: `-insightsPreview`, `-growthPreview`, `-historyPreview` (in-memory sample
  data, safe),
  `-accessoryGallery` (every Lock Screen widget size), `-seedSampleData` (writes 45 days into the
  **real** store).
- Check UI changes in the iOS Simulator with screenshots, in light and dark mode and with Reduce
  Motion where animation is involved. Use the preview arguments for charts rather than seeding.
- The simulator store may hold the user's own entries. Don't seed, wipe or edit them; delete any
  test entries you add.
- There is no test target. Verify by building and running.

## The TypeScript rewrite (monorepo)

The Expo app and Cloudflare backend that replace the Swift app live beside it as npm workspaces
(`docs/android-and-sharing-plan.md`):

- `apps/mobile/` (Expo), `apps/server/` (Worker), `packages/shared/` (`@sprig/shared`, imported by
  name). Run `npm install` once at the repo root; there is one lockfile, at the root.
- New code goes under `apps/` or `packages/`, never a new top-level folder. The Mac's disk ignores
  case, so a folder like `app/` or `shared/` is the Swift app's `App/` or `Shared/`.
- Use the `cf` CLI for Cloudflare (no Wrangler file). Don't deploy without asking.

### The Expo app (`apps/mobile/`)

- Build and run: README › The Expo app. `android/` and `ios/` come from `npx expo prebuild` and are
  git-ignored; change native config in `app.json` or a config plugin, never in those folders.
- Android package `com.notenti.sprig`; debug builds keep the standard RN `debug.keystore` (its SHA-1
  is on the Google OAuth Android client). iOS bundle id `dev.local.sprig.expo`, App Group
  `group.dev.local.sprig.expo`. `SPRIG_RELEASE_PREFIX` (`app.config.js`) gives a release build the
  Swift app's identity instead, so it replaces that app in place (README › Switching an iPhone
  over). The App Group is always `group.` + the bundle id. Never install a release-identity build
  on a device or Simulator: it would replace the Swift app and its data. Never install over, launch or read the Swift app
  (`dev.local.sprig`) or its data.
- The log is one TinyBase MergeableStore (`src/data/store.ts`), saved by the incremental SQLite
  persister in `src/data/persister.ts` (a change log plus a snapshot; TinyBase's own JSON persister
  rewrites the whole log on every tap: 187 ms against 17 ms with 18,000 entries).
- One writer: every change goes through `src/data/tracker.ts`, which writes with `setPartialRow`,
  stores "not set" as null (the server refuses removing a cell) and deletes softly
  (`deleted: true`). Screens read through `src/data/log.ts` (`useEntries`).
- Sharing: `src/sync/session.ts` owns the account and household and follows `GET /me` (launch,
  resume, failing socket). Never empty the log except when it moves to a different household than
  the one it last synced with (`sprig.syncedHousehold`). Apple sign-in is `expo-apple-authentication` (iOS). Google sign-in is the local Expo
  module in `modules/google-sign-in` (Credential Manager; googleid stays on 1.1.x until RN's Kotlin reads 2.4).
  Test households on the deployed Worker must be deleted afterwards (`DELETE /household`).
- Partner pushes: the app registers its push token (`PUT /device`, keyed by a random install id)
  and names the install in the sync URL. The Household wakes every other install a couple of
  seconds after an accepted change (`apps/server/src/push.ts`, APNs and FCM, off without
  secrets). A wake runs `src/sync/wake.ts`: resync, then redraw the widgets. The Simulator can't
  deliver silent pushes (`simctl push` needs notification permission), so that path is checked
  on a device.
- Widgets: `src/widgets/publish.ts` redraws them, and Android's feed notification
  (`src/notifications/feed.ts`, `modules/feed-notification`), after every change. Android draws
  `src/widgets/android/` in JS; iOS reuses the SwiftUI widget in `targets/widget/`, fed by the
  snapshot JSON in `src/widgets/ios.ts` (Swift dates: seconds since 2001), which also syncs the
  Live Activity (`modules/live-activity`). Its buttons are app-target LiveActivityIntents in
  `plugins/app-intents`; `NursingActivityAttributes` exists in the module and the widget and must
  stay identical. After a native change, `npx expo prebuild` then `pod install` in `ios/` (keep
  build products out of `ios/`, or `pod install` fails).
- The iOS simulator only gets the App Group when the build is signed: build with
  `CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual`, not `CODE_SIGNING_ALLOWED=NO`.
- An iOS form sheet with a scroll view must hold exactly the header (`collapsable={false}`) and
  the scroll view: no wrapper around them (`src/features/editor/Form.tsx`).
- Check `npx tsc --noEmit` and `npx expo lint`, then the change on the Android emulator and the iOS
  Simulator, light and dark. Delete test entries you add.

## Git and CI

- `main` is protected: work on a branch, open a pull request and squash-merge it. Don't force-push
  or push straight to `main`. No CI check is required, so build locally before merging.
- CI (`.github/workflows/ios.yml`) runs on `v*` tags (and by hand): `xcodegen generate` and a
  simulator build with signing off, so a missing `project.yml` entry or a file that only builds
  with `Local.xcconfig` fails it.
- `.github/workflows/mobile-ios-release.yml` uploads the Expo iPhone app to TestFlight on `mobile-v*`
  tags (and by hand) through `apps/mobile/scripts/release-ios.sh`, and
  `.github/workflows/mobile-android-release.yml` uploads the Android app to Play's internal track
  (`scripts/release-android.sh`). Pushing such a tag ships both to testers: ask first.

## Architecture

- **Targets**: `Sprig` (App + Shared) and `SprigWidgets` (Widgets + Shared). Code in `Shared/` is
  compiled into both; anything app-only (ActivityKit, UIKit-heavy code) needs
  `#if !WIDGET_EXTENSION`.
- **Store**: SwiftData in the App Group (`Shared/SharedStore.swift`), `cloudKitDatabase: .none`.
  Models: `Feed` / `FeedSegment` (nursing), `Diaper`, and `Event` (`Shared/Events.swift`), one model
  for every other kind with optional fields per `EventKind`.
- **One writer**: every change goes through `Tracker` (`Shared/Tracker.swift`), which saves, writes
  the widget snapshot, reloads widgets and updates the Live Activity. Never write to the
  `ModelContext` from a view.
- **Intents** (`Shared/Intents.swift`) are `LiveActivityIntent`s so widget, control and Live
  Activity buttons run in the app's process and still go through `Tracker`.
- **Widgets** read `WidgetSnapshot` JSON from the App Group, not the store.
- **Stats** (`App/Stats.swift`) is pure aggregation behind Insights; keep it free of UI.
- **Settings** shared with widgets live in `SprigSettings` (App Group `UserDefaults`).

## Data rules

- Store values in metric (mL, kg, cm, °C); convert only for display via `Shared/Units.swift`.
- Model changes must keep existing stores opening: add new properties as optionals or with
  defaults, and don't rename or retype stored properties or enum raw values (they're persisted and
  exported). If a real migration is unavoidable, say so and plan it before writing code.
- A new field or kind needs to reach every place data shows up: editor, log row, History filter,
  CSV export, sample data (`App/SampleData.swift`) and, if relevant, Insights and widgets.
- Bottles count as feeds everywhere (Today, Insights, widgets) but never change the suggested
  nursing side.
- `Shared/GrowthStandardsData.swift` and the Expo app's `src/features/growth/standardsData.ts` are
  generated by `tools/generate_growth_standards.py`; don't edit them by hand.
- Health thresholds (fever at 100.4 °F / 38 °C, red/white/black poop warnings) are deliberate.
  Don't change them or add medical claims without the user asking.

## Design rules

- All colors, type, glyphs and the sprig drawing come from `Shared/Theme.swift`. Don't hard-code
  colors or fonts.
- Each woodland color has exactly one meaning (pine left, amber right, rain pee, bark poop, heather
  bottle, clay pumping, berry running, moss actions). Care and health stay in ink. Don't reuse a
  color for something else.
- Hairlines between sections, not cards. SF Symbols, not emoji, in the UI. Allo for all text.
- Motion stays small and must respect Reduce Motion.
- UI copy is short, plain and sentence case.
