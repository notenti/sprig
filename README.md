# Sprig — a simple baby log

[![iOS](https://github.com/notenti/sprig/actions/workflows/ios.yml/badge.svg)](https://github.com/notenti/sprig/actions/workflows/ios.yml)

A native SwiftUI app for iPhone (iOS 26+) that logs pee and poop diapers and times breastfeeding
on each side. Everything is stored on the device (SwiftData in an App Group; no iCloud, no server).

Sprig is iOS-only today. Android and possibly a web version may follow; the data model and design
language below are the parts meant to carry over.

## What's in it
- **Today**: time since the last feed, pee and poop (while feeding, the first column is the
  feed's running clock instead), then one section per log type, each with its last entry under
  the title. **Feed** holds both kinds of feeding: nursing, where each feed starts
  on the side the last one finished on (a big Start button for that side, "Where you left off",
  and a smaller ▶ button for the other, which asks before starting off-turn), and a Bottle button whose sheet picks breast milk or formula and the amount. While nursing
  the section keeps its title, with when the feed started and **Done** beside it, and each side
  keeps its own clock in a tile (tap a side to switch, the running side to pause). Bottles count as a feed but don't change which breast is next.
  A bottle can be logged afterwards (with an optional end time) or timed: **Start Bottle Timer** in
  the sheet turns the Feed section into a running bottle clock, and **Done** asks for the amount.
  **Diaper** buttons open a sheet to set the time and amount, plus a poop's color and consistency
  (red, white or black colors show a note to call the pediatrician). Below them, one row per type with a
  single button on the right: pumping, tummy time (a timer that keeps running with the app closed;
  touch and hold to add one from earlier), bath, medicine, temperature (with a fever flag at
  100.4 °F / 38 °C) and growth. Settings › Show on Today picks which rows appear (pumping and tummy
  time by default); hidden ones are still in the + menu and show up on a day they're logged.
  Today's log is at the bottom: a ribbon of the day (nursing spans in each side's color, bottle
  ticks, pee and poop dots, a line at now), then a timeline where each feed is a row, the time
  since the previous feed sits on the rail, and diapers tuck into the gap they happened in. It
  shows the last six hours (at least four entries), with Show all for the rest of the day. Tap
  the ribbon to jump to the entry nearest that time. Tap the day's counts beside Log to open the
  full day.
- **Day timeline**: one day, midnight to midnight, on a scrolling hour scale. Feeds, bottles,
  pumping and tummy time draw a bar on the rail as tall as they lasted (nursing in each side's
  color, care in muted ink); each entry's row carries its usual icon and sits level with its start.
  Anything that began while a feed or session was still going is listed under it. Night hours are
  shaded, the rail turns dashed after now, and a running entry is outlined in berry. Arrows move a
  day at a time. Open it from Today's Log counts or any day header in History.
- **Entry details**: tapping an entry in Today's log or the day timeline opens it in full: what it was (sides and times,
  poop color and consistency, bottle contents and amount), how it sits among the others (time since
  the previous feed and until the next, the week's typical feed length, time since the last pee or
  poop and the count by that time against the usual range), and the last seven days of the same
  thing as bars with a dashed average of the days before (today's bar says "so far"). Add a note in
  place, step to the previous or next entry from the bottom bar, or Edit and Delete. The average leaves out days
  with nothing of that sort logged, but a logged day with none (no poop, say) counts as zero.
- **Growth**: weight, length and head charts over time, each with the latest value and the change
  since the previous measurement (drag to read any point), and every measurement listed below.
  With a birth date and sex (Settings › Baby), each chart shades the WHO Child Growth Standards
  bands (15th–85th, 3rd–97th, dashed median, birth to 24 months) and shows the percentile. The WHO
  tables are built into the app from the CDC's copies (`tools/generate_growth_standards.py`).
- **Rhythm**: a newborn's day and night rhythm (a full feed, a fresh diaper, tummy time and a nap
  every three hours from 7 am, cluster feeding from 7 pm, a wind-down and bed around 10:30 pm, one
  night feed) on the day timeline's clock, each block as tall as it lasts. A general guide to look at,
  not a plan to follow; the times are fixed for now.
- **Units**: Settings › Units, automatic from the region or set to metric or US.
- **History**: everything grouped by day (tap a day's header for its timeline), tap to edit, swipe to delete, filter (all, feeds, diapers,
  pumping, health, care), CSV export, and More › Export for the new app: a full-detail JSON file
  (every feed segment, every field) for the Expo app's Settings › Move from the old app.
- **Insights** (Swift Charts), in three tabs, by Day / Week / Month with swipe or arrows to move
  between periods. Each tab has its own summary compared with the previous period, and its own charts:
  - **Feeding**: feeds a day (nursing and bottles together), nursing time, average nursing and gap,
    bottle and pumped volume, longest stretch; feeding by day as Feeds, Time on each side or bottle
    Volume; pumping by day; a time-of-day heatmap; a typical day; left vs right balance.
  - **Diapers**: diapers, pee and poop a day and the longest run without a poop; diapers by day,
    heatmap and typical day.
  - **Care**: tummy time a day, sessions, longest session and baths; tummy time by day.
  A single day shows a 24 h timeline for the tab instead. Tap or drag on a chart to see exact values.
- **Widgets**: "Since Last" (small, medium with buttons, Lock Screen circular / rectangular /
  inline) and "Quick Log" (small: a big Start button for the side up next that also says how long since the
  last feed, over round Pee, Poop and Both buttons; the medium Since Last widget has the same buttons beside
  its status, with a smaller ▶ for the other side, which opens Sprig to ask first, as on Today). Between feeds they say which side to start
  on and show the last feed's sides in order (a bottle when it is newer, counted in the day's feeds); while nursing they show the side in use and its time, and the buttons become
  a remote. Every button shows what it does: ▶ starts a side, ⏸ pauses the running side, ⇄ switches
  to the other side, ✓ Done saves the feed. Settings › Ask for amount decides whether the Pee,
  Poop and Both buttons log at once or open Sprig to set the amount. A tapped diaper button dims
  while it saves, then shows ✓ Logged for a few seconds.
