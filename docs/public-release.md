# Public release plan

How Sprig gets from the family's phones to anyone's, for free. Written 2026-12-12; tick the matching items in
`BACKLOG.md` (Public release) as they're done.

## Decisions

- **Free.** No paywall, no ads, no analytics. A "Buy me a coffee" link on the website helps cover hosting; no tip
  jar in the app (dropped 2026-12-13).
- **Accounts stay.** Sharing keeps Sign in with Apple and Google; code-only sharing was considered and dropped.
  Sign-in moves inside a "Share with a partner" flow instead of leading Settings › Sharing.
- **A simple website** for the privacy policy, support, the tip link and invite links.
- **Play developer account: personal** (to confirm in Play Console). That means a closed test before production
  (below).

## Hosting costs

Storage isn't the problem: a year of heavy logging is about 9,000 entries, roughly 10–20 MB per household, and
families who never share cost nothing. A public launch needs Workers Paid ($5/month); rough scale:

| Sharing households | Monthly         |
| ------------------ | --------------- |
| Up to ~1,000       | the $5 plan     |
| ~10,000            | tens of dollars |

The cost that grows fastest is SQLite rows read: each time a `Household` wakes, it loads its whole log
(`apps/server/src/household.ts`), many times a day. Fix it if the bill says so.

## 1. Store blockers

- [x] **Delete account in the app** (App Store 5.1.1(v)): leaves or deletes the household, removes the user and their
      devices from the `Directory`, and revokes the Sign in with Apple token (Apple's REST revoke endpoint).
  - [x] Create a Sign in with Apple key, add its secrets (`apps/server/README.md`, step 9) and deploy the Worker.
        One key, `Sprig` (459H35Q4RR), does Sign in with Apple and APNs (sandbox and production).
  - [x] Play's account deletion page: https://sprigbaby.app/delete-account (`apps/web/public/delete-account.html`).
- [x] **Website** with the privacy policy and support page, live at https://sprigbaby.app (`apps/web`). Link it
      from both store listings.
- [ ] **Google OAuth consent screen to production**: basic scopes only, so verification is the brand check (home
      page, privacy policy, domain ownership). In production since 2026-12-13, and sprigbaby.app is verified in
      Search Console (a DNS TXT record: leave it). Still to do: retry brand verification from 2026-12-14.
- [ ] **Store forms**: App Store privacy labels (published), Play Health apps declaration (saved). Still to do: Play
      sign-in details for reviewers (a test Google account), target audience (adults), content rating (IARC), then
      Data safety (a draft is saved; it can't be submitted before target audience); App Store age rating.
- [ ] **Play closed test**: a personal account made after November 2023 needs 12+ testers opted in for 14 days in a
      row before production. The longest wait here: start it early, with any build.
- [x] **About** in Settings: version, credits (Allo, Inter, the WHO growth standards, the main open-source projects),
      and "Sprig isn't medical advice".
  - [x] `expo.extra.siteUrl` is https://sprigbaby.app: About links its privacy policy and support pages.

## 2. First run and sharing

- [x] **Welcome**, two or three screens on a fresh install: the baby's name and birth date (age and percentiles need
      them; both skippable), then **Start fresh** or **Join my partner**. Nothing more: no tour.
- [x] **Share with a partner** replaces the bare sign-in: say why to sign in first, then the sign-in buttons as one
      step of it. The two buttons look like one set: Apple's native button on iPhone, Google's branded button
      (its "G" mark, per Google's guidelines) on Android.
  - [x] Google's branded button on Android (`src/features/sharing/GoogleSignInButton.tsx`); Sharing says why to sign
        in before the buttons.
- [x] **Invite links**: Send code shares a link (`https://<site>/join/ABC-234`) that opens Sprig on the join step
      (Universal Links and App Links, files served by the website), and still shows the code to type.

## 3. Server hardening

- [x] Limits per household (size) and per user (households created, requests), so strangers can't fill storage
      (`apps/server/README.md` › Limits).
- [ ] The single `Directory` object handles every membership check and sync connect: fine for thousands of families,
      the first bottleneck after that. Note it; don't split it yet.
- [ ] Partner pushes: the keys are on the Worker; check a change on one phone refreshes the other's widgets. The APNs key and Firebase (`apps/server/README.md`, step 8).
- [x] Crash reports from App Store Connect and Play Console (built in, no SDK). Checked 2026-12-13: none in
      TestFlight (Feedback › Crashes) or Play (Android vitals › Crashes and ANRs). Look again during the betas.
- [x] Workers Paid plan ($5/month).
- [ ] A billing alert on the Cloudflare account.

## 4. Tip jar

Dropped (2026-12-13): no in-app purchases.

- [x] A Buy Me a Coffee link on the website (https://buymeacoffee.com/notenti), where store rules don't apply. A link in
      the app to it is allowed only on some storefronts (the US App Store since 2025); check the current rules before
      adding one.

## 5. Website

A few static pages, on Cloudflare (Workers static assets), at a domain of its own:

- [x] Home: what Sprig is, and screenshots from the demo data (Today, the + sheet, growth, History, Midnight, the
      widget).
- [ ] Store badges and links on Home once the listings are live (replacing "Coming soon").
- [x] Privacy policy: the log lives on the phone; sharing is opt-in and syncs only to the household's own server
      object; the server keeps the provider's user id, no names or emails; no analytics; how to delete.
- [x] Support (support@sprigbaby.app, forwarded) and account deletion.
- [x] The tip link.
- [x] `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`, and `/join/<code>` for invite links.
  - [x] Add the Play **app signing key** SHA-256 (Play Console › Test and release › App integrity) to
        `assetlinks.json`, so links open Sprig on phones that installed from Play.

## 6. Launch

- [ ] Name: **Sprig – Baby Tracker** on both stores ('Sprig' alone was taken on the App Store). Still to do: a
      trademark check.
- [ ] Store pages: screenshots, descriptions and keywords are on both stores (`docs/store-listing.md`). Still to do:
      the age rating (App Store) and content rating (Play's IARC questionnaire), the copyright line and App Review
      contact on App Store Connect.
- [ ] VoiceOver and TalkBack pass on Today, the + sheet and the editors.
- [ ] Public TestFlight beta, then App Store; closed test, then Play production.
