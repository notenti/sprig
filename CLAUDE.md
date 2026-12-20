# Sprig

A simple baby tracker for iPhone and Android: an Expo app (`apps/mobile/`) with an optional Cloudflare
Worker (`apps/server/`) that lets two parents share one baby. Three things matter, in this order when they
pull against each other:

1. **Simplicity.** A tired parent, one hand, 3 a.m. The common actions (start a feed, log a diaper)
   are one tap. Don't add a setting, screen or field when a good default will do. New log types go
   in the + sheet, not as new permanent Today sections (Today is Feed, Diaper (a diaper change, a sit on the potty or an accident, then what happened), Sleep (a nap, bedtime or back to sleep), each heading with how long since its last one, Shortcuts, To do,
   Today so far). Shortcuts is the parent's own: what they add from its Edit (or by holding it, or a tile in the + sheet), and empty until they add one.
2. **Usability.** Big targets, clear state (what's running, which side is next, how long since the
   last feed), nothing that needs explaining. Every widget/Live Activity button says what it does.
3. **Data.** Logs are the baby's health record: never lose, corrupt or silently reshape them.
   The log lives on the phone and works with no account; sharing is opt-in, syncs only to the
   household's own Durable Object, and there are no analytics. History's figures must be honest:
   label units and periods, compare like with like, don't chart what wasn't recorded.

