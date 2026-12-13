# Sprig's website

A few static pages: home, privacy policy and support. No build step: `public/` is the site.

- Colors and type are the app's: the palette from `apps/mobile/src/ui/palette.ts` (light and dark,
  following the visitor's setting) and Allo (`public/fonts`, SIL Open Font License).
- The hero's drifting tiles are `public/site.js`: Today's buttons in the five colors, with the app's own
  glyphs (paths copied from `apps/mobile/src/ui/glyphs.ts`). They hold still under Reduce Motion.
- The icon is a copy from `docs/brand/icon`. The screenshots (`public/img`) come from the iPhone
  Simulator with the demo log (`sprig://demo` in a debug build), the status bar set with
  `xcrun simctl status_bar <device> override --time 9:41 …`, in light and dark (the page picks by the
  visitor's setting). `widget.png` is still the Android widget from `docs/img/readme`. Take them again
  when a screen they show changes.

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

## Before launch

- The Buy Me a Coffee link (`index.html`, commented out until the page exists) and the store badges. Support
  points at GitHub Issues until there's a support address.
- Read the privacy policy against the app, and add the Delete account steps once that ships.
- For invite links: `/.well-known/apple-app-site-association` (Team ID and bundle id) and
  `/.well-known/assetlinks.json` (the Play app signing key's SHA-256), and a `/join/<code>` page.
