# Backlog

What's still to do, in rough order. Delete an item when it ships; git keeps the history. What Sprig does
today is in [docs/features.md](docs/features.md).

## Public release

The plan, with each step's detail and what's done: [docs/public-release.md](docs/public-release.md).

## Import from other apps

- [ ] Import a Huckleberry CSV: Settings › Export and import › Import › From Huckleberry, with a preview (counts per kind, date range, sample rows, what was skipped and why) before anything is written; no duplicates, running it twice adds nothing
- [ ] "Bring your log from another app" on Welcome (starting fresh) and on Export and import
- [ ] Import from Baby Tracker (waiting on a sample export)
- [ ] Import from Glow (waiting on a sample export)
- [ ] Import from Baby Daybook (waiting on a sample export)

## Caregivers

In order: each needs the one before.

- [ ] Record who logged each entry: a new optional cell, set on new entries only; old entries stay unattributed
- [ ] Caregiver links on the server: made and revoked by household members, one baby, 30 days and renewable, read the last 48 hours, write only feeds and diapers through the same validation, marked with the caregiver's name
- [ ] The page a caregiver link opens (sprigbaby.app/c/<token>), served by the Worker, no app or account: since-strip, Coming up, Log feed and Log diaper, Sprig's palette and type, light and dark
- [ ] Settings › Sharing › Caregivers: create, name, send, renew and revoke links; a caregiver's name on their entries in History and the entry details
- [ ] Who did what (opt-in, off by default): night feeds and diapers by person for History's range

## Handoff

- [ ] "While you were away" on Today after 3 hours or more away, if something was logged: feeds (last time and side), diapers, sleep; goes on scroll or a tap

## Milk storage

- [ ] Bottle timers: a "use by" countdown when a bottle is made (formula and breast milk differ, per the CDC), on Today's running-timer card, with a reminder
- [ ] Freezer stash: bags from a pump entry or by hand (amount, date pumped), oldest first, "use this one next", used or thrown out, age warnings; in the + sheet, not a Today section

## Doctor

- [ ] "Ask the doctor" notes: quick to add, listed for the next visit, on the doctor report, marked asked
- [ ] Vaccine record: name, date, lot number, optional note; no built-in schedule; on the doctor report
- [ ] Well visits in Coming up at the AAP ages (3–5 days, 1, 2, 4, 6, 9, 12, 15, 18, 24, 30 months) from the birth date; logging one (weight, length, head, feeding Growth) clears it

## First two weeks

- [ ] Under about 3 weeks: weight against birth weight as a percentage, feeds and wet diapers by day of life, on Baby and the doctor report; numbers only, no norms

## Milestones

- [ ] The CDC's "Learn the Signs. Act Early." checklist by age on Baby, tick one to date it; ticked ones on the doctor report

## Bedside

- [ ] Bedside mode: full screen in Midnight, time since the last feed and the side up next, tap anywhere to start it, Done from the same screen, screen kept awake; from Today's menu

## Widgets and Live Activities

- [ ] Sleep in the widgets and a Live Activity, like nursing
- [ ] Tummy time timer in a Live Activity and a widget
- [ ] A running bottle timer in the Live Activity and widgets

## Sharing

- [ ] Sleep targets shared by the household (they're per phone now)

## Later

- [ ] Sick-day view: wet diapers in 24 hours, a temperature curve, medicine doses in 24 hours against a limit the parent sets
- [ ] Siri and Shortcuts: log a bottle and a medicine dose
- [ ] Twins: tandem feeds, and widgets that show both babies
- [ ] Apple Watch quick log: start the next nursing side and log pee, poop or both from the wrist
