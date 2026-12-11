# Releasing Sprig

How the app (`apps/mobile/`) gets to phones, and where each part of the set-up stands.

## Where things stand

As of 2026-12-10.

| | State |
| --- | --- |
| iPhone → TestFlight | **Working.** CI uploads on `mobile-v*` tags; build 2.0.0 (20261210.2008) is in the OT group. |
| The iPhone switch | **Done.** The family iPhone runs the Expo app under the Swift app's identity, in the household, with its full history. |
| Android → Play internal testing | **Waiting on Google's identity check** of the Play developer account. Upload key made, first bundle built. |
| Partner pushes | **Off.** Needs the APNs key and Firebase (apps/server/README.md, step 8). Widgets still update when their app syncs. |
| Apple sign-in on the Worker | **On** for the release id. The dev id (`dev.local.sprig.expo`) isn't in `APPLE_CLIENT_IDS`. |
| The Swift app | **Gone.** Replaced on the iPhone, and its code removed from the repository on 2026-12-10. |

## Shipping a build

Push a tag; both workflows run:

```bash
git tag mobile-v2.0.1 && git push origin mobile-v2.0.1
```

- `.github/workflows/mobile-ios-release.yml` runs `apps/mobile/scripts/release-ios.sh` on macOS and
  uploads to TestFlight (about 20 minutes). Builds in the OT group reach testers by themselves.
- `.github/workflows/mobile-android-release.yml` runs `apps/mobile/scripts/release-android.sh` on
  Ubuntu and uploads to Play's internal track, once its secrets are in (below).

Either can also be run from the Actions tab, or the scripts run on this Mac. A tag ships to the
family's phones: ask before pushing one.

**Deploy the Worker first** when `packages/shared/src/entries.ts` gains a kind, cell or table (as
sleep, solids, potty and the `babies` / `entries:<id>` tables did). The deployed Worker refuses
what it doesn't know cell by cell, so a phone ahead of it would sync rows without a `kind` that
partners' phones can't read, and a further baby's log would stay on one phone.

The version people see is `version` in `apps/mobile/app.json`; raise it for a release worth
noticing. Build numbers come from the clock, so every upload sorts after the last: `YYYYMMDD.HHMM`
on iPhone (as the Swift app's were) and minutes since 1970 on Android.

## iPhone

A debug build is `dev.local.sprig.expo` and sits beside the installed app. `SPRIG_RELEASE_PREFIX`
(`apps/mobile/app.config.js`) gives a release build the real identity, the one the original Swift
app had, which is how the release replaced it in place and kept its Home Screen widgets:

| | Dev build | Release build |
| --- | --- | --- |
| App | `dev.local.sprig.expo` | `<prefix>.sprig` |
| Widgets | `dev.local.sprig.expo.widgets` | `<prefix>.sprig.widgets` |
| App Group | `group.dev.local.sprig.expo` | `group.<prefix>.sprig` |

`<prefix>` is `SPRIG_ID_PREFIX`. Native code always finds the App Group as `group.` + the app's
bundle id. Never install a release-identity build on a device or Simulator by hand: it replaces
whatever Sprig is there, with its log.

`release-ios.sh` does a release prebuild, an archive and the upload, then (on this Mac) puts the
dev identity back in `ios/`. It reads `SPRIG_ID_PREFIX` and `DEVELOPMENT_TEAM` from the
environment or from `~/.config/sprig/release.env` (`KEY=value` lines, outside the repository so
every worktree finds it), and signs with an App Store Connect API key if `ASC_KEY_PATH`,
`ASC_KEY_ID` and `ASC_ISSUER_ID` are set, or else with the Apple ID signed in to Xcode. `app.json`
says the app uses no non-exempt encryption, so builds don't stop at the compliance question.

Set up once (done):

1. On the App ID `<prefix>.sprig`: App Groups, Sign in with Apple and Push Notifications. Xcode's
   automatic signing turned the last two on during the first archive.
2. The app in App Store Connect and the OT testing group.
3. `<prefix>.sprig` in the Worker's `APPLE_CLIENT_IDS` (also in `~/.config/sprig/secrets.json`, so
   deploys keep it). When pushes are set up, it's also `APNS_TOPIC`.
4. Repository secrets: `SPRIG_ID_PREFIX`, `DEVELOPMENT_TEAM`, and the API key `ASC_KEY_ID`,
   `ASC_ISSUER_ID`, `ASC_KEY_P8` (Admin role, so the runner can make its signing certificate). The
   key file is in `~/.appstoreconnect/private_keys/`.

## Android

Release builds are signed with the Play upload key when it's in the environment
(`apps/mobile/plugins/withReleaseSigning.js`); without it they keep the debug key. The upload key is
`~/.config/sprig/upload.p12`, alias `upload`, with its password in the macOS Keychain item
`sprig-upload-key` (`security find-generic-password -s sprig-upload-key -w`). Back both up: Google
can reset a lost upload key, but it takes days.

Still to do, once Google has verified the account:

1. In the Play Console, create the app with package `com.notenti.sprig`. Under Test and release ›
   Testing › Internal testing, add the testers' Google accounts, create a release with the bundle
   from `release-android.sh` (keep the Google-managed app signing key), and roll it out. Testers
   accept through the opt-in link.
2. Google sign-in: Play re-signs the app with its own key, so put the **app signing key** SHA-1
   (Test and release › App integrity) on a new Android OAuth client for `com.notenti.sprig` in
   Google Cloud, next to the debug keystore's.
3. For CI: in Google Cloud, enable the Google Play Android Developer API and create a service
   account with a JSON key; in the Play Console, Users and permissions › invite its email with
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

4. Move the Pixel over. A phone with a debug build (`adb install`) can't take the Play build over
   it, because the signatures differ, and uninstalling deletes its local log. Check the household
   has everything, uninstall, install from Play and sign in.

To sideload instead, without Play: `./gradlew assembleRelease` in `apps/mobile/android`, then
`adb install -r app/build/outputs/apk/release/app-release.apk` (debug-signed, for your own phone).

## How the iPhone moved off the Swift app

For the record (2026-12-10). The Swift app exported its full log as JSON (History › More › Export
for the new app); the Expo app on the Pixel checked and imported it (329 entries) and synced it to
the household. The TestFlight build then installed over the Swift app on the iPhone, which signed
in and joined the household. The Swift app's SwiftData store was never opened and stays in the App
Group container; the export is backed up in `~/Documents/sprig-backup-20261210-1431`. The importer
and the Swift code were then removed; both are in git history (before the commit that removed
`App/`).
