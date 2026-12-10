# Phase 0: what the spikes proved

Phase 0 of [the plan](../android-and-sharing-plan.md) had to prove the risky parts before any real
rewrite. All three parts are a go. Two side spikes changed how phase 1 and 2 should be built.
Everything here is throwaway code that the real phases replace.

Paths in these notes are as of commit af055a6. Since then `mobile/` is `apps/mobile/`, `server/` is
`apps/server/`, and `spikes/` is gone (restore it with `git restore --source af055a6 spikes`).

| Spike | Call | Note |
| --- | --- | --- |
| Android widget in TypeScript (`react-native-android-widget`) | Go | [android.md](android.md) |
| Existing SwiftUI widget as an Expo target, reading an App Group snapshot | Go | [ios.md](ios.md) |
| Worker: Google sign-in, one SQLite Durable Object per household, sync | Go | [server.md](server.md) |
| iOS widgets in TypeScript with `expo-widgets` instead | No-go for now | [ios-expo-widgets.md](ios-expo-widgets.md) |
| A sync engine instead of hand-rolled sync | Adopt TinyBase | [sync-engines.md](sync-engines.md) |

![Android widget](img/android-widget-after-app-feed.png) ![iOS widget](img/ios-widget-light.png)

## Changes to the plan

- **The Expo app lives in `mobile/`, not `app/`.** `app/` is the same folder as `App/` on the
  Mac's case-insensitive disk.
- **Sync: TinyBase** (`WsServerDurableObject` on the server, the Expo SQLite persister on the
  phone), not hand-written push and pull. It brings the phone half (outbox, retries, live queries)
  and merges per field, so two parents editing different fields of one entry both keep their edit.
  Deletes stay soft: the server refuses hard deletes. Keep the Worker's sign-in and invites.
- **One generic records table** instead of mirroring `feeds`, `diapers` and `events`.
- **iOS widgets stay SwiftUI**, but their buttons become Swift App Intents that write straight to
  the shared store, so a tap never waits for the app or JavaScript.
- **The Android widget can't show a ticking timer.** Phase 5 picks an absolute time
  ("fed 2:15") or frequent redraws.

## Risks still open

- **TinyBase save cost.** It rewrites the whole store on every save: 100 to 150 ms at two years
  of entries on this Mac (measured), slower on a phone (guess). Measure on a phone in phase 2; if
  too slow, write an incremental persister.
- **Widget buttons that write data on iOS** (not built) and the Live Activity and controls
  (not tried with the Expo app).
- **Phone clocks.** Conflicts are decided by each phone's edit time; a wrong clock skews them.
- Nothing ran on a real phone, a signed build or EAS.

## Toolchain this needed

JDK 17 (Homebrew `openjdk@17`, set `JAVA_HOME`), Android SDK with `platforms;android-36` and
`android-37.0`, build-tools 36.0.0, NDK 28.2.13676358 and CMake 3.22.1, an API 36 emulator, and
CocoaPods (run `pod install` with `LANG=en_US.UTF-8` on Ruby 4).

## What you set up before phase 1 deploys

Phase 1 is built. [`apps/server/README.md`](../../apps/server/README.md) has the full list and the deploy steps.

- A Cloudflare account with spending alerts.
- Google OAuth client ids for Android (package and signing SHA-1, debug and release), iOS and web.
- Sign in with Apple on the iOS App ID.
- Worker secrets `GOOGLE_CLIENT_IDS`, `APPLE_CLIENT_IDS` and `SESSION_SECRET`.
