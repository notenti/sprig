# Public release plan

How Sprig gets from the family's phones to anyone's, for free. Written 2026-12-12; tick the matching items in
`BACKLOG.md` (Public release) as they're done.

## Decisions

- **Free, with a tip jar.** No paywall, no ads, no analytics. A "Buy me a coffee" tip covers hosting.
- **Accounts stay.** Sharing keeps Sign in with Apple and Google; code-only sharing was considered and dropped.
  Sign-in moves inside a "Share with a partner" flow instead of leading Settings › Sharing.
- **A simple website** for the privacy policy, support, the tip link and invite links.
- **Play developer account: personal** (to confirm in Play Console). That means a closed test before production
  (below).

## Hosting costs

Storage isn't the problem: a year of heavy logging is about 9,000 entries, roughly 10–20 MB per household, and
families who never share cost nothing. A public launch needs Workers Paid ($5/month); rough scale:

| Sharing households | Monthly |
| --- | --- |
| Up to ~1,000 | the $5 plan |
| ~10,000 | tens of dollars |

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
      page, privacy policy, domain ownership). Until then only listed test users can sign in.
- [ ] **Store forms**: App Store privacy labels; Play Data safety, Health apps declaration, target audience (adults),
      content rating.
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
- [ ] Crash reports from App Store Connect and Play Console (built in, no SDK).
- [ ] Workers Paid plan and a billing alert.

## 4. Tip jar

Tips to the developer are digital purchases, so inside the app they go through each store's in-app purchase:

- [ ] A consumable tip or two ("Buy me a coffee", "A bigger coffee") with StoreKit and Play Billing, from About. No
      perks, nothing unlocked, no nagging.
- [x] A Buy Me a Coffee link on the website (https://buymeacoffee.com/notenti), where store rules don't apply. A link in the app to it is
      allowed only on some storefronts (the US App Store since 2025); check the current rules before adding one.

## 5. Website

A few static pages, on Cloudflare (Workers static assets), at a domain of its own:

- [ ] Home: what Sprig is and screenshots are live; store badges once the listings exist.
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
