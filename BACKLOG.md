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
- [ ] Corrected age for babies born early (due date in Settings)
- [x] Insights: bottle volume per day; pumped volume per day
- [x] Widgets: show a bottle as the last feed when it is newer than nursing
- [ ] Siri and Shortcuts: log a bottle and a medicine dose
- [ ] Medicine reminder: "next dose allowed at" from a minimum interval
- [x] Insights: tummy time per day, and baths
- [ ] Tummy time timer in a Live Activity and a widget, like nursing
