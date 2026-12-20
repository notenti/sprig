# Sprig's website

A few static pages: home, privacy policy, support and account deletion. No build step: `public/` is the site.

- **Invite links**: `/join/ABC-234` is `join.html` (a 200 rewrite in `public/_redirects`), which reads the code from
  the address and offers Open in Sprig (`sprig://join/…`). A phone with Sprig opens the app instead:
  `.well-known/apple-app-site-association` (served as JSON by `public/_headers`) names the release app id, and
  `.well-known/assetlinks.json` the Android signing keys (debug, upload and Play's app signing key, from Play Console › App signing).
  The app's side is `associatedDomains` and `intentFilters` in `apps/mobile/app.json`.
- **Caregiver links**: `/c/<token>` redirects (302, `public/_redirects`) to the same path on the sync Worker, which
  serves the caregiver's page (`apps/server/src/caregiver-page.ts`).

- Colors and type are the app's: the palette from `apps/mobile/src/ui/palette.ts` (light and dark,
  following the visitor's setting) and Allo (`public/fonts`, SIL Open Font License).
- The hero's drifting tiles are `public/site.js`: Today's buttons in their family colors, with the app's own
  glyphs (paths copied from `apps/mobile/src/ui/glyphs.ts`). They hold still under Reduce Motion.
- The Assistants section (`#assistants`) shows the MCP address, `https://api.sprigbaby.app/mcp`; change it there if
  the server moves. Its screenshot shows that address, not a debug build's local one.
- The icon is a copy from `docs/brand/icon`. The screenshots (`public/img`: today, add, baby, log-day, log-range,
  growth, assistants, midnight, widget) come from the iPhone
  Simulator with a debug build of `main` and the demo log (`sprig://demo`), the status bar set with
  `xcrun simctl status_bar <device> override` (the real time, a full battery, not charging), in light and
  dark (the page picks by the visitor's setting), resized to 720 wide. `widget-light.png` and
  `widget-dark.png` are the medium "Since last feed" widget, cut from the home screen with clear corners.
  Take them again when a screen they show changes, and check the debug build loads `main`'s JavaScript:
  `RCT_jsLocation` in the app's defaults (`xcrun simctl spawn <device> defaults read dev.local.sprig.expo`)
  can point at another worktree's Metro.

Run it locally (the Browser pane's `web` configuration in `.claude/launch.json` does the same):

```bash
python3 -m http.server 4321 -d apps/web/public
```

## Hosting

The `sprig-web` Worker (static assets only, `cloudflare.config.ts`) serves `public/` at https://sprigbaby.app, a
domain on the same Cloudflare account (Registrar, auto-renew on). Deploy from this folder; ask first, it's the
live site:

```bash
cf deploy public
```

Mail to support@sprigbaby.app goes through Cloudflare Email Routing (a rule on the zone) to the maintainer's
inbox.

## Before launch

- The store badges.
- Read the privacy policy against the app.
- For invite links: `/.well-known/apple-app-site-association` (Team ID and bundle id) and a `/join/<code>`
  page.
