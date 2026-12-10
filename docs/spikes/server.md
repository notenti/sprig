# Spike: Worker sign-in and household sync

Phase 0, spike 3 of `docs/android-and-sharing-plan.md`. Throwaway code in `server/`. Run it with `cd server && npm install && npm test`.

## What worked

- Google sign-in. `jose` checks the ID token's RS256 signature against Google's JWKS, plus `iss`, `aud` and `exp`. The Worker then issues its own 30-day HS256 session. Tests sign tokens with a key generated in `vitest.config.ts`, so no Google client is needed.
- One `Household` Durable Object per household, keyed by a UUID, with SQLite tables `members` and `records`. A record is `id`, `updatedAt`, `deleted` and a JSON `payload`. The server never reads the payload.
- Sync. `POST /push` writes in one transaction and gives each write the next `seq`. `GET /pull?since=` returns the latest version of each record changed after that cursor. The newer `updatedAt` wins. An equal time keeps the stored version, so a retried push changes nothing. A delete is a write with `deleted: true`.
- Invites are signed tokens holding the household id. A WebSocket at `/live` sends `{type: "changed", cursor}` after each push. It was cheap with the hibernation API.
- 6 tests pass. Two members carry one record through create, edit and soft delete, with the objects evicted in between. The other tests cover a stale write, the WebSocket notice, bad tokens (none, forged, invite as session, wrong key, `aud`, `iss`, expired), an outsider household and a malformed record. Breaking the `aud` check, the last-write-wins check, the membership check, the delete flag or the notice makes the matching test fail.

## What fought back

- Toolchain. The brief assumed a Wrangler file. `@cloudflare/vitest-plugin` 1.8 loads `cloudflare.config.ts` with `config: true`, so I followed your rule: `cf init` (cf 1.0), no Wrangler config, and `npm test` runs `vp test`.
- `cloudflare.config.ts` infers `Env` from the Worker module. An inferred `fetch` signature is circular, so it is annotated. A recursive JSON type on a Durable Object RPC return hit "excessively deep", so `payload` is `unknown`.
- The scaffold pins `vite-plus` 1.4.0, which has a high `npm audit` advisory. It is a dev dependency.
- Nothing fought back in Durable Object SQLite or `jose`.

## Call: go

The plan's backend holds: a Worker, one SQLite Durable Object per household, and last write wins with soft deletes. Decide these in phase 1:

- Last write wins uses the phone's clock. A phone with a wrong clock wins or loses every conflict. Reject `updatedAt` far in the future.
- Keep one `records` table with a `kind` and a JSON payload instead of mirrored `feeds`, `diapers` and `events` tables. A new field then needs no server migration.
- A short typed invite code and "find my household on a new phone" both need a lookup outside the household, in D1 or a directory object.
- Sessions have no revocation. A removed member keeps an open WebSocket until it closes.
- Apple sign-in is the same check with Apple's JWKS, `iss` `https://appleid.apple.com` and the bundle id as `aud`. It is not built.

## You set up later

- A Cloudflare account and `cf auth login`, with spending alerts for Workers and Durable Objects.
- A Google Cloud project with an OAuth consent screen and client ids for Android (package name and signing SHA-1, debug and release), iOS (bundle id) and web. List every id that issues tokens in `GOOGLE_CLIENT_IDS`.
- Sign in with Apple on the iOS App ID.
- Worker secrets `GOOGLE_CLIENT_IDS` and `SESSION_SECRET` (32 or more random bytes).
