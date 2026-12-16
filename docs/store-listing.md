# Store listing

The words and pictures on the App Store and Google Play. Keep them in step with the website
(`apps/web/public/index.html`) and the app: plain, sentence case, "log" only as a verb, no medical claims. Say plainly
what parents leave other trackers over (reviews of Baby Daybook, Dec 2026): it's free with nothing locked behind a
subscription, has no ads, works offline and exports everything.

## Name

**Sprig – Baby Tracker** on both stores ("Sprig" alone is taken on the App Store). The name under the icon stays
"Sprig".

## App Store

**Subtitle** (30): Feeds, diapers and sleep

**Promotional text** (170): Log a feed or a diaper in a tap and see how long since the last one. Free with no ads or subscription, works offline, and shares with a partner if you like.

**Keywords** (100): baby,newborn,feeding,breastfeeding,nursing,diaper,sleep,bottle,pumping,growth,infant,tracker,timer

**Category**: Health & Fitness (secondary: Lifestyle). **Age rating**: 4+.

## Google Play

**Short description** (80): A simple baby tracker for feeds, diapers and sleep. Free, no ads, works offline.

**Category**: Parenting. **Tags**: baby tracker, breastfeeding, parenting.

## Full description (4,000)

The same text on both stores but for two paragraphs: each store's copy names only its own platform's features and
sign-in (Apple rejects listings that mention other platforms). One line per paragraph, as the stores keep line breaks.

### App Store

Sprig is a simple baby tracker. Log feeds, diapers and sleep in a tap and see the day at a glance.

ONE TAP FOR THE THINGS YOU DO ALL DAY
Today shows how long since the last feed and the last diaper, with the next tap right under your thumb.
• Feeds: start on the side you left off, switch with a tap, and see each side's time.
• Bottles count as feeds too, breast milk or formula.
• Diapers: pee, poop or both, with color and consistency when it matters.

EVERYTHING ELSE
Sleep, pumping, solids, medicine, temperature, baths, potty and growth with WHO percentiles. Add what you use to Shortcuts and it's one tap from Today. Forgot to log something? Add it from earlier.

LOOK BACK, HONESTLY
History lays out any day or range: feeds by side, sleep, diapers and a typical day. Every figure says its unit and period, and nothing is charted that wasn't logged. Share a report with your pediatrician.

WITHOUT OPENING THE APP
Widgets, a Live Activity while a feed runs, Control Center buttons and Siri. Midnight dims everything for a dark room.

SHARE WITH A PARTNER, IF YOU LIKE
Sprig works on one phone with no account. To share the baby with a partner, sign in with Apple or Google and send an invite; you both see and add to the same baby, each on your own phone.

YOUR BABY'S DATA STAYS YOURS
• Free: no ads, no subscription, nothing locked away.
• Everything lives on your phone and works offline, with no account.
• Sharing syncs only to your household's own private store.
• Sign-in keeps an ID from Apple or Google, not your name or email.
• No analytics, nothing sold.
• Export everything any time, as a spreadsheet or a backup file.

Sprig is free. It isn't medical advice: ask your pediatrician.

### Google Play

Sprig is a simple baby tracker. Log feeds, diapers and sleep in a tap and see the day at a glance.

ONE TAP FOR THE THINGS YOU DO ALL DAY
Today shows how long since the last feed and the last diaper, with the next tap right under your thumb.
• Feeds: start on the side you left off, switch with a tap, and see each side's time.
• Bottles count as feeds too, breast milk or formula.
• Diapers: pee, poop or both, with color and consistency when it matters.

EVERYTHING ELSE
Sleep, pumping, solids, medicine, temperature, baths, potty and growth with WHO percentiles. Add what you use to Shortcuts and it's one tap from Today. Forgot to log something? Add it from earlier.

LOOK BACK, HONESTLY
History lays out any day or range: feeds by side, sleep, diapers and a typical day. Every figure says its unit and period, and nothing is charted that wasn't logged. Share a report with your pediatrician.

WITHOUT OPENING THE APP
Widgets and a feed notification with its own buttons. Midnight dims everything for a dark room.

SHARE WITH A PARTNER, IF YOU LIKE
Sprig works on one phone with no account. To share the baby with a partner, sign in with Google and send an invite; you both see and add to the same baby, each on your own phone.

YOUR BABY'S DATA STAYS YOURS
• Free: no ads, no subscription, nothing locked away.
• Everything lives on your phone and works offline, with no account.
• Sharing syncs only to your household's own private store.
• Sign-in keeps an ID from Google, not your name or email.
• No analytics, nothing sold.
• Export everything any time, as a spreadsheet or a backup file.

Sprig is free. It isn't medical advice: ask your pediatrician.

## Screenshots

Made from the demo data (`sprig://demo` in a debug build), light mode but the last, with the status bar set to a full
battery and the real time. Kept in `docs/img/store/`, as RGB PNGs (the App Store refuses an alpha channel):

1. Today, 2. a feed running, 3. History's day, 4. History's range, 5. the + sheet, 6. growth, 7. Today in dark mode.

- `ios/`: 1320 × 2868, from an iPhone 18 Pro Max Simulator. App Store Connect requires the medium Dynamic Island size
  (1206 × 2622) and scales that set to every other iPhone, so upload them resized:
  `sips -z 2622 1206 <file> --out <dir>` (the two shapes differ by under 0.1%).
- `android/`: 1080 × 1920, from the Android emulator at `wm size 1080x2020` with the bottom 100 px (the gesture bar)
  cropped off. Play wants at most 2:1.
- `feature-graphic.png`: 1024 × 500, Play's banner, drawn by `apps/mobile/scripts/feature-graphic.mts`.

Both stores have them: Play's default store listing (saved as a draft) and App Store Connect's 1.0 version page.
