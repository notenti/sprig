# Sprig — a simple baby log

[![Checks](https://github.com/notenti/sprig/actions/workflows/checks.yml/badge.svg)](https://github.com/notenti/sprig/actions/workflows/checks.yml)

Sprig logs a baby's feeds (each breast timed on its own, and bottles), diapers, sleep and the rest
of the day, for iPhone and Android. It's an Expo app (`apps/mobile/`) that keeps the log on the phone and
works with no account. Two parents can share one log through a small Cloudflare Worker
(`apps/server/`), each phone keeping its own full copy.

Sprig started as a native SwiftUI app for iPhone. The Expo app replaced it in December 2026,
installed over it under the same bundle id, and its code was removed from the repository; git
history has it. Its design, data model and iPhone widgets carry on here.

## What's in it

- **Today** answers three things: how long since the last feed, pee and poop; what to tap now (Feed and
  Diaper, one block of big buttons with no headings); and what's coming up. **Feed** holds both kinds of feeding: nursing, where each feed starts
  on the side the last one finished on, or on the other side when the last feed used only one
  (a big Start button for that side, "Where you left off" or "Only left last time",
  and a smaller ▶ for the other, which asks before starting off-turn; each side keeps its place, Left
  always left of Right), and a Bottle button whose
  sheet picks breast milk or formula and the amount. While nursing, each side keeps its own clock
  (tap a side to switch, the running side to pause) and **Done** saves the feed. Bottles count as a
  feed but don't change which breast is next. A bottle can be logged afterwards or timed with the
  bottle timer. **Diaper** buttons log a pee, poop or both, and the sheet sets the time, amount and
  a poop's color and consistency (red, white or black show a note to call the pediatrician).
  **Coming up** shows sleep while it's being logged (Asleep starts a timer that keeps running with the
  app closed; it says how long the baby has been up and, once a few days of naps are logged, when the
  next nap is likely from the baby's own wake windows) and the next dose of each medicine given lately
  with the hours between doses set (Gave it opens the medicine at its last dose). A running sleep or
  tummy-time timer moves to the top of Today as an ink card with its clock and Woke up or Stop. **Today so far**
  counts feeds, pee, poop and sleep since midnight and lists the latest three entries, with the whole
  day one tap away in the Log. A potty pee or poop counts for "since pee" and "since poop".
- **The + sheet** logs everything else in one tap: tummy time and sleep start their timer now;
  pumping, bath, solids (foods, how much, how it went, a possible allergic reaction), potty (pee or
  poop, in the potty or an accident), medicine, temperature (with a fever flag at 100.4 °F / 38 °C)
  and growth open their sheet at now, each tile showing when it was last logged. **Add something
  from earlier** adds any kind, a past feed or diaper too, at an earlier time.
- **More than one baby**: Baby › Babies adds another baby, with a log of its own. Today's title
  then switches between them (each phone picks which it shows); widgets, reminders, exports and
  reports follow the baby shown.
- **Timers left running**: a feed, bottle, tummy time or sleep timer that's gone on much longer than usual (90, 45
  and 30 minutes, 14 hours) gets a question on Today: Still going (asks again in half an hour) or It ended…, which
  stops it at the time picked. Nothing changes until answered.
- **Menu**: the button at Today's top left slides a menu in from the left with Log and Baby, and
  Settings at the foot. Tap outside it, swipe it left or press Back to close.
- **Log**: everything logged, looked back on, with two controls: what (All, Feeds, Diapers, Sleep,
  Care, Health; `src/data/groups.ts` puts every kind in one group) and when (Day, Week or Month, with
  arrows). A **day** is a timeline, midnight to midnight, on a scrolling hour scale: feeds,
  bottles, pumping and tummy time draw a bar as tall as they lasted (nursing in each side's color,
  care in muted ink), each entry level with its start. With a group picked, its figures against
  this time yesterday sit above. The rhythm button lays the newborn rhythm beside the hours as a
  thin strip (feeds dark, sleep in stone), to compare the day with; this phone remembers it. A
  **week or month** shows each figure against the period before:
  All gives each group's headline figures, Feeds, Diapers, Sleep and Care add charts by day (Sleep:
  night sleep, 7 pm to 6 am, and naps), a
  time-of-day heatmap and a typical day, and Health lists the medicine, temperatures and
  measurements (too few to chart). Tap a day's bar for its numbers, then Open day to see it.
- **Entry details**: tap an entry to see it in full (sides and times, poop color and consistency,
  bottle contents and amount), how it sits among the others (the feeds or diapers around it), and
  the last seven days of the same thing against the days before. Add a note in place, step to the
  previous or next entry, or edit and delete.
