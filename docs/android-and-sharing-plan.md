# Plan: Android, sign-in and a shared household

Goal: Sprig runs on your Android phone and your wife's iPhone, you both sign in, and you both see
and log into the same baby's record, live.

**Status (2026-12-10): done through phase 6.** Both phones run the new app in one household, and
the Swift app's code is out of the repository. Play internal testing and partner pushes are the
loose ends (`docs/releasing.md`). The rest of this file is the plan as it was written.

## Decisions

| Question | Decision | Why |
| --- | --- | --- |
| Platforms | Android (you) and iPhone (your wife) | Both apps must read and write the same data |
| Backend | Cloudflare, in your account | Your choice: you keep control of the data |
| Language | **TypeScript everywhere**: one React Native (Expo) app for both phones, and the Cloudflare Worker | One language for the app *and* the server. Claude is strongest in it, and Cloudflare Workers are TypeScript already |
| Widgets | A small native layer per platform | See below |

### About widgets in a cross-platform app

Cross-platform apps can have widgets. The catch is that **the phone draws the widget, not
the app**, so each OS makes you describe the widget its own way:

- **Android**: the `react-native-android-widget` library lets you write the widget in
  TypeScript/JSX. No Kotlin.
- **iPhone**: widgets, the Live Activity and Control Center buttons must be SwiftUI. That's true
  for Flutter, React Native and every other framework. The good news is that Sprig already has
  them (`Widgets/`), so they get reused, not rewritten. The app writes a small JSON snapshot
  (the same `WidgetSnapshot` idea as today) and the Swift widget just draws it.

So about 95% of the code is TypeScript. The other 5% is the iPhone widget code that already
exists.

### Why not keep the Swift app and add a separate Android app?

Every feature would be built twice, in two languages, and kept in step forever. With one
shared app, the next feature is built once.

## How sharing works

- **Household**: one baby's record, shared by its members. In Cloudflare, each household is one
  **Durable Object** with its own SQLite database. It handles every write for that household in
  order, and pushes changes live to whichever phones are open.
- **Sign-in**: Sign in with Apple (iPhone) and Google (Android). The Worker checks the token and
  issues its own session. No passwords.
- **Invite**: Settings › Share › a short code or link. Your wife signs in and enters it, and she's
  in the household.
- **Offline first**: each phone keeps its own SQLite copy and works with no signal, so the 3 a.m.
  one tap never waits on the network. Changes queue up and sync when back online. Every entry
  has a UUID and a `deleted` flag (deletes are soft, so a delete syncs too and nothing vanishes
  by accident).
- **Conflicts**: each field of an entry merges on its own, and the later edit wins, by the
  editing phone's clock. Two parents who change different fields of one entry both keep their
  edit. A feed's side segments are one field, so two phones can't half-merge a feed. If you both
  tap Start within seconds, the second phone sees the running feed and joins it instead of
  starting another.
- **Sign-in stays optional**: the app works on its own from the first launch. Sharing is a
  Settings step, not a gate (simplicity rule).
- **Partner's widgets**: when your wife logs a feed, your home screen widget should update too.
  That needs a silent push (FCM on Android, APNs on iPhone) from the Worker. Built in phase 5
  (`apps/server/src/push.ts`, `apps/mobile/src/sync/wake.ts`); it's on once the Worker has the
  push secrets and Android has a Firebase project.

## Phases

Each phase ends with something you can install and try.

### 0. Spike (a few days): prove the risky parts
- Expo app with a dev build on your Android phone and in the iOS Simulator.
- An Android widget in TypeScript, and the existing iOS widget reading a snapshot written by the
  Expo app (via an App Group, through `expo-apple-targets`).
- A Worker with Google sign-in and one Durable Object syncing one record between two phones.
- **Stop and decide** if any of these fight back.

### 1. Backend
Built in `apps/server` and `packages/shared`, ready to deploy, not deployed.
- Sign-in: the Worker checks a Google ID token (Android) or an Apple identity token (iPhone) and
  issues its own 30-day session.
- A `Directory` Durable Object owns who is in which household and the invite codes: six
  characters shown as `ABC-234`, one live code per household, single use, 48 hours, and five
  wrong codes per person per hour.
