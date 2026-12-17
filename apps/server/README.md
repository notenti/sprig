# Sprig sync server

The Cloudflare Worker that signs parents in and keeps one baby's log in step across their phones. The phones call it
through the contract in [`packages/shared/src/api.ts`](../../packages/shared/src/api.ts).

## What runs

| Part                                    | Where                            | What it keeps                                                                                               |
| --------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Worker, `src/index.ts`                  | Every request                    | Nothing. It checks sign-in tokens and sessions, then calls the two Durable Objects.                         |
| `Directory`, `src/directory.ts`         | One Durable Object               | Which household each user is in, each household's invite code, and failed join attempts from the past hour. |
| `Household`, `src/household.ts`         | One Durable Object per household | The log and the baby's name, sex and birth date, as a TinyBase MergeableStore in its SQLite.                |
| Caregiver page, `src/caregiver-page.ts` | `GET /c/<token>`                 | Nothing: one static page; its font is in `public/` (static assets).                                         |
| Assistants, `src/assistant/`            | `/mcp`, `/authorize`, `/oauth/*` | In KV (`OAUTH_KV`): assistants' OAuth clients, grants and hashed tokens. See below.                         |

A user id is the sign-in provider's stable subject id, such as `google:1234`. The server stores no names, emails or
profile photos. Deleting a household wipes its log for every member. The `Household` object then keeps one row with
the time of the delete, so that no phone can upload its copy of the log again.

### Limits

So a stranger can't fill the server's storage or keep it busy. Each is far past what a family does.

| Limit                                                  | Where                                     | Past it                 |
| ------------------------------------------------------ | ----------------------------------------- | ----------------------- |
| 120 requests a minute per user, sync connects included | `Directory.admit` (in memory)             | 429 `too_many_requests` |
| 10 households made a day per user                      | `Directory.createHousehold`               | 429 `too_many_requests` |
| 5 wrong invite or assistant codes an hour per user     | `Directory.join`, `checkAssistantCode`    | 429 `too_many_attempts` |
| 120 assistant sign-in pages a minute per IP address    | `authorize` (`Directory.admit`)           | 429                     |
| 100,000 rows and 25 tables per household               | `Household.canWriteCell`                  | the write is refused    |
| 4,000 characters in a text cell or value (`MAX_TEXT`)  | `Household.canWriteCell`, `canWriteValue` | the write is refused    |

A refused write is undone on the phone that made it, like any other the server refuses, so the app's text fields stop
at `MAX_TEXT` (`packages/shared/src/entries.ts`); the row and table limits are out of a family's reach.

## Set up once

1. Create a Cloudflare account.
2. In the Cloudflare dashboard, add a billing notification for Workers and Durable Objects usage. Sprig fits in the
   free plan, so any charge means something is wrong.
3. Install the `cf` CLI dependencies with `npm install` at the repository root.
4. Sign in with `npx cf auth login` from `apps/server`.
5. In a Google Cloud project, set up the OAuth consent screen and create these OAuth client ids:
   - A **Web application** client. Android puts this id in each ID token's `aud`, because the app passes it as
     `serverClientId` (`webClientId` in `@react-native-google-signin/google-signin`). The server checks `aud`, so
     this id goes in `GOOGLE_CLIENT_IDS`.
   - An **Android** client with the app's package name and the SHA-1 of each signing key: debug, and release or the
     Play app signing key. Google refuses sign-in from an app without one. Its id never appears in a token, so it
     stays out of `GOOGLE_CLIENT_IDS`.
   - An **iOS** client, only if the iPhone app offers Google sign-in. Its ID tokens carry the iOS client id in `aud`,
     so add that id to `GOOGLE_CLIENT_IDS`.
6. In the Apple Developer account, turn on **Sign in with Apple** for the app's App ID. The iPhone's identity token
   carries the bundle id in `aud`.
7. Write the secrets file outside the repository, for example `~/.config/sprig/secrets.json`:

   ```json
   {
     "GOOGLE_CLIENT_IDS": "1234-web.apps.googleusercontent.com",
     "APPLE_CLIENT_IDS": "com.example.sprig",
     "SESSION_SECRET": "output of: openssl rand -base64 48"
   }
   ```

   Separate several ids with commas. An empty `GOOGLE_CLIENT_IDS` or `APPLE_CLIENT_IDS` turns that provider off. The
   server refuses every request when `SESSION_SECRET` is shorter than 32 characters. A new `SESSION_SECRET` signs
   every phone out.