- **Baby**: the baby's age, growth and details in one place. **Growth** charts weight, length and
  head over time; with a birth date and sex (Details, at the foot), each chart shades the WHO Child
  Growth Standards bands (15th–85th, 3rd–97th, birth to 24 months). The tables are generated from
  the CDC's copies (`apps/mobile/scripts/generate_growth_standards.py`). **Rhythm** opens a
  newborn's day and night rhythm (feeds, diapers, tummy time and naps every three hours from 7 am,
  cluster feeding from 7 pm, bed around 10:30 pm, one night feed) on the timeline's clock, a
  general guide to look at, not a plan to follow; with a bedtime in the sleep plan, the whole rhythm
  moves to it. **Sleep plan** lays out a day from the parent's wake-up, bedtime and nap targets,
  any left open filled in from the baby's own last week of sleep, with even wake windows (no age
  norms, no method). **Foods** lists each food first given, and which of the FDA's nine major
  allergens have come up, matched by food name. **Details** holds the name, birth date and sex, and
  **Babies** the household's babies.
- **Reminders** (Settings › Reminders, on each phone, all off at first): a feed due some time after
  the last feed started (every 2 to 4 h), with an optional heads-up 15 min to 1 h before it and the
  due time under Today's Feed ("Due by 3:40 PM"); a medicine's next allowed dose, a wind-down before the next nap and the plan's
  bedtime, and one-off reminders. Local notifications worked out again after every change to the
  log (`src/reminders/`), so a partner's logging moves them too.
- **Doctor report**: Settings › Export › Doctor report shares a PDF of the last 7 to 90 days:
  feeds, diapers, sleep, growth with percentiles, temperatures, medicine, notes and a line a day.
  Averages are over the days with that thing logged, and say how many.
