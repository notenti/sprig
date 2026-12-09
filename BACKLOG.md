# Backlog

Work in progress and ideas, in rough order. Checked items are done and pushed.

## New log types

One `Event` model covers them all, with a kind and optional fields per kind, so they share one
editor, one log row, History, and CSV export. Values are stored in metric (mL, kg, cm, °C) and
shown in the units picked in Settings (defaulting to the phone's region).

- [x] **Foundation**: `Event` model, units setting, log rows, History filter, CSV columns
- [x] **Bottle**: amount and contents (breast milk, formula). Counts as a feed in "Since feed";
      does not change which breast to start on
- [x] **Pumping**: left and right amounts, duration
- [x] **Medicine**: name and dose; recent medicines one tap away; "last given" time
- [x] **Temperature**: reading and method (rectal, armpit, ear, forehead); flag a fever
- [x] **Growth**: weight, length, head circumference
- [x] **Tummy time**: start/stop timer on Today with today's total; add or edit by hand
- [x] **Bath**: time and note, with the last one on Today

## Follow-ups

- [x] Growth screen: weight, length and head over time
- [x] Growth percentiles (WHO curves), with birth date and sex in Settings
- [x] Insights: bottle volume per day; pumped volume per day
- [x] Widgets: show a bottle as the last feed when it is newer than nursing
- [ ] Siri and Shortcuts: log a bottle and a medicine dose
- [ ] Medicine reminder: "next dose allowed at" from a minimum interval
- [x] Insights: tummy time per day, and baths
- [ ] Tummy time timer in a Live Activity and a widget, like nursing
- [ ] Running bottle timer in the Live Activity and widgets

## Today and Insights cleanup

- [x] One Feed section: nursing sides plus a Bottle button; contents picked in the sheet
- [x] Bottle timer: start a bottle and finish it with the amount, or log one afterwards with a duration
- [x] Every section shows its last entry under the title; one layout for single-action rows
- [x] Today's log: day ribbon, feed timeline with gaps and diapers between feeds, last six hours with Show all
- [x] Tap the day ribbon to jump to that part of the log
- [x] Day timeline: midnight to midnight, spans to scale, from Today's Log and History day headers
- [x] Entry detail sheets (nursing, diaper, bottle) with context and a 7-day chart, opened from the timeline
- [x] Twin hills instead of L and R, sized by time on each side
- [x] Bra cups replace the hills (the hills didn't read as breasts); each cup fills by time on that side
- [x] Widget and Live Activity buttons say what they do with symbols; side bars put left on the left
- [x] Poop color and consistency on diapers, shown in the log and exported
- [x] Settings › Show on Today (pumping and tummy time by default); others stay in the + menu
- [x] Bottles count as feeds in Insights, matching Today and the widgets
- [x] Insights split into Feeding, Diapers and Care tabs, each with its own summary and charts
- [x] Woodland colors only for core things; care and health glyphs in ink
- [x] Small animations: glyph hops on logging, tummy time breathes, bars grow in, sliding tab underline

## Android

- [x] Native Android app in `android/`: Today, Day, History, CSV export, Insights, Growth, Settings
- [x] Running feed, bottle and tummy time in the notification shade with Pause / Switch / Done
- [x] Home screen widget: since last feed, Start side, Pee, Poop; a remote while nursing
- [ ] Entry detail sheets (context, 7-day chart, notes in place), as on iOS
- [ ] Hour-scale day timeline with spans to scale
- [ ] Insights: heatmap and typical day
- [ ] Import a Sprig CSV (to bring an iPhone log over)
- [ ] Quick Log widget (2×2 buttons) and Quick Settings tiles
