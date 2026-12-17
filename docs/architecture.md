# How Sprig fits together

- **The log** is one TinyBase MergeableStore (`src/data/store.ts`), saved to SQLite by an
  incremental persister (`src/data/persister.ts`). One `entries` table holds every kind for the
  first baby, whose profile is three store values; each further baby is a row of `babies` with its
  own `entries:<id>` table, so a phone on an older build (which reads only `entries`) never mixes
  two babies (`src/data/babies.ts`). The household's one-off reminders are rows of `reminders`
  (`src/data/reminders.ts`), its medicines rows of `medicines` (`src/data/medicines.ts`), the milestones ticked
  off rows of `milestones` (`src/data/milestones.ts`), and its freezer stash rows of `milkBags` (`src/data/milkBags.ts`),
  all of which older builds ignore. The cell spec in `packages/shared` (`@sprig/shared`) says
  what each cell may hold, and the server refuses anything else.
- **Time zones**: times are instants (ms since 1970); a new entry also stores the zone it was logged in (`zone`, set
  once with `loggedBy`). `src/data/zone.ts` moves an entry onto its own clock (`onClock`, a copy only ever read) so the
  usual local-time code buckets it by the day and hour it was where it happened; History, the rhythm, trends and the
  usual bedtime read the log through `useOnClocks`. Gaps are measured on the stored instants (`instantOf`), and
  whatever opens or edits an entry gets the stored one (`original`).
- **One writer**: every change goes through `src/data/tracker.ts`. Screens read through
  `src/data/log.ts`. After every change `src/widgets/publish.ts` redraws the widgets, the Android
  feed notification and the iPhone Live Activity.
- **iPhone native parts**: the SwiftUI widgets in `targets/widget/` read a snapshot JSON the app
  writes to the App Group (`src/widgets/ios.ts`). Widget, control, Live Activity and Siri buttons
  are App Intents compiled into the app (`plugins/app-intents`), so they run in the app's process;
  they queue the tap in the App Group and the app writes it through the Tracker
  (`src/widgets/pending.ts`), keeping the app awake until it has (a suspended app's JavaScript
  wouldn't otherwise run before iOS suspends it again). The Live Activity is a local module (`modules/live-activity`).
- **Apple Watch**: a SwiftUI watch app (`targets/watch/`) and its complications (`targets/watch-widget/`, sharing
  `WatchShared.swift` by a symlink), both `@bacons/apple-targets` targets. The watch never touches the log or the
  household: the phone sends it the widget snapshot over WatchConnectivity whenever it writes one
  (`modules/live-activity/ios/WatchLink.swift`, as application context, and as a complication update while one is
  on the face), and the watch sends its taps back, each with an id and the time it was tapped. The phone queues them
  like a Live Activity's (`LiveActivities.fromWatch`), keeping the ids it has seen so a tap sent twice is written once.
  The watch draws its own taps on top of the last snapshot until the phone's `seen` list includes them.
- **Android native parts**: the widgets are drawn in JS (`src/widgets/android/`) and their taps
  run as a headless task through the Tracker; the feed notification is a local module
  (`modules/feed-notification`).
- **Sync**: `src/sync/` owns the account and household. Each household is a Durable Object holding
  the log in its own SQLite and syncing it with each phone over a WebSocket. When one parent logs
  something, the Worker silently pushes the other phones (APNs and FCM) so their widgets catch up
  (`src/sync/wake.ts`); this is off until the push keys are set up. A tap on a widget, the Lock Screen
  or the feed notification, with Sprig not on screen, is sent to the household straight away
  (`sendChanges` in `src/sync/session.ts`; on iPhone inside a background task), since the app's own
  socket is dead or never started there.
- **History's trends** are pure aggregation in `src/features/insights/stats.ts`. History's count
  tiles are `src/features/insights/Summary.tsx`, their totals come from `useTrends` in `Topics.tsx`, and the time under them is `src/features/timeline/` (`DayList`
  for a day, `PeriodRhythm` for a range: a typical day and the nights, from `insights/rhythm.ts`). Day and Range
  are both kept built, one over the other, and switching is a fade on the UI thread; Range is built in the background
  after History opens. A new range redraws a step behind its chip (`useDeferredValue`), its totals and typical day
  worked out once per log and range (`insights/cache.ts`). Charts move to their new values on the UI thread
  (`src/ui/motion.ts`, retargeted in a worklet: reading shared values from JS blocks); numbers change at once, since
  counting them meant a React redraw a frame. Each small chart has one tap area (`insights/DayTaps.tsx`), not a
  button a day, so a new range doesn't rebuild hundreds of views.

## Sharing

Sharing is optional and lives in Settings › Sharing; the log always works on its own. On iPhone,
**Sign in with Apple** (`expo-apple-authentication`) sends the identity token to
`POST /auth/apple`; the Worker's `APPLE_CLIENT_IDS` holds the bundle id. On Android, **Sign in with
Google** uses Credential Manager (`apps/mobile/modules/google-sign-in`) with the web client id as
the server client id (`expo.extra.googleServerClientId`). The Worker verifies the token and returns
a session, kept in the secure store. Then:

- **Start sharing** creates a household. **Invite a partner** shows a code like `ABC-234`
  (one live code, 48 hours, works once) with **Send code**. The partner signs in and types it.
- **Leave household** stops sharing on this phone; the log stays. The last one in is offered
  **Stop sharing** (for everyone) instead, which deletes the household and its entries on the server for everyone
  (each phone keeps its own copy).
- At launch, on resume and when the socket keeps failing, the app asks `GET /me` and follows it:
  the same household keeps syncing; none stops; a different one empties a log that synced with
  another household first (asking before, when it's the person's own step). A 401 signs out quietly.

The server is `expo.extra.serverUrl` in `app.json`, the deployed Worker at https://api.sprigbaby.app (a phone signed in
at its old `workers.dev` address moves there at launch); its set-up and deploy are
in `apps/server/README.md`. Google sign-in works with an account that is one of the OAuth consent
screen's test users, in a build whose signing key's SHA-1 is on the Android OAuth client.

