# Releasing Sprig

How the app (`apps/mobile/`) gets to phones, and where each part of the set-up stands.

## Where things stand

As of 2026-12-13.

|                                 | State                                                                                                                                                                                                                        |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iPhone → TestFlight             | **Working.** CI uploads on `mobile-v*` tags to the OT testing group. The family iPhone runs it.                                                                                                                              |
| Android → Play internal testing | **Working.** CI uploads on `mobile-v*` tags. The Pixel still runs a sideloaded build (Android, step 4).                                                                                                                      |
| The sync Worker                 | **Deployed** from main at https://api.sprigbaby.app. The Sign in with Apple key is still empty (`apps/server/README.md`, step 9).                                                                                            |
| Partner pushes                  | **Keys set** on the Worker (APNs and FCM). FCM is the Firebase project on `sprig-517314` (added 2026-12-15, Blaze plan, no Analytics); its key is `~/.config/sprig/fcm-service-account.json`. Not yet checked on two phones. |
| The website                     | **Live** at https://sprigbaby.app (`apps/web`).                                                                                                                                                                              |

## Shipping a build

Push a tag; both workflows run:

```bash
git tag mobile-v2.0.1 && git push origin mobile-v2.0.1
```

- `.github/workflows/mobile-ios-release.yml` runs `apps/mobile/scripts/release-ios.sh` on macOS and
  uploads to TestFlight (about 20 minutes). Builds in the OT group reach testers by themselves.
- `.github/workflows/mobile-android-release.yml` runs `apps/mobile/scripts/release-android.sh` on
  Ubuntu and uploads to Play's internal track. Testers' phones update from Play by themselves.

Either can also be run from the Actions tab, or the scripts run on this Mac. A tag ships to the
family's phones: ask before pushing one.

**Deploy the Worker first** when `packages/shared/src/entries.ts` gains a kind, cell or table (as
sleep, solids, potty and the `babies` / `entries:<id>` tables did). The deployed Worker refuses
what it doesn't know cell by cell, so a phone ahead of it would sync rows without a `kind` that
partners' phones can't read, and a further baby's log would stay on one phone.

The tag is the version people see on both stores: `mobile-v2.0.1` builds 2.0.1 (the scripts pass it
to `app.config.js` as `SPRIG_VERSION`, which refuses anything but `X.Y.Z`). Run from the Actions tab
or on this Mac without a release tag on the commit, a build takes `version` from
`apps/mobile/app.json`, so keep that at the last tag. (`mobile-v2.0.1` itself predates this and
went out labelled 2.0.0.) Build numbers come from the clock, so every upload sorts after the last: `YYYYMMDD.HHMM`
on iPhone (as the Swift app's were) and minutes since 1970 on Android.

## iPhone

A debug build is `dev.local.sprig.expo` and sits beside the installed app. `SPRIG_RELEASE_PREFIX`
(`apps/mobile/app.config.js`) gives a release build the real identity, the one the original Swift
app had, which is how the release replaced it in place and kept its Home Screen widgets:

|           | Dev build                      | Release build            |
| --------- | ------------------------------ | ------------------------ |
| App       | `dev.local.sprig.expo`         | `<prefix>.sprig`         |
| Widgets   | `dev.local.sprig.expo.widgets` | `<prefix>.sprig.widgets` |
| App Group | `group.dev.local.sprig.expo`   | `group.<prefix>.sprig`   |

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
5. Associated Domains, for invite links (`applinks:sprigbaby.app`, in `app.json`). Automatic signing adds it to
   the App ID on the first archive that has it; the website's `apple-app-site-association` names
   `<team>.<prefix>.sprig`. Debug builds (`dev.local.sprig.expo`) aren't in it, so links open the web page there.

## Android

Release builds are signed with the Play upload key when it's in the environment
(`apps/mobile/plugins/withReleaseSigning.js`); without it they keep the debug key. The upload key is
`~/.config/sprig/upload.p12`, alias `upload`, with its password in the macOS Keychain item
`sprig-upload-key` (`security find-generic-password -s sprig-upload-key -w`). Back both up: Google
can reset a lost upload key, but it takes days.

Set up once (done 2026-12-11, apart from step 4):

1. The Play Console app `com.notenti.sprig`, with Google-managed app signing. Internal testing
   uses the "Sprig Testers" email list. A tester accepts once through the opt-in link (Internal
   testing › Testers › Join on the web), then installs Sprig from the Play Store. The Play
   Console app only manages releases; it never installs them.
2. Google sign-in: Play re-signs the app with its own key, so the **app signing key** SHA-1
   (Test and release › App integrity) is on its own Android OAuth client, "Sprig (Play)", in the
   Google Cloud project `sprig-517314`, next to the debug keystore's client "Sprig".
3. For CI: the Google Play Android Developer API is on in `sprig-517314`, and the service account
   `sprig-play-publisher` (no Cloud roles) is a Play Console user with three rights on Sprig only:
   view app information, edit draft apps and release to testing tracks. Its JSON key lives only
   in the repository secret. The secrets were set with:

   ```bash
   base64 -i ~/.config/sprig/upload.p12 | gh secret set SPRIG_UPLOAD_KEYSTORE_B64
   ```

   ```bash
   security find-generic-password -s sprig-upload-key -w | tr -d '\n' | gh secret set SPRIG_UPLOAD_PASSWORD
   ```

   ```bash
   gh secret set PLAY_SERVICE_ACCOUNT < path/to/service-account.json
   ```

   ```bash
   gh secret set GOOGLE_SERVICES_JSON < ~/.config/sprig/google-services.json
   ```

   The last is Firebase's `google-services.json` (Firebase console › Project settings › the Android app
   `com.notenti.sprig`), which gives the app its FCM token for partner pushes. Keep a copy in
   `~/.config/sprig/` for builds on this Mac: `release-android.sh` refuses to build without it.

   To replace the key, make a new one on the service account's Keys page, set the secret again,
   delete the downloaded file, and delete the old key.

4. Move the Pixel over (not done yet). A sideloaded build can't take the Play build over it,
   because the signatures differ, and uninstalling deletes its local log. Check the household has
   everything, uninstall, install from Play and sign in. A brand-new app's Play page can show
   "not found" for up to an hour after its first release.

To sideload instead, without Play: `./gradlew assembleRelease` in `apps/mobile/android`, then
`adb install -r app/build/outputs/apk/release/app-release.apk` (debug-signed, for your own phone).

## App size

On an arm64 Android phone Sprig installs at about 42 MB (December 2026); most of it is React Native
itself (`libreactnative`, Hermes). Three things keep it there, so check them before adding a library:

- No Jetpack Compose. `@expo/ui` pulls it in (about 4 MB of Android code for one date picker and one
  menu), so the editors use `@react-native-community/datetimepicker` (Material 3 on Android, themed
  from the palette by `plugins/withMaterialTheme.js`) and the menus `@react-native-menu/menu`.
- Allo is bundled with its roundness axis pinned (`docs/design.md`): 1 MB, not 2.4 MB, in the app
  and again in the iPhone widget.
- Android builds only for phone chips (`buildArchs` in `app.json`); Play sends each phone its own.

To measure: `./gradlew :app:assembleRelease` in `apps/mobile/android`, then `unzip -l` the APK and
add up `lib/arm64-v8a/`, the `.dex` files, `res/` and `assets/`.

## The SwiftUI app

Sprig began as a SwiftUI app; the release build replaced it in place on 2026-12-10, keeping its bundle id and
Home Screen widgets. Its export from that day is backed up in `~/Documents/sprig-backup-20261210-1431`, and its
code is in git history (before the commit that removed `App/`).