- A `Household` Durable Object per household holds the log as a TinyBase MergeableStore in its
  SQLite and syncs it with each phone over a WebSocket. One `entries` table holds every kind, and
  the baby's name, sex and birth date are three store values. One cell spec in `@sprig/shared`
  says what each cell may hold. The server refuses anything else, refuses removing a cell, and
  refuses changing an entry's kind.
- Endpoints: sign in, me, create, invite, join, leave, delete, and the sync socket. Leaving closes
  that person's sockets. Deleting wipes the log for every member.
- Tests run the Worker locally with real TinyBase clients over WebSockets. Set-up and deploy
  steps are in `apps/server/README.md`.

### 2. The new app, core loop (your Android phone uses this from here)
- Expo + TypeScript, local SQLite, one writer (the `Tracker` rule carries over), the sync engine.
- Theme ported: woodland colors, Allo, the bra-cup sides, hairlines.
- Today (Feed with sides and bottle, Diaper, the other rows), editors, History, CSV export.
- Install on your phone as a direct install (EAS build, no Play Store needed).

### 3. Moving the existing data
- Add a full-detail JSON export to the current Swift app (CSV loses detail such as feed segments).
- The new app imports it into the household. Counts are checked before and after, and the
  original store isn't touched.
- Your wife keeps the Swift app until the new one is ready for her (phase 6).

### 4. Parity with the Swift app
- Insights (port `Stats.swift` to TypeScript; charts drawn with Skia), Growth with the WHO bands
  (extend `tools/generate_growth_standards.py` to output TypeScript), Day timeline, Rhythm, entry
  details. Motion respects Reduce Motion.

### 5. Widgets and system features
- Android: Since Last and Quick Log widgets; an ongoing notification with side buttons while
  nursing (Android's version of the Live Activity).
- iPhone: reuse the SwiftUI widgets, Live Activity and controls, reading the snapshot and calling
  into the app.
- Silent pushes so the partner's widgets update.
- Siri and Shortcuts on iPhone: kept, with the Swift app's phrases (app-target App Intents in
  `apps/mobile/plugins/app-intents`). Android has no equivalent; Google Assistant isn't planned.

### 6. Switch your wife over
- New app on TestFlight under the same bundle ID, so it replaces the Swift app in place.
  `SPRIG_RELEASE_PREFIX` gives the build the Swift app's bundle id, App Group and widget id, so
  her widgets and controls stay.
- Export her data from the Swift app first (phase 3), install, import, check the counts.
- Move the Swift app's code out of the repo (it stays in git history).

## Repository layout
| Path | What's there |
| --- | --- |
| `package.json` | npm workspaces root: `apps/*` and `packages/*`, one lockfile |
| `apps/mobile/` | The Expo app (TypeScript) |
| `apps/mobile/targets/widget/` | iPhone widgets, Live Activity and controls (SwiftUI) |
| `apps/server/` | The Cloudflare Worker and Durable Objects (TypeScript) |
| `packages/shared/` | `@sprig/shared`: types, schema and the sync API, used by app and server |

## Rules that change
- **CLAUDE.md and README**: "Everything stays on the device" becomes "On your phones and in
  your household's private Cloudflare database. No analytics, no third parties besides Apple and
  Google for sign-in." The rest of the data rules stay (metric storage, additive changes, no
  silent reshaping).
- Build and run instructions get rewritten for Expo.

## Costs
- Cloudflare: Durable Objects with SQLite are on the free plan, and a household's traffic is tiny.
  Expect $0. If anything needs the paid plan, it's $5/month.
- Apple Developer Program: what you already pay for TestFlight.
- Android: direct installs are free. The Play Store (optional) is a one-time $25.
- Expo EAS builds: the free tier covers this.

## Risks
- **Size**: the Swift app is about 9,500 lines. Phases 2 and 4 are a real rewrite, so expect
  weeks of sessions, not days.
- **Polish**: the custom drawing (bra cups, ribbon, timeline, charts) has to be rebuilt in Skia
  to look as good as it does now.
- **Sync correctness**: this is the baby's health record. The sync engine needs tests for
  offline edits, deletes and two phones editing a running feed.
- **Health data on a server**: it's in your Cloudflare account, encrypted at rest, behind
  sign-in. End-to-end encryption is possible later, but it makes the server and sharing harder.