- **Live Activity**: Lock Screen and Dynamic Island timers with the same ⏸ / ⇄ / ▶ side buttons and ✓ Done.
- **Controls** for Control Center, the Lock Screen, or the Action button: Log Pee, Log Poop,
  Log Pee + Poop, Start Nursing. **Siri / Shortcuts**: "Log pee in Sprig", "Start nursing on the left in Sprig",
  "Stop nursing in Sprig".

## Design
The look is quiet and warm: charcoal on white, [Allo](https://github.com/joshpuckett/allo), a rounded sans by Josh Puckett, for
all text, hairlines between sections instead of cards, and SF Symbols glyphs instead of emoji. Each
woodland color stands for one thing and shows up wherever that thing does: pine for the left side,
amber for the right, rain blue for pee, bark for poop, heather for bottles, clay for pumping, berry
for a running timer and moss for actions. Care and health (tummy time, baths, medicine, temperature,
growth) stay in plain ink so the color keeps its meaning. The sides are drawn as a bra instead
of L and R: a single side is one filled cup beside a pale outline, and for a feed each cup fills from
the bottom by its time there, so a lopsided feed shows at a glance. The last feed's split is one bra
with each side's time beside its cup, left time on the left, right time on the right. Motion is small and playful: a glyph hops
when its entry is logged, the teddy bear breathes while tummy time runs, chart bars rise into place
and the Insights tab underline slides. Reduce Motion turns it off.
The palette, type, glyphs and the drawn sprig all live in `Shared/Theme.swift`. Allo is bundled
as one variable font under the SIL Open Font License (`Shared/Fonts/Allo-OFL.txt`).

## Build
Needs Xcode 26 or later and [XcodeGen](https://github.com/yonaskolb/XcodeGen). The Xcode project is
generated from `project.yml` and isn't checked in; regenerate it after adding, removing or renaming
a file.
```
brew install xcodegen   # once
xcodegen generate
open Sprig.xcodeproj
```
To run on your iPhone, copy `Config/Local.xcconfig.example` to `Config/Local.xcconfig` (git ignores
it), set your Team ID and a bundle ID prefix you own, and run `xcodegen generate`. The bundle IDs and
the App Group all follow from that prefix. Without the file, Sprig builds for the simulator only.

To ship to TestFlight, run `tools/release.sh`. It archives a Release build, stamps it with a
time-based build number and uploads it. You need a paid Developer Program team, the app created in
App Store Connect, and your Apple ID signed in to Xcode (or an API key in `ASC_KEY_PATH`,
`ASC_KEY_ID` and `ASC_ISSUER_ID`). Testers get it in the TestFlight app once processing finishes.
TestFlight builds expire after 90 days.

Debug builds can load 45 days of sample data: History → ⋯ → Load Sample Data, or launch with
`-seedSampleData`.

## The Expo app (Android and iOS)
`apps/mobile/` is the Expo rewrite (`docs/android-and-sharing-plan.md`): Today, the editors,
History with CSV export, entry details (tap an entry in Today's log or the day timeline: what it
was, the feeds or diapers around it, the last seven days of the same, a note; previous and next
step through the day), the day timeline (tap Today's Log header or a History day; drawn to scale
with `react-native-svg`, long-press a row to delete), Rhythm (from the day timeline), Insights
(Feeding, Diapers and Care by day, week or month, each figure against the period before; the pure
aggregation is `src/features/insights/stats.ts`, a port of `Stats.swift`, and the bar charts are
`react-native-gifted-charts`, styled once in `src/features/insights/charts.tsx`; tap a bar for its
numbers), Growth (from the Insights header: weight, length and head against the WHO 3rd–97th and
15th–85th percentile bands, the same gifted-charts line chart; in a debug build
`sprig://growth?preview=1` shows made-up measurements without touching the log), Settings, and the
home-screen widgets on both platforms. Android has Since last feed and Quick Log (start the side
up next, or pause, resume and finish a feed; log a pee, poop or both), drawn in JS and run as a
headless task that writes through the Tracker. iPhone reuses the SwiftUI widgets plus the Log Pee,
Log Poop, Log Pee + Poop and Start Nursing controls; their taps (diapers, and starting, switching,
pausing and finishing a feed) are queued in the App Group
(`targets/widget/PendingActions.swift`) and written by the app when it next opens
(`src/widgets/pending.ts`) at the time they were tapped, each taken off the queue first so a
replay never logs twice. Starting the side that isn't up next opens the app to ask, as on Today.
During a feed Android shows an ongoing notification (`modules/feed-notification`, a small local
Expo module): the whole feed counting up on its own, the side, and Pause, Switch and Done buttons
that run as a headless task through the Tracker, with the app open or not. It asks Android 16 to
promote it to a Live Update (status bar chip), which Android 16 QPR1 (API 36.1) and later do.
iPhone shows the SwiftUI Live Activity (Lock Screen and Dynamic Island) during a feed, started,
updated and ended by the app from the log (`modules/live-activity`). Its side and Done buttons, and
the widgets' nursing buttons, are LiveActivityIntents compiled into the app
(`plugins/app-intents`, added by `plugins/withAppIntents.js`), so iOS runs them in the app's
process: they update the activity and widgets at once and queue the tap, which the app writes
through the Tracker straight away. The Expo app targets iOS 26. Siri and Shortcuts use the same
intents, with the Swift app's phrases: "Log pee in Sprig", "Start nursing on the left in Sprig",
"Start nursing in Sprig" (the side up next), "Stop nursing in Sprig", plus Pause or Resume Nursing
in Shortcuts. The app also syncs the Live Activity whenever it comes to the front, since iOS only
lets it start one from there.
When one parent logs something, the Worker sends the household's other phones a silent push
(APNs on iPhone, FCM on Android) a couple of seconds later; each wakes, syncs and redraws its
widgets (`src/sync/wake.ts`). It needs the push secrets on the Worker and, on Android, a Firebase
`google-services.json` (apps/server/README.md); without them widgets update when their app syncs.
Notification permission is asked the first time a feed starts with the app on screen. It keeps the log
in a TinyBase store saved to SQLite on the phone and works with no account; sharing with a partner
comes with the household server.

Needs Node 22+, JDK 17, the Android SDK (platform 36, NDK 28.2) and, for iOS, Xcode with CocoaPods.
Run `npm install` once at the repo root (one lockfile for every workspace).

```bash
cd apps/mobile
npx expo prebuild               # generates the git-ignored android/ and ios/ folders
npx expo run:android            # debug build on a running emulator or a phone over USB
npx expo run:ios                # debug build in the iOS Simulator
npx expo start                  # Metro alone, for a debug build that's already installed
```

Release APK to sideload on your own Android phone (no Play Store, no EAS):

```bash
cd apps/mobile/android && ./gradlew assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk
```

Or copy `app-release.apk` to the phone and open it (allow "Install unknown apps" for the app you
open it with). It's signed with the Expo template's debug key, which is fine for your own phone;
installing a build signed with a different key needs an uninstall first, which deletes the log, so
keep using the same machine's key or export the CSV first.

The Expo app's Android package is `com.notenti.sprig`. On iOS it stays `dev.local.sprig.expo` for
now, separate from the Swift app, so both can be installed side by side. In debug builds,
Settings › Debug measures save time. Screenshots are in `docs/img/expo/`.

### Moving from the Swift app

In the Swift app, History › More › Export for the new app writes `sprig-export.json`. In the Expo
app, Settings › Move from the old app › Import from the old app reads it
(`readSwiftExport` in `@sprig/shared`, then `Tracker.importEntries`):

- The whole file is checked first. Any bad entry, unknown field or count that doesn't add up
  refuses the file and nothing changes.
- It asks before importing, with counts per kind. Entries already in the log (same id, even one
  deleted since) are skipped, so importing twice adds nothing.
- The birth date and sex are filled in only where the new app has none.
- Every added entry is read back and compared with the file.
- The Swift app's store is only read. Keep it until the new app has been checked.

### Switching an iPhone over (phase 6)

A normal build is `dev.local.sprig.expo` and sits beside the Swift app. A release build takes the
Swift app's identity, so installing it replaces that app in place: same bundle id
(`<prefix>.sprig`), App Group (`group.<prefix>.sprig`) and widget extension (`<prefix>.sprig.widgets`),
with the same widget and control kinds. Home Screen widgets and controls stay where they are.
Version 2.0.0 is above the Swift app's 1.1, and build numbers are the upload time, as for the Swift
app. `<prefix>` is `SPRIG_ID_PREFIX` from
`Config/Local.xcconfig`. Native code always finds the App Group as `group.` + the app's bundle id.

Once, in Apple's developer site and App Store Connect:

1. On the App ID `<prefix>.sprig`, turn on Sign in with Apple and Push Notifications next to App
   Groups. The widget App ID `<prefix>.sprig.widgets` keeps just App Groups.
2. Create the app in App Store Connect for `<prefix>.sprig`, if there isn't one, for TestFlight.
3. Add `<prefix>.sprig` to the Worker's `APPLE_CLIENT_IDS` secret (comma-separated, keep the dev
   id), and use it as `APNS_TOPIC` (apps/server/README.md).

Each release goes up with `apps/mobile/scripts/release-ios.sh`, the Expo app's `tools/release.sh`:
a release prebuild, an archive, and an upload stamped with the time (YYYYMMDD.HHMM). `app.json`
says the app uses no non-exempt encryption, so App Store Connect doesn't ask.

- **CI** (`.github/workflows/mobile-ios-release.yml`): push a `mobile-v*` tag, or run it from the
  Actions tab. It needs repository secrets `SPRIG_ID_PREFIX`, `DEVELOPMENT_TEAM` and an App Store
  Connect API key with the Admin role, so Xcode can make the signing certificates:
  `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` (the `.p8` file's contents).
- **This Mac**: run the script. It reads `Config/Local.xcconfig`, signs with the Apple ID in Xcode
  (or the `ASC_*` key, if set), and puts the dev identity back in `ios/` when it's done.

On the phone being switched, in this order:

1. In the Swift app, History › More › Export for the new app, and save `sprig-export.json` to Files.
2. Install the TestFlight build. It replaces the Swift app; the widgets stay.
3. Sign in, join the household with an invite code, then Settings › Move from the old app ›
   Import from the old app. Check the counts against the Swift app's History.

The new app never opens the Swift app's SwiftData store, which stays in the App Group container
untouched. If the export was missed, a build of the Swift app can still read it.

### Google Play internal testing

Android releases go to Play's internal testing track, where testers' phones update the app like any
Play app. `apps/mobile/scripts/release-android.sh` builds the signed app bundle (version code:
minutes since 1970), and `.github/workflows/mobile-android-release.yml` builds and uploads one on
`mobile-v*` tags (the same tags as the iPhone workflow) or by hand. Release builds are signed with
the upload key when it's in the environment (`plugins/withReleaseSigning.js`); otherwise they keep
the debug key.

Once:

1. Make the upload key. The password goes into the macOS Keychain, where the script finds it:

   ```bash
   security add-generic-password -s sprig-upload-key -a sprig -w
   ```

   ```bash
   mkdir -p ~/.config/sprig && P=$(security find-generic-password -s sprig-upload-key -w) keytool -genkeypair -storetype PKCS12 -keystore ~/.config/sprig/upload.p12 -alias upload -keyalg RSA -keysize 2048 -validity 10000 -storepass:env P -dname "CN=Sprig"
   ```

   Back it up: Google can reset a lost upload key, but it takes days.
2. In the Play Console, create the app with package `com.notenti.sprig`. Run the script, upload the
   bundle under Testing › Internal testing, add the testers' Google accounts, and roll it out. Play
   App Signing turns on with it.
3. Google sign-in: Play re-signs the app with its own key, so copy the **app signing key** SHA-1
   (Test and release › App integrity) into a new Android OAuth client in Google Cloud for
   `com.notenti.sprig`, next to the debug one.
4. For CI, in Google Cloud: enable the Google Play Android Developer API, create a service account
   and a JSON key for it. In the Play Console, Users and permissions › invite its email with
   release rights for Sprig. Then:

   ```bash
   base64 -i ~/.config/sprig/upload.p12 | gh secret set SPRIG_UPLOAD_KEYSTORE_B64
   ```

   ```bash
   security find-generic-password -s sprig-upload-key -w | gh secret set SPRIG_UPLOAD_PASSWORD
   ```

   ```bash
   gh secret set PLAY_SERVICE_ACCOUNT < path/to/service-account.json
   ```

A phone with a debug build installed (`adb install`) can't take the Play build over it: the
signatures differ. Check the household has everything, uninstall, install from Play and sign in.

### Sharing

Sharing is optional and lives in Settings › Sharing; the log always works on its own. On iPhone,
Apple's **Sign in with Apple** button (`expo-apple-authentication`) sends the identity token to
`POST /auth/apple`; the Worker's `APPLE_CLIENT_IDS` holds the iOS bundle id. On Android,
**Sign in with Google** uses Credential Manager (`apps/mobile/modules/google-sign-in`, a small local
Expo module) with the web client id as the server client id (`expo.extra.googleServerClientId`); the
Worker verifies the ID token and returns a session, kept in the secure store. Then:

- **Start sharing this log** creates a household. **Invite a partner** shows a code like `ABC-234`
  (one live code, 48 hours, works once) with **Send code**. The partner signs in and types it.
- **Leave household** stops sharing on this phone; the log stays. The last one in is offered
  **Delete shared log** instead, which deletes the household and its log on the server for everyone
  (each phone keeps its own copy).
- At launch, on resume and when the socket keeps failing, the app asks `GET /me` and follows it: the
  same household keeps syncing; none stops; a different one empties a log that synced with another
  household first (asking before, when it's the person's own step). A 401 signs out quietly.

The server is `expo.extra.serverUrl` in `app.json`, the deployed Worker. Google sign-in only works
with an account on the phone that is one of the OAuth consent screen's test users, in a build signed
with the debug keystore (its SHA-1 is on the Android OAuth client). Apple sign-in needs a build
signed by the team (Sign in with Apple and the App Group `group.dev.local.sprig.expo` are on both app
ids); a Release build carries its own JavaScript, so it runs on an iPhone without reaching Metro.

To try sharing without Google, run the Worker locally (`npx cf dev --port 8787` in `apps/server`,
with a `SESSION_SECRET` of 32+ characters in its git-ignored `.dev.vars`), sign a session for a
made-up user such as `google:test-a` with that secret (HS256, issuer `sprig`, audience
`sprig-session`), and paste it into Settings › Sharing › Sign in with a session in a debug build.
On the Android emulator run `adb reverse tcp:8787 tcp:8787` and use `http://localhost:8787`, as on
the iOS Simulator.

## Repository layout
| Path | What's there |
| --- | --- |
| `App/` | The app target: screens, Insights (`Stats.swift`), sample data |
| `Shared/` | Compiled into the app and the widgets: models, `Tracker`, intents, theme, units |
| `Widgets/` | The widget extension: widgets, controls, Live Activity |
| `Config/` | Shared build settings; your signing goes in the git-ignored `Local.xcconfig` |
| `tools/` | Scripts that generate checked-in code (WHO growth tables) |
| `design/` | Design references |
| `project.yml` | XcodeGen spec for the Xcode project |
| `apps/mobile/` | The Expo app for Android and iOS (`@sprig/mobile`) |
| `apps/server/` | The Cloudflare Worker for household sync (`@sprig/server`) |
| `packages/shared/` | The entry schema both use (`@sprig/shared`) |
| `BACKLOG.md` | The to-do list |

## Development workflow
- Work on a branch and open a pull request; it merges into `main` as one squashed commit. No
  review or CI is required, so a change merges as soon as you merge it.
- CI (`.github/workflows/ios.yml`) regenerates the project and builds for the simulator when a
  release tag (`v1.2`, `v1.2.3`) is pushed. To check a branch first, run the iOS workflow by hand
  from the Actions tab. There's no test target yet; the build is the check.
- Merged branches are deleted automatically. Dependabot opens at most one pull request a month to
  bump the CI actions.

## How it fits together
- `Shared/Tracker.swift`: the only writer. Every change saves, writes a small widget snapshot JSON
  to the App Group, reloads widgets and updates the Live Activity.
- `Shared/Intents.swift`: App Intents are `LiveActivityIntent`s, so widget, control and Live
  Activity buttons run inside the app's process.
- `App/Stats.swift`: pure aggregation (per hour, per day, heatmap, summaries) behind the charts.

## Working on Sprig with Claude Code desktop
Most of Sprig was built in the Code tab of the Claude desktop app. A few things that make that
loop quick:
- **Watch it in the iOS Simulator panel.** Ask Claude to run the app and it builds, launches it in
  the simulator beside the conversation, and checks its own work with screenshots and taps. You can
  tap along in the same panel.
- **Jump straight to a screen** with a launch argument (Debug builds): `-insightsPreview` opens
  Insights on in-memory sample data, `-growthPreview` does the same for Growth, `-rhythmPreview` opens Rhythm, `-dayPreview` opens today's timeline, `-historyPreview` opens History, `-todayPreview` opens Today, `-accessoryGallery`
  shows every Lock Screen widget size, and `-seedSampleData` fills the real store with 45 days of
  data. The previews never touch what you've logged, so they're the safe way to check charts.
- **Run `xcodegen generate` after adding a file**: the project is generated from `project.yml`,
  so a new `.swift` file isn't built until it's regenerated. Say so in your request, or Claude
  will do it when the build can't find a type.
- **Be specific about what's yours.** If you've logged real entries in the simulator, say so;
  Claude keeps to its own test entries and deletes them afterwards.
- **Ask for a critique.** "Take a holistic look at Today and Insights" or a UX review pass is a
  good way to catch things that grew organically before building more.