8. Optional: silent pushes, so a parent's change wakes the other phones to redraw their widgets (`src/push.ts`). Each
   platform is off until its secrets are in the file:
   - **iPhone (APNs)**: in the Apple Developer account, Keys › create a key with Apple Push Notifications service.
     Add `APNS_KEY` (the downloaded `.p8` file's contents, newlines as `\n`), `APNS_KEY_ID`, `APNS_TEAM_ID` and
     `APNS_TOPIC` (the app's bundle id). Debug builds register as sandbox tokens and go to APNs's development server.
   - **Android (FCM)**: create a Firebase project, add an Android app with the package name, and put its
     `google-services.json` at `apps/mobile/google-services.json` (the app reads it at build time through
     `android.googleServicesFile`). Release builds take it from the `GOOGLE_SERVICES_JSON` repository secret or
     `~/.config/sprig/` (`docs/releasing.md` › Android). Then Project settings › Service accounts › generate a private key, and add the
     whole JSON as one string: `FCM_SERVICE_ACCOUNT`.

   APNs only speaks HTTP/2. The local runtime's `fetch` can't, so pushes to iPhone only work deployed; check one after
   the first deploy with these secrets.

9. Optional but needed for the App Store: revoking Sign in with Apple when someone deletes their account
   (`src/apple.ts`). In the Apple Developer account, Keys › create a key with Sign in with Apple, configured for the
   app's App ID. Add `APPLE_SIGNIN_KEY` (the `.p8` contents, newlines as `\n`), `APPLE_SIGNIN_KEY_ID` and
   `APPLE_TEAM_ID`. Without them, accounts are still deleted; Apple's tokens just aren't revoked.

### Assistants (MCP)

`<worker>/mcp` is an MCP server (protocol 2026-07-28, and 2025-era clients statelessly) for AI assistants such as
Claude: a parent adds it as a custom connector, types the code its sign-in page shows into Settings › Assistants, and
allows it. Its OAuth is `@cloudflare/workers-oauth-provider`, which needs the `OAUTH_KV` namespace and the
`global_fetch_strictly_public` compatibility flag (both in `cloudflare.config.ts`; the first deploy with them creates
the namespace). Tokens last an hour; a connection lasts 30 days from its last refresh. `docs/architecture.md` ›
Assistants has the flow. To try it against a local Worker (`npx cf dev --port 8787`), point an MCP client at
`http://localhost:8787/mcp`; OAuth allows plain http only on localhost.

## Deploy

Run these from `apps/server`. The first deploy creates the Worker `sprig-sync` and both Durable Object classes.

1. Check the build and the bindings without uploading:

   ```bash
   npx cf deploy --dry-run --secrets-file ~/.config/sprig/secrets.json
   ```

   The output lists `GOOGLE_CLIENT_IDS`, `APPLE_CLIENT_IDS` and `SESSION_SECRET` as secrets, plus the push secrets
   you added.

2. Deploy:

   ```bash
   npx cf deploy --secrets-file ~/.config/sprig/secrets.json
   ```

   Pass the same secrets file on every deploy.

3. Check that the Worker answers. It's at `api.sprigbaby.app` (`domains` in `cloudflare.config.ts`, a custom
   domain on the sprigbaby.app zone; its workers.dev address is off). A fork changes `domains` to its own zone:

   ```bash
   curl -i https://api.sprigbaby.app/me
   ```

   You see `401` and `{"error":"unauthorized"}`.

The phones need that address. A custom domain is optional and changes nothing in the Worker.

## Test

```bash
npm test
npm run typecheck
```

Run them at the repository root or in `apps/server`. The tests run the Worker and both Durable Objects in the local
Workers runtime. They sign ID tokens with keys made in `vitest.config.ts`, so they need no Google or Apple client and
no Cloudflare account. Each phone in the tests is a TinyBase MergeableStore synced over a real WebSocket.
