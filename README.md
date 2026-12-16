<p align="center">
  <img src="docs/brand/icon/png/icon-rounded-256.png" width="96" height="96" alt="Sprig's app icon">
</p>

<h1 align="center">Sprig</h1>

<p align="center">
  A simple baby tracker for iPhone and Android.<br>
  One tap to start a feed, one tap to log a diaper.
</p>

<p align="center">
  <a href="https://github.com/notenti/sprig/actions/workflows/checks.yml"><img src="https://github.com/notenti/sprig/actions/workflows/checks.yml/badge.svg" alt="Checks"></a>
  <img src="https://img.shields.io/badge/platforms-iOS%20%7C%20Android-3b6e57" alt="iOS and Android">
  <img src="https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo" alt="Expo SDK 58">
</p>

<p align="center">
  <img src="docs/img/readme/today.png" width="24%" alt="Today: time since the last feed, pee and poop, and big buttons to start a feed or log a diaper">
  <img src="docs/img/readme/feeding.png" width="24%" alt="A feed in progress, each side with its own clock">
  <img src="docs/img/readme/log-range.png" width="24%" alt="History over 14 days: a day's feeds on average, and nursing time by day">
  <img src="docs/img/readme/midnight.png" width="24%" alt="Today in Midnight, the dim theme for a dark nursery">
</p>

<p align="center"><sub>Android, with made-up data. The iPhone app looks the same.</sub></p>

## Why Sprig

Most baby trackers ask a lot of a tired parent. Sprig asks for one tap.

- **The common things are one tap.** Start a feed on the side that's up next. Log a pee, a poop or
  both. Everything else is in one sheet.
- **It answers the questions that matter at a glance.** How long since the last feed? Which side is next?
  When did she last poop?
- **Your baby's data is yours.** It lives on your phone and works offline, with no account. It's free, with no
  ads, no subscription and no analytics. Sharing with a partner is optional and syncs only to your own household.
- **The numbers are honest.** Units and periods are labelled, weeks are compared with weeks, and
  nothing is charted that wasn't logged.

## A look around