- **Export and import**: Settings › Export and import shares a doctor report (PDF), the baby shown as a CSV file
  for a spreadsheet, or the **whole log as a Sprig file** (`sprig-backup-<date>.jsonl`, JSON Lines: every entry of
  every baby, deleted ones included, and the baby's profile), which you keep in iCloud Drive, Drive or your
  email so a lost phone isn't a lost log. **Import › From a Sprig file** adds what this phone is missing and never
  changes or removes a row that's already here (format and rules: `packages/shared/src/backup.ts`).
- **Settings**: a short list (Sharing; Reminders, Display; Export), each row saying what
  it is set to and opening a page of its own.
- **Units**: Settings › Display › Units, automatic from the region or set to metric or US.
- **Appearance**: Settings › Display › Appearance, System (follows the phone), Light, Dark or Midnight, on
  each phone.
- **Midnight**: for a dark nursery at 3 a.m. A black background (OLED pixels off), warm parchment text
  at about half the light of white and with much less blue, and every woodland color dimmed and warmed
  but still itself. Solid buttons become strong tints, so no block of color lights the room; text is one
  weight heavier and glyph lines stay whole, since thin strokes fade first when dim; nothing pulses.
  Menus, alerts and the keyboard go dark with it. It comes on by itself at night, 10 PM to 6 AM unless
  changed in Settings › Display (which can also turn it off), unless Appearance is Light; or all day
  when chosen. The home screen widgets switch with it (the iPhone's within a minute, Android's within
  half an hour when the app is closed), and so does the Live Activity at its next update. Lock Screen
  widgets are drawn by iOS in its own tint, so they stay as they are.
- **Sharing** (optional): sign in with Apple or Google, start a household and invite a partner with
  a short code. Both phones log offline and sync when they can. When a shared log has been out of step for
  over five minutes, Today says so under the clocks ("Not synced since 9:40"); Sharing shows the last sync.
- **Widgets**. iPhone: "Since Last" (small, medium with buttons, and the Lock Screen sizes; the rectangular
  Lock Screen one adds the time since the last pump when there was one in the last day) and
  "Quick Log" (start the side up next, or log a pee, poop or both), plus Control Center controls
  (Log Pee, Log Poop, Log Pee + Poop, Start Nursing). Android: "Since last feed" and "Quick Log".
  Both are drawn like Today: the medium Since Last and Android's Since last feed are Today's since
  strip (feed, pee, poop) over its tiles, and Quick Log is the Feed tile over Pee, Poop and Both.
  Between feeds they say which side to start on; while nursing, the buttons become a remote. Every
  button shows what it does: ▶ starts a side, ⏸ pauses, ⇄ switches, ✓ Done saves the feed.
- **During a feed**: on iPhone, a Live Activity on the Lock Screen and in the Dynamic Island (the
  side in use and its own time, even when another app's activity shares the island); on Android, an ongoing notification (a Live Update on Android 16). Both have side and Done buttons.
- **Siri and Shortcuts** (iPhone): "Log pee in Sprig", "Start nursing on the left in Sprig",
  "Start nursing in Sprig" (the side up next), "Stop nursing in Sprig", Pause or Resume Nursing,
  "Baby fell asleep in Sprig" and "Baby woke up in Sprig".

## Design

The look is clear and plain: charcoal on white, [Allo](https://github.com/joshpuckett/allo), a
rounded sans by Josh Puckett, for all text, hairlines between sections instead of cards, and
symbols instead of emoji. The palette ("Clear sight") takes its hues from Okabe and Ito's set for
color blindness, and only five things get a color, wherever they show up: green for the left side,
orange for the right, blue for pee, brown for poop and pink for bottles. Everything else, actions,
pumping, a running timer, care and health, is ink, so a color always means the same thing. The main
tap for a thing is solid (Start, Pee, Poop), its other choices tinted, neutral actions on a pale
wash; the `ui` skill (`.claude/skills/ui/SKILL.md`) has the full rules. Nursing
is one line, a breast in side profile, in one color; which side, and how long on each, is in the
words, the side colors and the sides bar. Feeds in general (nursing and bottles together) get a bib. A
diaper with both is one glyph in both colors: the pee drop behind the poop. The glyphs are Sprig's
own, drawn once (`apps/mobile/src/ui/glyphs.ts`) and the same on both phones, in the app, widgets
and Live Activity, to one spec: a 24-point grid with a 20-point live area filled like its
neighbours (narrow things drawn wider), one line weight per size (heavier and without inner detail
at 14 pt and under), and round caps, joins and corners everywhere. A glyph's size comes from how it
sits beside its text: as tall as the text inside a line of it, 1.35 × the text leading a row or
beside a title, 1.5 × alone in a button, and it grows with the phone's text size. They're outlines,
solid only for state, like a running timer or the selected place in the menu. Motion is small and respects
Reduce Motion.

The palette and type live in `apps/mobile/src/ui/palette.ts` and `theme.tsx`. The iPhone widgets
are SwiftUI and keep their own copy in `apps/mobile/targets/widget/Theme.swift`. Allo is bundled as
one variable font under the SIL Open Font License.

## Run it

Needs Node 22+, JDK 17, the Android SDK (platform 36, NDK 28.2) and, for iOS, Xcode 26 with
CocoaPods. Run `npm install` once at the repository root (one lockfile for every workspace).

```bash
cd apps/mobile
npx expo prebuild               # generates the git-ignored android/ and ios/ folders
npx expo run:android            # debug build on a running emulator or a phone over USB
npx expo run:ios                # debug build in the iOS Simulator
npx expo start                  # Metro alone, for a debug build that's already installed
```

- Change native config in `app.json`, `app.config.js` or a config plugin (`plugins/`), never in
  `android/` or `ios/`. After a native change, prebuild again, then `pod install` in `ios/`.
- Debug builds are `com.notenti.sprig` on Android and `dev.local.sprig.expo` on iPhone, which sits
  beside the installed release app. Release builds take the real identity
  ([docs/releasing.md](docs/releasing.md)).
- In a debug build, `sprig://baby?preview=1` shows the Baby page with made-up measurements without touching the log.
- Screenshots are in `docs/img/expo/`.

## How it fits together

- **The log** is one TinyBase MergeableStore (`src/data/store.ts`), saved to SQLite by an
  incremental persister (`src/data/persister.ts`). One `entries` table holds every kind for the
  first baby, whose profile is three store values; each further baby is a row of `babies` with its
  own `entries:<id>` table, so a phone on an older build (which reads only `entries`) never mixes
  two babies (`src/data/babies.ts`). The cell spec in `packages/shared` (`@sprig/shared`) says
  what each cell may hold, and the server refuses anything else.
- **One writer**: every change goes through `src/data/tracker.ts`. Screens read through
  `src/data/log.ts`. After every change `src/widgets/publish.ts` redraws the widgets, the Android
  feed notification and the iPhone Live Activity.
- **iPhone native parts**: the SwiftUI widgets in `targets/widget/` read a snapshot JSON the app
  writes to the App Group (`src/widgets/ios.ts`). Widget, control, Live Activity and Siri buttons
  are App Intents compiled into the app (`plugins/app-intents`), so they run in the app's process;
  they queue the tap in the App Group and the app writes it through the Tracker
  (`src/widgets/pending.ts`). The Live Activity is a local module (`modules/live-activity`).
- **Android native parts**: the widgets are drawn in JS (`src/widgets/android/`) and their taps
  run as a headless task through the Tracker; the feed notification is a local module
  (`modules/feed-notification`).
- **Sync**: `src/sync/` owns the account and household. Each household is a Durable Object holding
  the log in its own SQLite and syncing it with each phone over a WebSocket. When one parent logs
  something, the Worker silently pushes the other phones (APNs and FCM) so their widgets catch up
  (`src/sync/wake.ts`); this is off until the push keys are set up.
- **The Log's trends** are pure aggregation in `src/features/insights/stats.ts`, drawn with
  `react-native-gifted-charts`.

## Sharing

Sharing is optional and lives in Settings › Sharing; the log always works on its own. On iPhone,
**Sign in with Apple** (`expo-apple-authentication`) sends the identity token to
`POST /auth/apple`; the Worker's `APPLE_CLIENT_IDS` holds the bundle id. On Android, **Sign in with
Google** uses Credential Manager (`apps/mobile/modules/google-sign-in`) with the web client id as
the server client id (`expo.extra.googleServerClientId`). The Worker verifies the token and returns
a session, kept in the secure store. Then:

- **Start sharing this log** creates a household. **Invite a partner** shows a code like `ABC-234`
  (one live code, 48 hours, works once) with **Send code**. The partner signs in and types it.
- **Leave household** stops sharing on this phone; the log stays. The last one in is offered
  **Delete shared log** instead, which deletes the household and its log on the server for everyone
  (each phone keeps its own copy).
- At launch, on resume and when the socket keeps failing, the app asks `GET /me` and follows it:
  the same household keeps syncing; none stops; a different one empties a log that synced with
  another household first (asking before, when it's the person's own step). A 401 signs out quietly.

The server is `expo.extra.serverUrl` in `app.json`, the deployed Worker; its set-up and deploy are
in `apps/server/README.md`. Google sign-in works with an account that is one of the OAuth consent
screen's test users, in a build whose signing key's SHA-1 is on the Android OAuth client.

To try sharing without signing in, run the Worker locally (`npx cf dev --port 8787` in
`apps/server`, with a `SESSION_SECRET` of 32+ characters in its git-ignored `.dev.vars`), sign a
session for a made-up user such as `google:test-a` with that secret (HS256, issuer `sprig`,
audience `sprig-session`), and paste it into Settings › Sharing › Sign in with a session in a debug
build. On the Android emulator run `adb reverse tcp:8787 tcp:8787` and use `http://localhost:8787`,
as on the iOS Simulator.

## Releasing

Push a `mobile-v*` tag: CI uploads the iPhone app to TestFlight and the Android app to Google
Play's internal testing track. [docs/releasing.md](docs/releasing.md) has the details, the one-time
set-up and where each part stands.

## Repository layout

| Path | What's there |
| --- | --- |
| `apps/mobile/` | The Expo app for iPhone and Android (`@sprig/mobile`) |
| `apps/server/` | The Cloudflare Worker for household sync (`@sprig/server`) |
| `packages/shared/` | The entry schema and API types both use (`@sprig/shared`) |
| `docs/` | Releasing, the rewrite plan, spike notes, screenshots |
| `design/` | Design mock-ups (HTML) |
| `BACKLOG.md` | The to-do list |

## Development workflow

- Work on a branch and open a pull request; it merges into `main` as one squashed commit.
- Every pull request runs `.github/workflows/checks.yml`: type checks, lint and the tests of
  `@sprig/shared` and the Worker (the Worker's run real TinyBase clients against it over
  WebSockets). Locally: `npm run typecheck`, `npm test`, and `npx expo lint` in `apps/mobile`.
- The app itself has no automated UI tests: check a change on the Android emulator and the iOS
  Simulator, light and dark.
- Merged branches are deleted automatically. Dependabot opens at most one pull request a month to
  bump the CI actions.

## Working on Sprig with Claude Code desktop

Most of Sprig was built in the Code tab of the Claude desktop app. A few things that keep that loop
quick:

- **Watch it run.** Ask Claude to run the app and it builds it, launches it in the iOS Simulator
  panel or the Android emulator, and checks its own work with screenshots and taps.
- **Be specific about what's yours.** If you've logged real entries on a simulator or phone, say
  so; Claude keeps to its own test entries and deletes them afterwards.
- **Ask for a critique.** "Take a holistic look at Today and the Log" or a UX review pass is a
  good way to catch things that grew organically before building more.