To try sharing without signing in, run the Worker locally (`npx cf dev --port 8787` in
`apps/server`, with a `SESSION_SECRET` of 32+ characters in its git-ignored `.dev.vars`), sign a
session for a made-up user such as `google:test-a` with that secret (HS256, issuer `sprig`,
audience `sprig-session`), and paste it into Settings › Sharing › Sign in with a session in a debug
build. On the Android emulator run `adb reverse tcp:8787 tcp:8787` and use `http://localhost:8787`,
as on the iOS Simulator.

## Caregiver links

A household member can make a link for someone who looks after the baby without the app or an account
(`packages/shared/src/caregivers.ts` has the endpoints). The Directory keeps each link: its household, one baby,
the caregiver's name, 30 days from when it was made or last renewed, and only the SHA-256 of its token (32 random
bytes), so the phone that made a link is the one that can send it again. A request to `/c/<token>/…` needs no
session: the Worker hashes the token, and a wrong, revoked or expired one gets `link_not_found` and nothing else.
The Household then reads that baby's last 48 hours, or writes a bottle or diaper the way a phone's change is
checked (`isValidCell`, the household's limits), with `loggedByName` set to the caregiver's name. It remembers
which entries each link logged, for 48 hours, so a caregiver can undo their own and nothing else.

The link opens `sprigbaby.app/c/<token>`, which the website redirects to the sync Worker. There one static page
(`apps/server/src/caregiver-page.ts`, the same HTML for every link, no referrer, not cached or indexed) reads the
token from the address and asks `/c/<token>/data`. Allo comes from the Worker's static assets (`apps/server/public`,
links to the website's font). Coming up works out a scheduled medicine's due times in the caregiver's browser, by
the same windows as `packages/shared/src/doses.ts`.

## Assistants (MCP)

An AI assistant reaches the household through the sync Worker's MCP endpoint, `/mcp` (`apps/server/src/assistant/`,
`packages/shared/src/assistants.ts`). It speaks MCP 2026-07-28, which is stateless: each request builds a fresh
`McpServer` (`@modelcontextprotocol/server`'s `createMcpHandler`, which also answers 2025-era clients statelessly)
with the tools in `tools.ts`, over the Household's `assistant*` methods. Reading is pure (`view.ts`, `time.ts`): Today's
status, entries described for a model, daily totals on the household's clock.

OAuth 2.1 comes from `@cloudflare/workers-oauth-provider`, which wraps the Worker's whole `fetch`: it serves the
discovery documents, `/oauth/token` and `/oauth/register` (Dynamic Client Registration, beside Client ID Metadata
Documents), checks tokens on `/mcp`, and hands every other request to the app's routes unchanged. Clients, grants and
tokens live in KV (`OAUTH_KV`), tokens only as hashes and each grant's props (user, household, connection id)
encrypted with its token. Sprig has no web sign-in, so `/authorize` (`oauth.ts`) signs no one in: it shows a code kept
in the Directory (`assistant_codes`, 10 minutes, only the page secret's hash), the parent allows it from the app with
their session (`POST /assistants/approve`, wrong codes counted with wrong invite codes), and the page, polling
`/authorize/status`, finishes the authorization as that parent. The provider's user id is the SHA-256 of the Sprig
user id (it refuses `:`, and stores it in the clear).

Each MCP request checks that the grant's user is still in the household it was allowed for, and counts against their
requests a minute. Writes go through the same checks as a phone's change (`isValidCell`, the household's limits),
with `loggedBy` set to that user; the Household remembers what each connection logged for 48 hours
(`sprig_assistant_entries`), so it can undo its own and nothing else.