`README.md` is the overview with screenshots (`docs/img/readme/`; `sprig://demo` in a debug build
fills an empty log with made-up data for them), `docs/features.md` describes every feature,
`docs/design.md` the design language, `docs/architecture.md` how it fits together,
`docs/releasing.md` how builds reach phones, `docs/verifying.md` how to check a change in the running app, and `BACKLOG.md` is the to-do list (delete items there when they're done). Read them before
larger changes. Sprig began as a SwiftUI app; the Expo app replaced it in place (same iPhone bundle
id) in December 2026, and its code is gone from the tree (git history has it).

## The monorepo

npm workspaces:

- `apps/mobile/` (Expo), `apps/server/` (Worker), `packages/shared/` (`@sprig/shared`, imported by
  name). Run `npm install` once at the repo root; there is one lockfile, at the root.
- New code goes under `apps/` or `packages/`, never a new top-level folder.
- Use the `cf` CLI for Cloudflare (no Wrangler file). Don't deploy without asking.

### The Expo app (`apps/mobile/`)

- Build and run: README › The Expo app. `android/` and `ios/` come from `npx expo prebuild` and are
  git-ignored; change native config in `app.json` or a config plugin, never in those folders.
- Android package `com.notenti.sprig`; debug builds keep the standard RN `debug.keystore` (its SHA-1
  is on the Google OAuth Android client). iOS debug bundle id `dev.local.sprig.expo`, App Group
  `group.dev.local.sprig.expo`. `SPRIG_RELEASE_PREFIX` (`app.config.js`) gives a release build the
  real identity (`docs/releasing.md`). The App Group is always `group.` + the bundle id. Never
  install a release-identity build on a device or Simulator yourself: it would replace the
  family's installed app. Release builds go out only through TestFlight and Play.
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
- Apple Watch: `targets/watch/` (app) and `targets/watch-widget/` (complications) get their data only from the phone,
  over WatchConnectivity (`modules/live-activity/ios/WatchLink.swift`); their taps come back into the same pending
  queue as the widgets'. Their colors are palette.ts's dark ones and their space `SPACE`, in `WatchShared.swift`
  (`npm test` checks both). A new snapshot field the watch reads must be optional there.
- The iOS simulator only gets the App Group when the build is signed: build with
  `CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual`, not `CODE_SIGNING_ALLOWED=NO`.
- An iOS form sheet with a scroll view must hold exactly the header (`collapsable={false}`) and
  the scroll view: no wrapper around them (`src/features/editor/Form.tsx`).
- Check `npm run typecheck`, `npm test` and `npm run check` (formatting and lint, `npm run fix` fixes
  what it can; all three at the repo root), as
  `.github/workflows/checks.yml` does on every pull request; then the change on the Android
  emulator and the iOS Simulator, light and dark. Delete test entries you add. The family's real
  log is on their phones and in the household on the deployed Worker: never touch it.
- Verify every change end to end before opening a pull request, like a parent would use it, and
  keep the proof (screenshots, the app's stored state): `docs/verifying.md`. In short,
  `npm run verify -- up` starts a local Worker, Metro (:8091) and this checkout's own simulator with
  the debug build; `reset`, `demo`, `open <route>`, `signin`, `share` and `partner <user> …` set the
  scene; tap through the change; `shot <name>` and `state` are the proof; `down` stops it all. It
  never uses another session's simulator, Metro or the deployed Worker. Debug builds answer
  `sprig://dev` (`src/app/dev.tsx`) for this.

## Git and CI

- `main` is protected: work on a branch, open a pull request and squash-merge it. Don't force-push
  or push straight to `main`. The Checks workflow runs on every pull request; it isn't required,
  so wait for it (and build locally) before merging.
- `.github/workflows/mobile-ios-release.yml` uploads the iPhone app to TestFlight on `mobile-v*`
  tags (and by hand) through `apps/mobile/scripts/release-ios.sh`, and
  `.github/workflows/mobile-android-release.yml` uploads the Android app to Play's internal track
  (`scripts/release-android.sh`). Pushing such a tag ships both to testers: ask first.

## Data rules

- Store values in metric (mL, kg, cm, °C); convert only for display (`src/data/units.ts`).
- The cell spec in `packages/shared/src/entries.ts` is the schema for every phone and the server.
  Add cells as optional; never rename or retype a cell or change an enum raw value (they're
  stored, synced to phones running older builds, and exported). An older build must keep working
  with a newer phone's rows in the same household. If a real migration is unavoidable, say so and
  plan it before writing code.
- A new field or kind needs to reach every place data shows up: the shared cell spec, editor, log
  row (`src/data/describe.ts`), its group in `src/data/groups.ts` (History's topics), CSV export
  (`src/data/csv.ts`) and, if relevant, History's trends, the widgets (Android
  `src/widgets/android/`, iPhone snapshot `src/widgets/ios.ts`).
- Bottles count as feeds everywhere (Today, History, widgets) but never change the suggested
  nursing side.
- `src/features/growth/standardsData.ts` is generated by `scripts/generate_growth_standards.py`;
  don't edit it by hand.
- Health thresholds (fever at 100.4 °F / 38 °C, red/white/black poop warnings) are deliberate.
  Don't change them or add medical claims without the user asking.

## Design rules

- All colors, type, space and glyphs come from `src/ui/palette.ts`, `src/ui/space.ts` and `src/ui/theme.tsx`; the
  iPhone widgets keep a matching copy of the colors and space in `targets/widget/Theme.swift`, and the website's
  `site.css` one of the space (`npm test` checks both). Don't hard-code colors, fonts or spacing.
- Building or restyling any UI: follow the `ui` skill (`.claude/skills/ui/SKILL.md`). In short, color goes by
  family (pine left, amber right, heather bottle, pumping and solids, rain pee, bark poop, iris diaper and potty,
  dusk sleep, tide tummy time and bath); glyphs are ink on a badge of that color; actions, a running timer and
  health are ink. Fill strength goes solid (the main tap, through
  `solid()`), tinted, wash, outline (live state only).
- Space comes from `SPACE` (`src/ui/space.ts`): multiples of 4, picked by how closely two things belong together
  and closer inside a group than around it (ui skill §4); `npm test` fails on a bare number in a padding, margin
  or gap.
- Hairlines between sections, not cards (settings pages are the one exception: their rows sit on soft panels,
  `SettingsGroup`). Sprig's own glyphs (`Icon`, drawn from
  `src/ui/glyphs.ts`), not emoji or system icons, in the UI. Allo for all text. After changing a
  glyph run `node apps/mobile/scripts/glyphs.mts`: it writes the iPhone widget's asset catalog (Control Center's
  controls get the glyphs as custom SF Symbols there too, and Android's feed notification its icon),
  and `npm test` fails until they match. Only system UI keeps SF Symbols (the
  "Add something from earlier" menu, App Intents).
- Drawing or changing a glyph: follow the `icons` skill (`.claude/skills/icons/SKILL.md`).
- The app icon is drawn once, in `apps/mobile/assets/source/icon.svg`; `node apps/mobile/scripts/icons.mts`
  makes the app's icon files and the kit in `docs/brand/icon` (its README says what each is for). Never
  edit a generated icon by hand.
- Motion stays small and must respect Reduce Motion (`docs/motion.md`: `Press`, `Rolling`, named springs and haptic words, checked by `npm test`). Something with more to show unfolds in place (its own
  surface grows down, its button rolls to its new word), not a sheet from the bottom: ui skill §9.
- UI copy is short, plain and sentence case.
- Sprig is a simple baby tracker, not "a log". In UI copy, website and store text, "log" is only a verb
  ("Log pee", "nothing logged yet"); the screen of past entries is **History**; what two parents share is
  the baby ("Share with a partner", "Stop sharing"), not "the log". In code and internal docs, the log is
  still the name of the store (`src/data/log.ts`), and the `/log` route stays (widgets link to it).
