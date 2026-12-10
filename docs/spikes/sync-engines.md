# Spike: a sync engine instead of hand-rolled sync

Should Sprig keep the push and pull sync in `server/` ([server.md](server.md)) or adopt a sync engine? Research is from npm and project docs on 2026-12-09. The throwaway prototypes are `spikes/sync-tinybase/` and `spikes/sync-livestore/`. In each folder, `npm install && npm run scenario` runs two phones against a local Worker and Durable Object under `cf dev`.

| Option | Fit: Cloudflare only, Expo 58, offline SQLite, deletes, widget snapshot | Maturity |
| --- | --- | --- |
| Hand-rolled (`server/`) | Fits. The server is tested. The phone's outbox, pull loop and live queries are not built. | Our code. `household.ts` is 122 lines |
| TinyBase | Fits. `WsServerDurableObject` on the server, the Expo SQLite persister on the phone. Its peer ranges name Expo 58. | 10.1.0, November 2026. Since 2022, no dependencies, one main author, 4 majors in 12 months |
| LiveStore | Fits on paper. The Expo adapter's peer is expo-sqlite ^16, from SDK 54, so Expo 58 is unverified. | 0.5.1, November 2026. Pre-1.0, with an upgrade guide for each minor |
| Agents SDK, PartyServer, partysync | No. The server holds the state, and nothing queues offline writes. | agents 0.35 |
| PowerSync, Zero, Electric | No. Each needs Postgres and a long-running container. Zero also rejects offline writes. | Active |
| Jazz 2 | No. It is alpha, and its Cloudflare backend is "coming soon". | 2.0.0-beta |
| Evolu | No. Its relay needs SQLite with custom SQL functions, which Durable Object SQLite lacks. | Active |
| Triplit | No. It has had no release since July 2025. | 1.0.50 |
| Automerge, Loro, Yjs | No. Automerge and Loro need WebAssembly, which Hermes lacks. Yjs is one ever-growing document per household. | Active |
| TanStack DB 0.6, durable-sync | No. Neither has a server. durable-sync has 6 stars and an IndexedDB client. | Alpha |

## What the prototypes showed

TinyBase, with a 37-line Worker:
- A create, an edit and a soft delete each reached the other phone in about 10 ms on this Mac. Both phones edited offline, restarted, and converged after a server restart. A new phone then got all 5 entries from the Durable Object alone.
- Conflicts resolve per cell by edit time. B's later feed edit won although A synced last, and A's note on the same feed was kept.
- A hard `delRow` followed by a later edit on the other phone left a half row, `{note}` only. With `canWriteCell` refusing cell removals, the delete converged back and the row stayed whole. Writes outside `entries` were refused the same way.
- The phone persister saves a MergeableStore as one JSON blob and rewrites it on every save. At 18,250 entries, two years at 25 a day, the blob is 6.1 MB and a save takes 100 to 150 ms. That is the median of 20 saves in each of 3 runs, in Node on a Mac. `JSON.stringify` takes half and the SQLite write the other half. The cost grows linearly: 5 ms at 1,000 entries. Rerun it with `node bench.mjs`.

LiveStore:
- `npm install` fails with ERESOLVE. Each package lists 10 peers, including Bun and Vitest, so I pinned them by hand. The phone imports bundle to 325 KB gzipped, against 33 KB for TinyBase. Both were bundled with esbuild from `bundle-entry.mjs`.
- A create, an edit and a soft delete synced in 10 to 50 ms. Offline edits survived restarts, a new phone rebuilt from the Durable Object, and an event sent with a bad token stayed queued on the phone.
- The phone that syncs last wins a conflict. With B's newer feed edit synced first, A's older edit won. Last edit wins would need a timestamp in every event and a guard in every materializer.
- `store.syncStatus()` reported 0 pending while 2 events had never reached the server. It tracks the phone's local writer, not the server.

## Call: adopt TinyBase

Replace the push, pull and live code in `server/src/household.ts` with a `WsServerDurableObject`. Keep the Worker's Google sign-in, sessions and invites, and forward the verified user as the spike does. Refuse cell removal in `canWriteCell`, so deletes stay soft. Keep a feed's segments in one cell, so two phones can't half-merge a feed. With every option, the app writes the widget snapshot, as the plan already says.

- TinyBase risk: the whole-store save. Measure it on a phone with expo-sqlite in phase 2. Over about 50 ms, write an incremental persister with `createCustomPersister`, which receives the changes. One author ships a major about every quarter, so pin the version. `getTables()` exports plain tables if you ever leave.
- Hand-rolled risk: you write the phone half, where sync bugs live: the outbox, the cursor, retries and live queries. Whole-record last write wins also drops a partner's concurrent edit to another field.
- LiveStore risk: pre-1.0 churn, an unverified Expo 58 adapter, a bundle ten times larger, and last-to-sync-wins conflicts.
