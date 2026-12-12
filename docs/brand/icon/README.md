# Sprig's icon

<img src="png/icon-rounded-256.png" width="128" height="128" alt="Sprig's app icon">

A sprig of four leaves and four red berries, drawn flat on white. It follows the app's design
(`docs/design.md`): the stem and leaves are the palette's pine, the ends and corners are round, and
there are no gradients, gloss or shadows. The red is the icon's alone; inside the app every color
stands for one thing, and none of them is red.

**Everything here is generated.** There are two drawings, both in `apps/mobile/assets/source`:
`icon.svg`, the icon, and `notification.svg`, the sprig redrawn for a status bar. After changing
either, run `node apps/mobile/scripts/icons.mts`, which rewrites this folder and the app's
own icon files in `apps/mobile/assets`. Don't edit these files by hand.

## The files

### The icon (`icon*`)

| File | What it is | Use it for |
| --- | --- | --- |
| `svg/icon.svg`, `png/icon-1024.png` | The icon, square, with no transparency | The App Store (1024) |
| `png/icon-512.png` | The same at 512 | Google Play's app icon |
| `png/icon-256.png` … `png/icon-16.png` | Smaller sizes (256, 180, 128, 64, 32, 16) | Web pages (180 is the Apple touch icon; 32 and 16 are favicons), docs |
| `svg/icon-rounded.svg`, `png/icon-rounded-*.png` | The icon with phone-style rounded corners, on transparency | Pictures of the app: the README, slides, a website |
| `svg/icon-dark.svg`, `png/icon-dark-1024.png` | The sprig in lighter colors, no background | iPhone's dark home screen (the system draws the dark background) |
| `svg/icon-tinted.svg`, `png/icon-tinted-1024.png` | The sprig in grays, no background | iPhone's tinted home screen (the system colors it) |

The stores and phones cut the corners themselves, so give them the square icon, never the rounded
one.

### The mark (`mark*`): the sprig on its own

| File | Colors | Put it on |
| --- | --- | --- |
| `mark` | Pine and red | White or a light background |
| `mark-on-dark` | Light pine and light red | Black or a dark background |
| `mark-ink` | Ink (`#15181C`), one color | Anything printed in one color, a stamp, a light photo |
| `mark-white` | White, one color | A colored or dark background, a dark photo |

Each comes as an SVG and as PNGs at 1024 and 256 px.

### The status-bar sprig (`notification`)

At 24 px the full sprig blurs into a speck, so a status bar gets its own drawing on the app's glyph
grid: a heavier stem, two leaves and three berries apart from each other. White on transparency;
the phone colors it. Android uses it for every notification except the feed notification, which
shows the nursing glyph. `svg/notification.svg`, and PNGs at 96, 48 and 24 px. Use it wherever the
sprig must work under about 48 px in one color.

## In the app

These are in `apps/mobile/assets` and named in `app.json`:

| File | Where it shows |
| --- | --- |
| `icon.png` | The iPhone home screen (light) and the fallback everywhere else |
| `icon-dark.png`, `icon-tinted.png` | The iPhone home screen in dark and tinted mode |
| `android-icon-background.png`, `android-icon-foreground.png` | Android's adaptive icon: white behind, the sprig in front, which the launcher can crop to any shape and move a little |
| `android-icon-monochrome.png` | Android's themed icon (Material You), a white silhouette the system colors |
| `splash-icon.png`, `splash-icon-dark.png` | The launch screen, on white and on black |
| `notification-icon.png` | Android's status bar and notifications (reminders), tinted pine in the notification shade |
| `favicon.png` | The web build's tab |

Android's other launcher sizes are made from these by `npx expo prebuild`, into the git-ignored
`android/` folder.

## Using it

- **Keep the sprig as drawn.** Don't recolor it except as one of the variants above, and don't
  rotate, stretch, outline or add a shadow to it.
- **Leave room around it.** Keep clear space on every side at least as wide as one berry.
- **Smallest size.** 48 px for the full sprig; below that use the status-bar sprig.
- **Colors.** Pine `#007A5E` (light pine `#2FC79B` on dark), berry red `#C2412F` (light red
  `#E8634F` on dark), white `#FFFFFF`, ink `#15181C`.
