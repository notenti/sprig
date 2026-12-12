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
- [x] Medicine reminder: "next dose allowed at" from a minimum interval
- [x] Feed reminder: feed every 2 to 4 h with a heads-up before it is due, and "Due by" on Today
- [x] Insights: tummy time per day, and baths
- [ ] Tummy time timer in a Live Activity and a widget, like nursing
- [ ] Running bottle timer in the Live Activity and widgets

## Today and Insights cleanup

- [x] One Feed section: nursing sides plus a Bottle button; contents picked in the sheet
- [x] Bottle timer: start a bottle and finish it with the amount, or log one afterwards with an end time
- [x] Every section shows its last entry under the title; one layout for single-action rows
- [x] Today's log: day ribbon, feed timeline with gaps and diapers between feeds, last six hours with Show all
- [x] Tap the day ribbon to jump to that part of the log
- [x] Day timeline: midnight to midnight, spans to scale, from Today's Log and History day headers
- [x] Entry detail sheets (nursing, diaper, bottle) with context and a 7-day chart, opened from the timeline
- [x] Twin hills instead of L and R, sized by time on each side
- [x] Bra cups replace the hills (the hills didn't read as breasts); each cup fills by time on that side
- [x] Widget and Live Activity buttons say what they do with symbols; side bars put left on the left
- [x] Poop color and consistency on diapers, shown in the log and exported
- [x] One-tap Both (pee + poop) on the widgets and as a Control Center control
- [x] Settings › Show on Today (pumping and tummy time by default); others stay in the + menu
- [x] Today picks its rows from the last week of logging; Settings › Today is gone
- [x] Today redesigned: Feed and Diaper, Coming up (nap, next dose), Today so far, running timers on top, everything else in the + sheet
- [x] Shortcuts: hold anything in the + sheet to fold it onto Today; Edit moves and removes them
- [x] Bottles count as feeds in Insights, matching Today and the widgets
- [x] Insights split into Feeding, Diapers and Care tabs, each with its own summary and charts
- [x] Woodland colors only for core things; care and health glyphs in ink
- [x] Small animations: glyph hops on logging, tummy time breathes, bars grow in, sliding tab underline

## Log and Baby

- [x] One Log in place of History, Insights and the day timeline: All or a group, by day, week or month
- [x] Every kind in one of four groups (Feeds, Diapers, Care, Health), shared by the Log and the + menu
- [x] A day's bar opens that day; a group's day shows its figures above the timeline
- [x] Log redone as Today looking back: count tiles for Feed, Diaper, Sleep (Care, Health) on top, each opening its topic, then the day to scale or the week or month as a calendar; the group menu is gone
- [x] Small charts by day under the Log's sections for a week or month; everything for a week or month on one page (no separate charts screen), each day's bar opening that day
- [x] The Log's week and month timeline is added up: a typical day and the nights, in place of a column a day
- [x] The Log's day is timeline-first: one line of figures against a usual day (the 7 days before) in place of Today's tiles
- [x] The Log by Day or Range in place of Day, Week and Month: 7, 14 or 30 days, since birth, or dates picked on a calendar; remembered; compared with the same number of days before
- [x] The Log's day as a plain list by part of day (counts, then each entry with its time and icon), in place of the timeline to scale and the figures against a usual day
- [x] No comparisons with the period before on the Log or its topics: days not logged would read as less
- [x] Baby page: age, growth charts, Rhythm and the baby's details (moved from Settings)
- [x] CSV export moved to Settings

## Editors

- [x] Bottle and pumping amounts are typed (mL or oz) instead of stepped
- [x] Bottle, pumping and tummy time lengths set with an Ended time instead of a duration stepper
- [x] Nursing editor: Started, Switched and Ended times instead of minutes per side
- [x] Editing only a feed's note keeps its recorded sides, pauses and switches

## Rhythm

- [x] Day and night rhythm on the day timeline's clock, with fixed times
- [x] Rhythm guide beside the hours on the Log's day timeline
- [x] Shift the rhythm to the baby's own bedtime (the sleep plan's)

## From other baby apps (December 2026)

Picked from a look at Huckleberry, Sprout, Glow, Nara and Baby Daybook. New kinds and the babies table are
optional additions to `@sprig/shared`. The Worker refuses what it doesn't know, so it must be deployed before a
phone build that writes them; an older build skips the new kinds' rows.

- [x] **Sleep**: a `sleep` kind timed like tummy time (Asleep, Woke up), with where; nap or night sleep from
      the time of day (7 pm to 6 am is night). Today row, the Log's Sleep group (figures, sleep by day), the
      timeline, detail sheet, CSV, and Siri ("Baby fell asleep in Sprig", "Baby woke up in Sprig")
- [ ] Sleep in the widgets and a Live Activity, like nursing
- [x] **Reminders**: local notifications on each phone, all off at first: feed, medicine's next dose (hours
      between doses set per medicine), wind-down before naps and bedtime, one-off. Rescheduled after every
      change to the log, so a partner's logging moves them
- [x] Reminders in the menu, not Settings; one-off reminders shared by the household (`reminders` table),
      on every phone and under Today's Coming up
- [ ] Medicine gaps and sleep targets shared by the household (they're per phone now)
- [x] **Nap times from the baby's own sleep**: the next nap from the last 7 days' daytime wake windows
      (25th–75th percentile, at least 4), on Today and in the sleep plan
- [x] **Sleep plan**: the parent's wake-up, bedtime and nap targets, open ones from the baby's own week,
      laid out with even wake windows. No age norms or methods. The rhythm moves to its bedtime
- [x] **Solid foods**: a `solids` kind (foods, how much, reaction, possible allergic reaction), recent foods
      one tap away, Feeds figures, and Baby › Foods with first tries and the FDA's nine allergens by name
- [x] **Potty training**: a `potty` kind (pee, poop, potty or accident, prompted), in Diapers; off Today
      until turned on in Show on Today
- [x] **Doctor report**: a PDF (`expo-print`) of 7 to 90 days from Settings › Export
- [x] **More than one baby**: further babies are rows of `babies`, each with its own `entries:<id>` table, so
      older builds (which read only `entries`) never mix two babies; they just don't see the second one.
      Each phone picks the baby it shows (Today's title); widgets, reminders and exports follow it
- [ ] Twins: tandem feeds, and widgets that show both babies
- [ ] Apple Watch quick log: start the next nursing side and log pee, poop or both from the wrist (a watchOS target)

## Public release

Free, with a tip jar; accounts stay; a simple website. The plan, with each step's detail:
`docs/public-release.md`.

- [ ] Delete account in the app (Directory record, devices, Apple token revoke) and a web page for it
- [ ] Website: home, privacy policy, support, tip link, app-link files and invite links
- [ ] Google OAuth consent screen to production
- [ ] Store forms: privacy labels, Data safety, Health apps declaration, ratings
- [ ] Play closed test: 12+ testers for 14 days (personal account)
- [ ] About in Settings: version, support, privacy, licenses, WHO credit, not medical advice
- [ ] Welcome on first launch: baby's name and birth date, then start a log or join a partner's
- [ ] Share with a partner flow, with sign-in as one step and matching Apple and Google buttons
- [ ] Invite links that open the join step
- [ ] Server limits per household and per user; Workers Paid and a billing alert
- [ ] Partner pushes on (APNs key, Firebase)
- [ ] Tip jar: consumable in-app tips on both stores, Buy Me a Coffee on the website
- [ ] Name check, store pages, VoiceOver and TalkBack pass