<table>
  <tr>
    <td width="280"><img src="docs/img/readme/today.png" width="260" alt="Today"></td>
    <td>
      <h3>Today</h3>
      Time since the last feed, pee and poop across the top. Below it, the big Start button for the
      side that's up next ("Where you left off"), a Bottle button, and Pee, Poop and Both. Then
      what's coming up (a medicine's next dose, a reminder) and a short summary of the day so far.
    </td>
  </tr>
  <tr>
    <td><img src="docs/img/readme/feeding.png" width="260" alt="A feed in progress"></td>
    <td>
      <h3>Feeding</h3>
      Each side keeps its own clock. Tap a side to switch, tap the running side to pause, and
      <b>Done</b> saves the feed. Bottles of breast milk or formula count as feeds but never change
      which breast is next. On iPhone the feed follows you to the Lock Screen and Dynamic Island as
      a Live Activity; on Android it's an ongoing notification. Both have side and Done buttons.
    </td>
  </tr>
  <tr>
    <td><img src="docs/img/readme/widget.png" width="260" alt="The home screen widget during a feed: Pause, Done, Pee and Poop"><br><br><img src="docs/img/readme/notification.png" width="260" alt="The ongoing feed notification with Pause, Switch to Left and Done"></td>
    <td>
      <h3>Without opening the app</h3>
      The home screen widgets are a small Today: time since the last feed, pee and poop, and a button
      to start the side that's up next. During a feed they become a remote: pause, switch, Done. iPhone
      adds Lock Screen widgets, Control Center controls and Siri ("Start nursing in Sprig", "Log pee in
      Sprig"). Every button says what it does.
    </td>
  </tr>
  <tr>
    <td><img src="docs/img/readme/log-day.png" width="260" alt="A day in History"></td>
    <td>
      <h3>History</h3>
      Every day is a plain list of what was logged, by night, morning, afternoon and evening: each
      entry with its time, when a sleep ended and how long after the last feed it came. Step back
      through the days, and tap any entry for its details.
    </td>
  </tr>
  <tr>
    <td><img src="docs/img/readme/log-range.png" width="260" alt="History over 14 days"></td>
    <td>
      <h3>Trends</h3>
      A range of days (7, 14, 30, since birth or picked dates) shows a day on average: feeds and
      nursing by side, diapers, sleep and naps, small charts by day, a typical day and the nights.
    </td>
  </tr>
  <tr>
    <td><img src="docs/img/readme/growth.png" width="260" alt="Growth chart with WHO bands"></td>
    <td>
      <h3>Baby</h3>
      Weight, length and head charted over the WHO Child Growth Standards. A newborn's day and night
      rhythm, a sleep plan worked out from the baby's own naps, and the foods and allergens tried so far.
    </td>
  </tr>
  <tr>
    <td><img src="docs/img/readme/add.png" width="260" alt="The + sheet"></td>
    <td>
      <h3>Everything else, in one sheet</h3>
      Sleep, tummy time, pumping, bath, solids, potty, medicine, temperature and growth, each a single
      tap from the + button and each showing when it was last logged. Anything can be added at an
      earlier time too, and holding one adds it to Shortcuts on Today.
    </td>
  </tr>
  <tr>
    <td><img src="docs/img/readme/midnight.png" width="260" alt="Midnight"></td>
    <td>
      <h3>Midnight</h3>
      A theme for a dark nursery. A true-black background with warm, dim text and no bright blocks of
      color, so the screen doesn't light up the room. It comes on by itself from 10 PM to 6 AM, and the
      widgets switch with it.
    </td>
  </tr>
</table>

### And also

- **Sharing** with a partner: sign in with Apple or Google, invite with a short code, and both
  phones log offline and sync when they can.
- **Reminders** for the next feed, a medicine's next dose, a wind-down before a nap, and bedtime.
- **A doctor report**: a PDF of the last 7 to 90 days for the pediatrician, and CSV or a full
  backup of everything whenever you want it.
- **More than one baby**, each tracked on their own.

[docs/features.md](docs/features.md) walks through every feature in detail, and
[docs/design.md](docs/design.md) explains the look: a palette built for color blindness where only
six things get a color, and Sprig's own set of glyphs.

## Privacy

What you record is a baby's health record, so it's treated like one:

- It's stored on the phone, in SQLite. No account is needed and nothing leaves the phone unless you
  turn on sharing.
- Sharing syncs to a single Cloudflare Durable Object for your household, and nowhere else.
- There are no analytics, no crash reporters and no ads.
- You can export everything at any time as a Sprig file, CSV or PDF.

## Build it yourself

Sprig is an [Expo](https://expo.dev) app with an optional [Cloudflare Worker](https://workers.cloudflare.com)
for sharing, in one npm workspace:

| Path                                  | What's there                                                                                   |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [`apps/mobile/`](apps/mobile)         | The app for iPhone and Android: React Native, Expo Router, TinyBase on SQLite, SwiftUI widgets |
| [`apps/server/`](apps/server)         | The Worker and Durable Object that keep a household's phones in step                           |
| [`apps/web/`](apps/web)               | The website, [sprigbaby.app](https://sprigbaby.app): home, privacy, support                    |
| [`packages/shared/`](packages/shared) | The entry schema and API types both use                                                        |
| [`docs/`](docs)                       | Features, design, architecture, releasing                                                      |
| [`BACKLOG.md`](BACKLOG.md)            | The to-do list                                                                                 |

You need Node 22+, JDK 17, the Android SDK (platform 36, NDK 28.2) and, for iOS, Xcode 26 with
CocoaPods. Then, from the repository root:

```bash
npm install
```

```bash
cd apps/mobile
npx expo prebuild               # generates the git-ignored android/ and ios/ folders
npx expo run:ios                # debug build in the iOS Simulator
npx expo run:android            # debug build on an emulator or a phone over USB
```

- Change native config in `app.json`, `app.config.js` or a config plugin (`plugins/`), never in
  `android/` or `ios/`. After a native change, prebuild again, then `pod install` in `ios/`.
- Debug builds are `dev.local.sprig.expo` on iPhone, so they sit beside an installed release.
- In a debug build, `sprig://demo` fills an empty phone with five made-up weeks of a baby's
  life (`apps/mobile/src/dev/demo.ts`). The screenshots above come from it.
- `sprig://away` logs a few made-up entries in the last four hours and shows Today's "While you were
  away" over them; `sprig://away?clear=1` deletes them again.
- Sharing needs the Worker: [apps/server/README.md](apps/server/README.md) sets it up, and
  [docs/architecture.md](docs/architecture.md) explains how the log, sync and native parts fit together.

### Checks

Every pull request runs `.github/workflows/checks.yml`: type checks, formatting and lint, and the tests of the
shared package and the Worker (which run real TinyBase clients against it over WebSockets). Locally, at the
repo root: `npm run typecheck`, `npm test`, and `npm run check` (`npm run fix` fixes what it can). Formatting
(Oxfmt) and lint (Oxlint, type-aware) come from [Vite+](https://viteplus.dev), set up once for every
workspace in `vite.config.ts`; a pre-commit hook formats and lints the staged files. The app has no automated UI
tests, so a change is checked in the running app on the Android emulator and the iOS Simulator, light and dark.
`npm run verify` sets that up on a simulator of its own, with a local Worker and a made-up second parent
([docs/verifying.md](docs/verifying.md)).

Work happens on branches and merges into `main` as one squashed pull request.

### Releasing

Push a `mobile-v*` tag: CI uploads the iPhone app to TestFlight and the Android app to Google Play's
internal testing track. [docs/releasing.md](docs/releasing.md) has the details.

## Built with Claude Code

Most of Sprig was built in the Code tab of the Claude desktop app. A few things that keep that loop
quick:

- **Watch it run.** Ask Claude to run the app and it builds it, launches it in the iOS Simulator
  panel or the Android emulator, and checks its own work with screenshots and taps.
- **Be specific about what's yours.** If you've logged real entries on a simulator or phone, say
  so; Claude keeps to its own test entries and deletes them afterwards.
- **Ask for a critique.** "Take a holistic look at Today and History" or a UX review pass is a
  good way to catch things that grew organically before building more.

Its working rules are in [CLAUDE.md](CLAUDE.md), and the design system in
[.claude/skills/ui/SKILL.md](.claude/skills/ui/SKILL.md).
