# Every feature

The full tour of what Sprig does, screen by screen. The [README](../README.md) has the short version with pictures.

- **Welcome**, on a fresh install only: **Get started** or **Join my partner** (which opens Sharing; Back returns to
  Welcome until the phone joins). Asking which first keeps details typed here from overwriting a partner's when the
  two phones merge. Get started walks through one question a screen, with a progress line, Back, and a quiet Skip or
  Not now on each, and every few questions shows what an answer did: who are we keeping track of (one baby, twins or
  triplets: a tap goes on), their names (a face made with every letter; for one baby, "A nickname works too" slides out
  from under the field with the first), Meet them (the face, Shuffle and every
  part), when they were born (Today, Yesterday or another day, and "Born early?" for the due date; under it, their age,
  corrected age and the next checkup by age), how they're fed (Nursing, Bottles or Both, which shapes Today's Feed row
  until there's a day of feeds, and Pumping too, which puts Pumping on Today), their sex for the growth charts' curves
  (or Prefer not to say) and their size (at birth for a newborn, otherwise now: a growth entry), whether they're coming
  from another baby app (Yes opens Settings › Your data › From another app, and Welcome goes on after it), then for one
  baby with nothing logged yet where things stand right now: the last feed (Just now, 1 to 3 hours ago or earlier;
  nursing or a bottle, and for a bottle what was in it and how much; a line says what Today will open with. Nursing
  is logged with when alone, shown as "Nursed" and left out of how long feeds last), the last diaper (when, and Pee, Poop, Both or Dry) and whether they're asleep (since when: Today
  shows the sleep running). Then the baby's night (7 PM to 6 AM unless changed: Settings › Baby's night), a feed
  reminder (a sample of the notification, then Yes or No thanks; notifications are asked for on Yes, and a phone that
  won't allow them says so; every 2 to 4 hours, 3 suggested, and a longer gap at night), anything taken every day (a
  name and a time: a daily medicine To do checks off), what else they do most days (Today's Shortcuts; Solids from 4
  months and Potty from a year), what a diaper asks (newborns only), a sleep routine (from 4 months), what the baby
  calls the parent (Mama, Mom, Dada, Dad, Papa or a name: a partner's notes and Who did what say it instead of "Your
  partner") and who's up at night (We take turns turns on partner notes and Who did what; Mostly my partner partner
  notes), the Lock Screen (a running feed's card with the baby's name and next side, or for bottles only the widget;
  Midnight for the baby's night; Bedside), and last sharing with a partner (sign in, then a QR code their camera
  opens, or send the link; a partner's phone gets everything logged on it, babies, size and pediatrician included, on
  its first sync; **Start tracking** goes to Today either way). What's happening right now and a daily medicine are
  logged as Welcome ends, so Today opens with real times. The pediatrician isn't asked: for a week after Welcome,
  Today's To do has **Add the pediatrician** until one is added. The answers are kept as they change, so a phone closed partway through
  comes back to the same question. A phone that already has entries, a baby's details or an account never sees it.
  Such a phone gets **What's new** once instead, on its first Today after the update (never while something runs or
  at Midnight): each baby's face, how they're fed, and, if not sharing yet, sharing by QR code, each a tap past. Afterwards, an empty Today has a one-line hint
  on how to log the first thing.
- **Today** answers three things: how long since the last feed, the last diaper and the last sleep; what to tap now
  (Feed, Diaper and Sleep); and what's coming up. There's no separate strip of figures: each of Feed, Diaper and Sleep
  opens with its last one, drawn as an entry row: its badge (what it was, in its color; outlined while it runs), the
  title with the time since, big, beside it ("1h 32m ago", "48m ago", "2h 43m awake", or "up" in the night), and a
  line under them saying when it was and what. Feed's line is when the last feed or bottle was and what it was ("Left
  then right at 8:49 AM", "90 mL bottle at 8:49 AM"), or, with the feed reminder on, when the next is due; the big
  side tile says which side to start. While a feed runs, the heading says **Feeding**, the time so far, and when it
  began ("Started 10:26 AM"). Diaper's figure counts any change; its line says which and how long since the other
  ("Pee and poop at 9:33 AM", "Pee at 9:33 AM, poop 5h ago"), and while potty training the figure is since the last
  pee ("in the potty", "accident", "diaper"). Sleep's figure is how long the baby has been awake, its line when the
  baby woke and from what ("Woke at 7:28 PM from a 1h 12m nap"); while a sleep runs, the figure is the time asleep so
  far ("42s", then "26m asleep", seconds only in the first minute, as Feed's), with the trash beside it where Feed's
  sits, and the line says when it began and how long the baby was awake before it ("Since 8:56 PM, after 2h 10m
  awake"). The heading keeps its height whether a figure or a button is at its right, so starting or
  ending something moves nothing below. **Sleep** knows whether the
  next sleep is a nap or the night: its big tile is **Start nap** by day, **Bedtime** from 7 PM and **Back to sleep**
  within four hours of a night waking (the same nap-or-night rule History uses; the entry is an ordinary sleep), with
  what's next under it: when a nap is likely ("Likely 1:10–2:05 PM"), from this baby's own wake windows over the last
  week (25th to 75th percentile, once there are four), the usual bedtime ("Usually 8:07 PM"), or how long tonight's
  sleep has gone. Touch and hold it to unfold the time ruler and start it a few minutes back, as Feed's sides do. A running
  sleep lives in the section, as a running feed does: its clock in an outlined tile (with where, "Crib", under it; the heading says when it began) with **Woke up** beside it where Feed has Done (for a few seconds after, it
  says **Keep sleeping**), a trash on the heading (asks, then discards it), and a tap or touch and hold on the clock unfolds (growing out of it, as Feed's halves do) **During this sleep**, when it began, How it's going and
  Where. During this sleep logs a time the baby stirred and was settled back down, once they're down again: tap
  **Resettled**, pick what helped (any of Held, Rocked, Pat or shush, Pacifier, Fed, Moved, On own) and how long it took
  on a ruler ending now (10 minutes to start with), and one tap logs it into the sleep; the clock's line then says so
  ("Since 8:28 PM, bassinet, resettled 10m", "resettled 3×"). Resettles are part of the sleep and don't change how long
  it was (Fed is a note there, not a feed). They show on its row in History, each with its time, what helped and how
  long when the sleep is opened, and in its editor under During this sleep, where one can be added (the sleep's last 10
  minutes, then moved), retimed, changed or removed; the CSV export has a `sleep_resettle` row for each, what helped in
  `activity`. A sleep counts as a nap or night by when it began (in the household's night, 7 PM to 6 AM unless changed in Settings › Baby’s night, which both phones share); its sheet's **Nap or night**
  marks it otherwise, and History's night sleep and naps follow the mark. Just after it ends, the row's clock stops at how long it was ("1:04", "12:11 PM to 12:12 PM") and Woke up becomes Keep sleeping, with a ring that unwinds over 5 minutes (a baby who stirs often settles again). Tapped within half a minute it was a mistake and leaves no trace; later, the time up is kept on the sleep as a resettle ("Resettled 4m"). **Feed** holds both kinds of feeding: nursing, where each feed starts
  on the side the last one finished on, or on the other side when the last feed used only one
  (a big Start button for that side, "Where you left off" or "Only left last time",
  and a smaller ▶ for the other, which asks before starting off-turn; before any timed feed the big button
  reads Start nursing, "Left side to begin", and the other side starts without asking; each side keeps its place, Left
  always left of Right), and a Bottle button whose
  sheet picks breast milk, formula or mixed (both in one bottle) and the amount. The row follows the last 24 hours of feeds: only bottles
  makes **Bottle** the big tap (with the last bottle under it, "Last 120 mL of formula") and a small **Nurse** beside
  it, and Bedside's tap-anywhere logs a bottle; any nursing brings the sides back. With no feeds in the last day it
  goes by what Welcome's "How are you feeding?" got (Nursing drops the Bottle button, which is still in +; Bottles
  is the bottle row; Both the row above). It isn't a setting. While nursing, each side keeps its own clock
  (tap a side to switch, the running side to pause), the heading's figure is how long it has gone so far ("12m so
  far", seconds in the first minute; both sides, paused time left out), and **Done**, the third tile as on the Lock Screen, saves the feed (the trash
  on the heading, or holding Done, discards it). For 8 seconds after Done (as long as every Undo in Sprig) the row stays, the sides stopped, and Done becomes **Keep feeding** (a ring
  unwinding), which takes the Done back and sets the feed going again on the side that was running; then the row goes
  back to Start. Within half an hour it's also on the feed's row in Today so far, by touch and hold. A feed whose
  `nextSide` was picked (on an earlier build) still starts the next one there. Starting and finishing a
  feed move the row on the same belt as Diaper's: the side clocks come in from the left as the Start row
  leaves to the right, and the other way after Done. Bottles count as a
  feed but don't change which breast is next. A bottle can be logged afterwards or timed with the
  bottle timer. A timed bottle shows its use-by under the clock ("Use by 3:10 PM, 48m left", then "Past use by"),
  counted from the start of the feed by the CDC's limits: formula (and a mixed bottle) within 1 hour, breast milk within 2 hours once
  warmed or at room temperature (`src/data/milk.ts` cites the pages). Every phone in the household reminds at the
  use-by while the bottle is still running, with no switch to turn on; the first bottle timer asks to allow
  notifications. **Diaper** (headed **Diaper and potty** while potty training) is a row of what you did:
  a diaper change, a sit on the potty, or (while training) an accident, each in its own place, with the one
  done last big and solid with when it was. Tap one and the same row becomes what happened: Pee and Poop big
  in their colors, then Both, and Dry for a diaper or Nothing for the potty (an accident is pee, poop or
  both). Tapping one logs it now, and the row turns back; the trash on the heading (the same as Feed's and Sleep's) goes back without logging.
  A parent who turns on **Diaper details** (Settings, per phone, off by default: pee amount, poop
  amount, poop color, each its own switch) gets one more step after a diaper's Pee, Poop or Both: the diaper
  is already logged, and the row becomes a lane per detail (Small, Medium, Large in pee's or poop's color;
  the six poop colors as dots), all on one screen, headed "Saved. Size and color?". Each pick fills in the
  entry; picking everything, Done, or 8 seconds without a pick (a ring in Done unwinds as they pass) turns the
  row back, and Undo takes the diaper back out. A sit on the potty, an accident and the widgets never ask.
  A diaper's sheet has **Blowout or leak** (not for a dry one), shown on its row and in the CSV `leak`.
  For half a minute after, Edit on the heading opens the entry for the time, amounts, poop color and
  consistency (red, white or black show a note to call the pediatrician), or to delete it. The tiles move as
  one belt: they never stretch, fade or turn, and the row is always full. Potty training starts with the
  first sit on the potty (the small Potty tile is always there) and ends 30 days after the last; there's no
  switch. While training, Diaper's heading figure is **since pee** (in the potty, an accident or a
  diaper: when to offer the potty next) instead of since diaper.
  **To do** holds the day's jobs, each with its one action, checked off once done: each medicine on
  a schedule, each given as needed lately with the hours between doses set, and the household's
  one-off reminders (Done); it's hidden when there's nothing on it. A medicine on a schedule shows
  its next dose from 2 hours before it's due ("Due at 8:00 PM, day 3 of 10"), "Due now" at its
  time and "Due 20m ago" once it's late, then checks off with the next time ("Given at 8:05 PM,
  next 8:00 AM"). A dose given early or late counts for the due time it's nearest. A medicine given about once a day (20 h or more apart) reads by
  the day: checked off with the time it was given until midnight, then "Not yet today" with Gave it
  through the next day. Gave it logs the dose at once, with Undo for 8 seconds (its ring unwinding); touch and hold
  for another time or dose. A shorter gap reads by the clock:
  checked off until the next dose is allowed ("again after 2:40 PM"), then "Okay to give now".
  A dose logged on either phone checks it off, so nobody gives it twice. With a birth date set, the
  next **well-child checkup** shows too, at the AAP's visit ages (3–5 days, then 1, 2, 4, 6, 9, 12, 15,
  18, 24 and 30 months; `src/data/wellVisits.ts`): from a week before the age ("2-month checkup,
  Around Dec 31, by age") until a well visit is logged, the next visit's window opens or four weeks
  pass. **Log visit** opens Growth with **Well visit** on (it's on by default while a checkup is due,
  and a visit can be logged with nothing measured); its measurements feed Growth as any others do.
  The schedule isn't stored: a growth entry marked `wellVisit` (CSV `well_visit`) in a visit's window takes care of it,
  so both phones agree. What's still to do comes
  first; tap something checked off to see the dose. Sleep starts
  from its section, the + sheet or a shortcut (its timer keeps running with the app closed). A running
  tummy-time timer moves to the top of Today as an ink card with its clock and Stop (a sleep runs in Sleep), and so
  does pumping, started with **Start pumping timer** in the pumping sheet: its card says "Pumping since" and **Done**
  opens the sheet to put in how much. On iPhone it's on the Lock Screen and in the Dynamic Island too, counting up, and
  its Done opens the same sheet.
  Touch and hold the card to change when it started (the time ruler, up to an hour back): it unfolds in place, while
  Stop rolls to Done, which folds it back. Tapping Stop saves it at once; the card stays a moment, saying how long it
  was, then folds away. Starting something the baby is awake for (a feed or bottle, a
  diaper or the potty from Today or a widget, tummy time) ends a running sleep then; Sleep's row shows how long it
  was with Keep sleeping for 5 minutes, which sets the sleep going again. Entries saved from an editor, pumping,
  medicine and the rest leave it running. A start more than an hour back, or a note, goes in the editor
  once it has ended (tap its row). A sleep stopped by mistake goes on again: touch and hold its row in Today so far
  (or open the row and tap Keep sleeping) and it's running in Sleep again, from when it started, so the time
  since it was stopped counts as asleep; Sleep's heading shows Undo for 8 seconds (its ring unwinding), which ends it where it had. Only the latest
  sleep can. Anything logged since stays (a feed started while the baby slept on, say). It's the same sleep, so the
  partner's phone sees it running too. **Today so far**
  counts feeds, pee, poop (in a diaper or the potty) and sleep since midnight, and while potty training
  (or on a day with a potty entry) the trips that came to something in the potty and the accidents; it
  lists the latest three entries, each with its time and how long ago it was ("8:46 PM" over "10m ago"), with the whole day one tap away in History. Each count tile opens what it counted (a chevron after its label says so): today's feeds, pee, poop, sleep, trips in the potty or accidents, newest first, counted by the same rule as the tile so the figures always match (a pee-and-poop diaper is in both Pee and Poop; Sleep lists every sleep that touched today, and says when last night's counts only from midnight). Tap a row to open it in full. A potty pee or poop counts
  for "since pee" and "since poop".
  **While you were away**: opening the app after 3 hours or more out of it (on this phone), a system sheet rises over
  Today with what was logged meanwhile, usually by a partner: the feeds with the last one's time and the side it
  ended on, the diapers (and potty trips) with how many had pee and poop, and the sleep with when the baby woke
  (or "Asleep since"). It shows only when one of those was logged, and only on Today; Got it, a tap outside it or a
  swipe down puts it away. When the app was last open is kept on the phone, not in the shared log.
- **The + sheet** logs everything else in one tap, as the same tiles as Shortcuts, two to a row: tummy time and sleep start their timer now;
  pumping, bath, solids (foods, how much, how it went, a possible allergic reaction), potty (pee or
  poop, in the potty or an accident), medicine, temperature (with a fever flag at 100.4 °F / 38 °C),
  growth and vaccine open their sheet at now, each tile showing when it was last logged. **Symptom** notes something
  noticed (spit-up, vomiting, a cough, a stuffy nose, a rash, teething), with a note; it's under History's Health, CSV
  type `symptom`. **Something else** is for
  anything Sprig has no place for (nails, sunscreen, reading): its sheet asks what it was, with the names used
  before to pick. Each name used is a tile of its own just before it ("Nails, 3d ago"), so it can go on Shortcuts
  like any kind; its tile opens the sheet with the name filled in. Ink, under History's Care; CSV type `other`, the
  name in `activity`. **Ask the doctor** notes something
  to ask at the next visit: its sheet has a field for a new one, then what's still to ask (oldest first, each with
  a round mark to tick it asked) and the last few asked, struck through with the day; tap one to change its wording, unmark it or delete
  it. Its line in the sheet says how many are still to ask. Questions are entries of the baby, so they sync, back up and
  export (CSV `question`, `asked_at`), and show in History under Health. **Freezer stash**,
  under the kinds, opens the bags of pumped milk. **Add something
  from earlier** adds any kind, a past feed or diaper too, at an earlier time.
- **Freezer stash** (from the + sheet) is the household's bags of pumped breast milk, in the shared log (the
  `milkBags` table): each with its amount and the day it was pumped, oldest first, the oldest marked **Use next**.
  A bag goes in from the pumping sheet (**Into the freezer**, once per pump entry, with the total pumped) or by
  hand (**Add bag**). Tap a bag to open it: **Used it** or **Threw it out** at the top, and its amount and date to change; the last five taken
  out are listed under it, to put one back. A bag over 6 months old says "best used soon" and one over 12 months
  "past the CDC's limit" (the CDC's freezer times, cited in `src/data/milk.ts`). Bags are in the CSV export
  (`freezer_bag` rows) and the Sprig file.
- **Shortcuts**: a section on Today under Sleep, two tiles to a row, always there. With none yet it's one dashed
  **Add shortcut** tile. **Edit**, or holding anywhere on the section, opens it for editing: the tiles can be
  dragged into another order and removed with their ×, and everything that isn't on Today yet unfolds under them as
  chips, one tap each to add (a light tap, and it joins the tiles). **Done** folds the list away. Holding a tile in
  the + sheet adds it too (or takes it off again): its line says "On Shortcuts" for a moment, and a pin marks the
  ones on Today. A tile is one tap: a timer starts (and a running one stops); a bath or something else with its name is
  logged at once, its line saying "Logged" with **Undo** for 8 seconds; a temperature, pumping and (with a
  medicine in use) a medicine unfold their few fields under the tiles, set to the last ones logged (the temperature
  with − and +, Left and Right for pumping, each medicine in use with its dose as a button), so one more tap logs it,
  and **More** opens the whole sheet; anything else opens its sheet at now. Each phone keeps its own shortcuts, in its settings, not the log.
- **Tap an entry** in Today so far or History and the row opens in place to the whole entry: how it sits among
  the others, its last seven days against the days before, then its own fields (the editor, inline), each change
  kept as it's made (typed text once the typing stops), so the week's bars move as the entry does. Its note and
  Delete (it asks first) are there too. Tap it again, or another, and it folds back up. This is the one way into an
  entry; a running timer's row goes to Today, and a question to the doctor opens in full.
- **Touch and hold a Feed or Diaper tile** and, like a drop, it stretches down and spreads into a panel under
  the row, one shape in the tile's own fill, while its glyph rolls to a chevron pointing up. A tap on it (or on any
  tile in the row) only folds the panel away; the panel's own button (Start left at 3:39 PM, Log pee at 1:20 PM) is
  what does anything, and a running side's changes are already saved.
  Nothing moves until the hold lands, so a tap is only a tap. While feeding, each side is about its own start:
  - the side that began the feed: when the feed started, on the ruler;
  - a side switched to later: when it was switched to. Moving it back takes those minutes from the side
    before (never leaving it under a minute), so the two still meet;
  - a side that hasn't had a turn: switch to it a little earlier ("Switch to left at 1:46 PM").

  All of it saves as it's changed. The bottle being timed: when it started. At rest: start that side a little
  earlier, with a button that says the time ("Start right at 1:46 PM"), without the off-turn question. A
  Diaper result (Pee, Poop, Both, Dry or Nothing) logs it a little earlier: "Log pee at 1:20 PM".

- **Taught once.** After a diaper's time is moved back in its editor (or a recent feed's start), the section's
  status line says once, the next time Today shows, "Next time, hold Pee or Poop to log it earlier" (or "hold
  a side to start it earlier"). It never shows again on that phone.
- **The time ruler** reads like a timeline: earlier to the left, the start as it was (or now) at the right
  end. Drag the marker left to go back; the stretch it adds is filled in. A tick a minute, taller every 5 with
  a firmer click, the time under every half hour. VoiceOver and TalkBack step it a minute at a time.
- **Choices** in the editors (where a sleep was, how it went, and the like) are separate chips that wrap, the
  picked one solid ink; tapping the picked one again clears it where it's optional.
- **More than one baby**: Baby › Babies adds another baby, with a log of its own. Today's title
  then switches between them (each phone picks which it shows); widgets, reminders, exports and
  reports follow the baby shown.
- **Twins and triplets**: Welcome asks One baby / Twins / Triplets; twins share a birth date (and a due date, if
  early) and each has a name and sex. Babies born the same day show **together** on Today (the pill says "Ava & Ben";
  its menu also has Only Ava and Only Ben): a since feed and since diaper row each, with their next side; **Start
  both**, each on their own next side (never both on one breast), or a tile to start one; while feeding, a tile each
  with their clock (tap pauses that baby; hold turns it to their other side and "Done for Ben"), Swap sides, Pause
  both and one Done; a diaper row each (Pee, Poop, Pee + poop) with "Pee for Ben, Undo"; each twin's running sleep;
  and Today so far for each (never added together). The + sheet says who it logs for. Each baby has a **mark**, their
  face, beside their name.
- **Baby faces**: every baby gets a flat, drawn face (Soft classic). On Welcome it's made as the name is typed, a
  new face with every letter (a random number picked once per baby plus the name, so Backspace brings the last one
  back and no two Olives look alike), and its eyes read along with the letters, there and where the name is typed on
  Baby; **Shuffle** rolls again and **Customize** unfolds the parts in place: skin,
  hair and its color, eyes and brows, mouth, nose and cheeks, a hat, bonnet, bow or flowers, neckline and outfit
  color, and one of 16 soft background colors. Each part has back and next buttons to flip through it one tap at a
  time while watching the face, as well as its row of choices. Twins each have a face beside their name; a tap
  unfolds theirs, and twins keep backgrounds of different color families. The current baby's face is Today's menu
  button (with a small menu badge) and heads the menu, where a tap opens Baby. Parts picked by hand stay through Shuffle. Baby's card changes it later (Shuffle there keeps the
  skin and hair color). The parts are saved (`babies.face`, the first baby's `babyFace`), never a seed, so a later
  build never redraws a baby; a baby from before faces shows one made from their id until a parent changes it, and
  an older build shows their initial on their color.
- **Timers left running**: a feed, bottle, tummy time or sleep timer that's gone on much longer than usual (90, 45
  and 30 minutes, 14 hours) gets a question on Today: Still going (asks again in half an hour) or It ended…, which
  stops it at the time picked. Nothing changes until answered.
- **Menu**: the button at Today's top left slides a menu in from the left, in three groups split by hairlines:
  History and Baby; Medicines, Doctor, Reminders and, once the household has a bag, Freezer; and Bedside. Settings
  is at the foot. Tap outside it, swipe it left or press Back to close.
- **Bedside** (in the menu): one dark screen for feeding in the night, always in Midnight whatever
  Appearance says, with no status bar, and the phone kept awake while it's open. Between feeds it shows the
  time since the last feed, large, and the side up next (a bottle counts as a feed but doesn't change the
  side); a tap anywhere starts that side. While a feed runs it shows its clock and side, with Switch to the
  other side (or Resume, if paused) and Done; a bottle timer shows its clock, and Done opens its sheet.
  Starting and finishing are the same as on Today, so the widgets, the Live Activity and Android's feed
  notification follow. Close at the top right, swiping back or Back leaves it.
- **History**: everything logged, looked back on, by Day or by Range (with arrows, and Today or Now to
  come back). A **day** is a plain list of what was logged, with nothing to measure against: a line of counts
  (feeds, diapers, asleep), then the **note for the day** (a wash block reading "Add a note for the day" until there is one,
  then holding it: a tap turns the block into a field of the same shape, kept as it's typed; one note per baby and day, shared, in the `dayNotes` table, and in the
  CSV as a `day_note` row), then every entry in order on one rail, each
  with its time, its icon and what it was; a sleep says when it ended, and a feed how long after the
  last one it came (not past 6 hours, which more likely means one wasn't logged). Where nothing was logged for half an hour or more, a rail runs down between the two badges with how long it was ("2h 10m later"), and something that lasted (a sleep, a feed, tummy time) has its badge drawn as a pill from its start to its end, with the end time at its foot once it's long enough. Both are on one scale, so an hour of gap and an hour of sleep are the same length (48 pt an hour, up to 8 hours; only something under 45 minutes is drawn longer, as a round badge), so a busy morning and a long quiet night look different before any time is read. There are no headings for the parts of the day: one rail runs down the badges like a day in a calendar, and the whole hours a long pill or a quiet stretch runs through are marked beside it at their place ("3 AM"), where one fits. A sleep from the
  night before opens the night. Tap an entry to open it in place. Under a day, **adding what was missed**: the + at the
  top right (like Today's) unfolds into Sleep, Feed, Bottle and Diaper, to carry onto the list. The rows part where it would land,
  with the time it would get, and stepping to the next slot ticks; let go and it glides into the gap (a tap on a chip
  puts it in at now, or noon on a past day). It stays in the list as a card, not yet saved, in the color its row will
  have (a diaper the color of what was in it), unfolded to its time on a ruler. A sleep has both its ends on it: drag
  Fell asleep or Woke up, or the bar between them to move the whole sleep. A feed, bottle or diaper has its one time,
  and under the ruler a feed has which side it started on (pine left, amber right) and each side's minutes (12 each
  to begin with; a side at none wasn't fed on), a bottle what was in it and how much (like the last bottle, in 10 mL
  or half-ounce steps), a diaper pee, poop, pee + poop or dry. A quick drag moves 15 minutes at a time, an ordinary
  one 5, and slowing right down gives single minutes (a firm tap says so, and the pill over the handle reads 1 min).
  Arrows step a time by 5 minutes (also the way in for VoiceOver); 5 minutes is the shortest sleep, and nothing goes
  past now. Then Save or Discard; colors, notes and the rest are in the row once it's saved. While one is being set, iOS's swipe back works only from the edge. When it's past 9 AM, something was
  logged overnight and no sleep covers it, a card at the top says no sleep was logged last night and offers the
  baby's usual night (the middle of the last two weeks' nights, from three of them) to put in and adjust. A **range** is the last 7, 14 or 30 days, everything since birth (from
  the first feed, diaper or sleep when logging began later), or two dates picked on a calendar (the
  calendar button pinned at the end of the presets, solid while picked dates show: tap the first day, then the last; a dot under a day means something was logged that day, and the picked range says how many of its days have nothing logged). This phone remembers the choice; the arrows step back a
  whole range at a time. A range is compared with the same number of days before it (**Against the 14 days before**: feeds,
  between feeds, the usual longest sleep a night and asleep, a day on average, each change said in words, "About the same"
  under a minute) only when those days were all logged (they start after the day logging began): days not logged would
  read as a baby who fed or slept less. A range has
  everything on one page, with no separate charts screen. It opens on Today's sections as count tiles, each a day's average
  over the days so far: **Feed** (feeds, left and right nursing time with each side's share, the
  gap between feeds (split by day and night), how long a nursing feed lasts, the longest stretch and when it began,
  night feeds, and bottles, volume in bottles, pumped, solids and foods
  when there were any), **Diaper** (pee and poop, counted wherever they happened as on Today, diapers, the longest without
  poop, and, headed **Diaper and potty** while there's potty training, sits that came to something in the
  potty and accidents), **Sleep** (asleep, split into night sleep and naps, the longest sleep and when it began, time awake between naps
  (wake windows, by day) with the longest, and naps), and **Care** (tummy time,
  baths) and **Health** when there were any. Under a day's average, a tile gives its spread: the fewest and the most on a whole day with that thing
  logged ("8 to 10"), once there are three. Each section has small charts by day (by week past 60 days, as a day's average) (feeds, by
  the side they started on and bottles; nursing time by
  side, bottle volume, pumped, pee and poop, in the potty and accidents, night sleep and naps, tummy time), each naming its
  busiest day, the days named under the bars (today in ink) and, where a tile gives the figure, a dashed line at
  that average (past two weeks, Feeds and Sleep draw a solid line instead: the average of the seven whole days up to each);
  tap a day's bar to open that day. Health's **See all** lists its entries. Feed and Sleep also show how their figures
  spread, not only their averages: histograms of the time between feeds, day and night apart on one scale, each with
  its usual gap (dashed) and middle half (a band); **Next feed came within, by day**, a CDF ("9 in 10 within 3h 5m")
  beside the days before when they were all logged; each sleep by how long it lasted, night under naps; **Longest
  sleep a night, at least** (the share of nights whose longest sleep went at least so long, "half the nights past …");
  and, for four whole weeks or more, the gaps between feeds week by week as a ribbon (usual and middle half) and each
  night's longest sleep week by week as box plots. A chart needs eight values (five nights) before it draws, and
  a week still going isn't one of its weeks.
  **Day by day** (up to a month) draws each day as a row from noon to noon, so its night sits whole: asleep in dusk,
  feeds as ticks by the side they began on; tap a row to open its day. **Asleep, hour by hour** (four weeks or more)
  is a heatmap, a week to a row, of how often asleep at each hour on the days with sleep logged.
  **A range** is added up rather than
  drawn day by day. **A typical day** lays all its days over one: how often the baby was asleep at
  each time of day (taller where asleep on more of the days, counting only days with sleep logged and
  only times that have come), with the usual wake-up and bedtime marked, and feeds by the hour they
  start, a day on average, by side. **The nights** chart each evening (7 pm to 6 am): bedtime (when the night's sleep
  began, not an evening catnap: one marked a nap, or under an hour with a longer sleep after it),
  longest sleep and night feeds, each with its scale, broken where a night has nothing logged and
  empty until a night is over; tap a night to open its day. **Who did what** (off unless turned on in Settings ›
  Sharing) counts the range's night feeds (starting 7 pm to 6 am, bottles included) and diaper changes by who logged
  them: You, Partner, each caregiver by name, and Not recorded for entries from before sharing or from a phone that
  wasn't signed in. Plain counts, no chart.
- **Entry details** (a running timer, a question, Health's list): an entry in full (sides and times, poop color and consistency,
  bottle contents and amount), how it sits among the others (the feeds or diapers around it), and
  the last seven days of the same thing against the days before. Add a note in place, step to the
  previous or next entry, or edit (Cancel and Save come back to it) and delete.
- **Baby**: one page about the baby (the menu's Baby, or the baby's face atop the menu). It opens on their card: their
  face, big, with their name typed straight onto the page, their age and birthday under it (a tap unfolds
  **Birth**: birth date, due date, sex), then Shuffle and Customize. Each section below is short, its latest few things,
  with **See all** unfolding the rest in place; the order is First weeks, Growth, Milestones, Vaccines, Foods, Guides
  (Sleep plan, A newborn's day), Babies. For a baby born early with a **due date** (Birth, under
  Born, which says how the birth fell against it, "1 week early" or "6 days late"; it may be up to 6 weeks before the
  birth, for a baby born late, who has no corrected age), the corrected age shows under the real one ("10 weeks old", "6 weeks corrected", counted from the due date in
  the same steps), and the doctor report says it beside the birth date: only the number, no advice. Before the due date
  it says "Due in 3 weeks"; from two years corrected on, nothing. **Growth** shows the latest weight, length and head as three tiles with their percentiles;
  a tap unfolds that one's chart under the row, and See all the measurements. The charts show weight, length and
  head over time (in US units a weight goes in as pounds and ounces, or as pounds with a decimal, as a home scale
  shows it: the ounces box steps aside and the row says what it comes to, "That's 12 lb 6 oz"; pounds and ounces read
  back as decimal pounds, "That's 8.13 lb", and until either is typed the row says "Or decimal pounds: 8.4"); with a birth date and sex (Birth), each chart shades the WHO Child
  Growth Standards bands (15th–85th, 3rd–97th, birth to 24 months). Drag along a chart to read an earlier measurement: its heading shows the one nearest the finger (a measurement, never a value between two), with its change since the one before and its percentile, and goes back to the latest when the finger lifts. The tables are generated from
  the CDC's copies (`apps/mobile/scripts/generate_growth_standards.py`). **First weeks**, through day
  21 of life (day 1 is the birth date), lists each day newest first: feeds (nursing and bottles), wet
  diapers, and the day's weight as a change from birth weight (the first weight logged on the birth
  date) in percent. Numbers only, no norms; a day with no feeds or no diapers logged shows a dash, not
  a zero, and today says "so far" (`src/data/firstWeeks.ts`). **Rhythm** opens a
  newborn's day and night rhythm (feeds, diapers, tummy time and naps every three hours from 7 am,
  cluster feeding from 7 pm, bed around 10:30 pm, one night feed) on the timeline's clock, a
  general guide to look at, not a plan to follow; with a bedtime in the sleep plan, the whole rhythm
  moves to it. **Sleep plan** lays out a day from the parent's wake-up, bedtime and nap targets,
  any left open filled in from the baby's own last week of sleep, with even wake windows (no age
  norms, no method). **Foods** (heading: how many foods, how many allergens) lists the three foods first given most
  recently; See all, every food and which of the FDA's nine major
  allergens have come up, matched by food name. **Milestones** is the CDC's "Learn the Signs. Act
  Early." checklist word for word (`src/data/cdcMilestones.ts`, which records the source and when it
  was checked), folded to the next three to watch for at the age the baby is working toward; See all
  unfolds it one age at a time from 2 months to 5 years. Tap a milestone to tick it off today; tap a ticked one to change the date or untick it.
  Ticks are the household's (the `milestones` table, a row per tick: which milestone, when it was
  seen, which baby), so both phones see them; they go on the doctor report, the CSV and the backup.
  No judgments: only the CDC's own words, and nothing about what's missing. **Vaccines** lists the two
  latest, See all every vaccine recorded, newest first (name as the record card says it, the day given, the lot number and a
  note, both optional), with **Add** on its heading; the + sheet adds one too. A plain record: Sprig keeps no
  schedule and says nothing about what's due. Vaccines are entries of the baby (History's Health; CSV
  `vaccine`, `lot`). At the foot, **Babies**, the
  household's babies as a row of faces (the one shown is ringed; tap one and the page becomes theirs, **Add** unfolds
  a name field, **Remove** is under the row on that baby's page).
- **Reminders** (in the menu): the household's **one-off reminders** (what for, and when): set
  on either phone, they're in the shared log (the `reminders` table), show under Today's To do from 12 h before
  until an hour after, with **Done** to clear them everywhere, and go off on every phone that has them on in
  Notifications (on at first).
- **Notifications** (Settings): everything that can buzz this phone or sit on its Lock Screen, each kind a switch with
  its timing unfolding under it while it's on, and **Coming up on this phone**, the next ones. If the phone has
  notifications for Sprig turned off, the page says so first and opens the phone's settings. All are each phone's own.
  - **On the Lock Screen**: **Running timers** (on at first; Next feed shows under it while it's on) shows what's running as a Live Activity on iPhone and an
    ongoing notification on Android: a feed (its own, with side buttons), pumping, a timed bottle (with its good-until
    time; Done opens it in the app for the amount), a sleep (Woke up) and tummy time (Stop). iPhone shows the feed,
    pumping and one other at once; Android one, in that order. **Next feed** (off at first): between feeds, how long
    since the last one counting up, when the next is due, and Start for the side up next (none for a bottle-fed baby).
  - **Feed due** (off): some time after the last feed started (every 2 to 4 h), with an optional heads-up 15 min to
    1 h before it and the due time under Today's Feed ("Due by 3:40 PM"), with its own gap at night (the household's
    night hours; the same, or 3 to 5 h).
  - **Time to pump** (off): some time after the last pumping session started. **Freezer bag past its best** (off): the
    morning before a frozen bag reaches 6 months.
  - **Medicine** (off): each dose due of a medicine on a schedule, and the next allowed dose of one given as needed
    (each medicine listed there opens it; the same switch is on the Medicines page); **Last day of a course** (off),
    the morning of a course's last day.
  - **Wind-down** (off): before the next nap and the plan's bedtime.
  - **Timer left running** (on): a feed running an hour (15 min paused), a nap 3 h, a night's sleep 13 h, tummy time
    30 min or pumping 45 min, so a forgotten timer doesn't spoil the record.
  - **When your partner logs** (off; only while sharing): a feed, a sleep (and the baby waking), medicine or a diaper
    the other parent logged, each kind its own switch. Shown when the household's wake reaches this phone
    (`src/notifications/partner.ts`), so on iPhone it's as prompt as iOS lets silent pushes be.
  - **Reminders** (on): the household's one-off reminders (above).

  Local notifications worked out again after every change to the log (`src/reminders/`), so a partner's logging moves
  them too. On Android each kind has its own channel, so the phone's settings can quiet one and keep the rest. A
  bottle being fed past its use-by always reminds, with no switch.

- **Doctor** (in the menu): what a checkup needs in one place. **Pediatrician** is the household's doctor as a contact card:
  the doctor and the practice by a stethoscope badge, **Call** (the office, or the after-hours line when that's the
  only number) and **Directions** (the address in Maps), then a row for each detail that's set: Office and After hours
  dial, Address opens Maps, Website opens, Notes (a patient number, the insurance) can be copied. Add or Edit on the
  heading opens a sheet with every field, and Delete pediatrician there clears them. They're store values both phones
  share and the Sprig file keeps. **Next checkup** is the next well-child checkup by
  age (the one To do shows, even if it's late, else the next not yet logged), with **Log the visit** (growth, marked
  as the well visit). **To ask** lists the questions still to ask, each with a round mark to tick it asked, and the last three asked;
  **Add** opens Ask the doctor. **Report** is the doctor report, below.
- **Doctor report**: Doctor › Report shares a PDF of the last 7 to 90 days:
  questions still to ask the doctor (whenever they were noted) and those asked in the period, feeds, diapers,
  sleep, growth with percentiles (well visits marked), the next checkup by age (the one To do shows, even if it's late), the first weeks by day of life
  (under about three weeks old, as on Baby), temperatures, medicine, every milestone ticked so far (with its
  date and checklist age), every vaccine recorded so far (with its day and lot number), notes and a line a day.
  Averages are over the days with that thing logged, and say how many.
- **Export and import**: Settings › Your data › Export shares the baby shown as a CSV file
  for a spreadsheet, or **Everything as a Sprig file** (`sprig-backup-<date>.jsonl`, JSON Lines: every entry of
  every baby, deleted ones included, milestone ticks, the freezer stash and the baby's profile), which you keep in iCloud Drive, Drive or your
  email so a lost phone doesn't lose anything. **Your data › Import › From a Sprig file** adds what this phone is missing and never
  changes or removes a row that's already here (format and rules: `packages/shared/src/backup.ts`).
  **Import › From another app** lists the apps Sprig can read an export from (Huckleberry for now); each picks a
  file and opens its preview. **Huckleberry** reads Huckleberry's CSV export (`packages/shared/src/huckleberry.ts`) and first
  shows what it would add: counts per kind, the dates it covers, one entry of each kind as History will show it,
  and what's left out and why. Nothing is written until **Import**. Breast feeds get each side's minutes, laid end
  to end in the order the export lists them (it doesn't say which came first); bottles, diapers (kind, sizes,
  color, consistency), pumping per side, baths, tummy time, sleep and weights come across too, amounts in mL and
  kg (Huckleberry's "7.44lbs.oz" is 7 lb 4.4 oz), times read as the phone's local time. A detail Sprig has no
  place for goes in the note; "Logged By" becomes who logged it. A row that would start a timer (a bottle with
  no amount, sleep or tummy time with no length), or a type Sprig doesn't read yet, is left out and counted. Each
  entry's id comes from its row, and an entry of the same kind in the same minute counts as already here, so
  importing the same file twice adds nothing the second time.
- **Medicines** (in the menu) are the household's, in the shared log (the `medicines` table):
  a name, the usual dose, and when it's given, set once for each baby: **as needed**, with the least
  hours between doses, or **on a schedule**, at times of day (8 AM and 8 PM), ongoing or for a
  number of days from the day it's set up ("day 3 of 10"; a course that has run its days moves to
  Finished). The medicine sheet lists them under Give now, one tap to log a dose (it asks first if
  the next dose isn't allowed yet, or if the dose now due was already given); a new name can be added to the list from the same sheet. Finished with it takes one off the
  list and keeps its doses in History. This phone's medicine reminder (one switch for every medicine, the same as
  Settings › Notifications › Medicine) is on the Medicines page under the list, and the medicine sheet offers it when a medicine is
  given times or hours between doses while it's off; turning it on asks for notifications first. Doses are matched to a medicine by name, so renaming one
  leaves earlier doses under the old name. Each phone's hours between doses from before moved here
  at the first launch.
- **Settings**: the baby first (their face, name and age, and whether they're shared; it opens Baby), then a few
  rows on soft panels, with space between panels and no headings: **Appearance**, **Units and time**, and **Siri**
  (iPhone, what to say) or **Add widget** (Android); **Baby’s night**, **Notifications** and **Diaper details**;
  **Sharing** (with Caregivers, Assistants and Who did what inside it) and **Your data** (export and import); then
  Send feedback and About. Each row says what it is set to and opens a page of its own; a page's choices are rows
  with the choice under the title, and a tap opens a menu right at the row. Settings pages are the one place rows
  sit on panels (the ui skill §3). What's about the baby is in the menu. About has the version, that Sprig isn't medical advice, the
  credits, and links to the privacy policy and support pages once the website's address is set
  (`expo.extra.siteUrl`). **Send feedback**, above About, opens an email to support@sprigbaby.app with Sprig's version
  and build, the phone and its system, and whether it shares, under a line for the parent's own words; with no mail app
  it says where to write and what to include.
- **When something breaks**: if a screen throws while drawing, Sprig shows **Something went wrong** instead of a blank
  screen. It says that what was logged is still on the phone and offers **Try again** (back to Today), **Save a copy
  of everything** (the Sprig file, as Export makes it) and **Email us what happened** (the feedback email, with the
  error). Debug builds show it with `sprig://dev?do=crash`.
- **Typing a time**: on iPhone, an entry's time wheel has **Or type it** above it, a number-pad field ("745" is 7:45,
  the nearest AM or PM, today or yesterday, that the entry can have). A nursing feed's sheet also takes **Amount
  taken**, for a weighed feed (shown on its row as "Took 70 mL" and in the CSV `amount_ml`).
- **Units**: Settings › Units and time. **Measurements**: Automatic (from the region, and the row says which),
  US or Metric; temperature goes with it. **Bottles**: the same as measurements, oz or mL, so bottles can be in mL
  while weights stay in pounds. Times follow the phone's own 12- or 24-hour switch: Today, History, the editor, the
  charts' hour labels and the widgets all do.
- **Hello**: the first time Today shows in a new part of the day (morning, afternoon, evening, or the baby's night),
  its title rolls through two sleepy working words in grey ("Yawning…", "Stretching…"), lands on a greeting ("Good
  morning, Mia", "Hey there", "Night shift"), and rolls back to Today after a few seconds. A small sky in front of
  the title acts it out (the sun rising, turning out its rays, setting; the moon and its star) and stays beside
  Today. The words go round in turn with each greeting, so it is never the same twice running, and the longest that fits beside the buttons is used. On a day worth a
  word, a line under the title says so all day: a week birthday up to 12 weeks, a month birthday up to two years,
  100 days, a birthday ("Happy birthday, Mia"), the day they were born. At Midnight there are no working words and
  nothing travels; under Reduce Motion the words change in place (`src/data/greeting.ts`, `src/features/today/Greeting.tsx`, `Sky.tsx`).
- **Time zones**: every time is kept as the moment it happened, so durations, "2h 10m ago", timers, the gaps between
  feeds and medicine spacing stay true anywhere. Each new entry also keeps the time zone it was logged in, and shows
  as the clock read there: last night's 2:24 AM feed in New York is still 2:24 AM on Dec 20 after landing in Los
  Angeles. An entry from another clock has that clock's short name under its time (EST); History puts a line where the
  clocks changed ("Now on Los Angeles time. Clocks went back 3 hours.") and calls the day a "27-hour day", so its
  totals aren't read as an ordinary day's. The rhythm, trends and usual bedtime count by each entry's own clock, so
  after a flight the plan keeps the baby's hours. Today says once, under its title, after the phone lands in a new zone, "You're on
  Los Angeles time now, 3 hours behind home" (Got it); when parents are apart, the phone at home says the baby's
  clock ("Mia's on London time, 8:40 AM there"). **Home time zone** (Settings › Units and time) is where the
  phone first ran this; away from home it offers "Make … home" after a move. Entries saved before zones were kept read in
  home time. The editor picks an entry's times on its own clock. Export writes each time with its own offset and a
  `zone` column (empty for an entry saved before zones were kept). Widgets show the phone's own clock.
- **Appearance**: Settings › Appearance, System (follows the phone), Light, Dark or Midnight, each a little
  picture of the screen in its colors, on each phone.
- **Midnight**: for a dark nursery at night. A black background (OLED pixels off), warm parchment text
  at about half the light of white and with much less blue, and every woodland color dimmed and warmed
  but still itself. Solid buttons become strong tints, so no block of color lights the room; text is one
  weight heavier and glyph lines stay whole, since thin strokes fade first when dim; nothing pulses.
  Menus, alerts and the keyboard go dark with it. It comes on by itself in the baby's night (Settings › Baby’s night, 7 PM
  to 6 AM unless changed; Appearance's Midnight during the night turns it off), unless Appearance is Light; or all day
  when chosen. The home screen widgets switch with it (the iPhone's within a minute, Android's within
  half an hour when the app is closed), and so does the Live Activity at its next update. Lock Screen
  widgets are drawn by iOS in its own tint, so they stay as they are.
- **Sharing** (optional): Settings › Sharing says how it works in three steps, then signs in with Apple or
  Google. **Start sharing** makes a household and goes straight on to the invite: a QR code of the join link
  (`sprigbaby.app/join/ABC-234`), shown at once for a partner next to you, the short code under it, and **Send
  link**, which shares the link with the code beside it. Opening the link, or scanning the QR code with the phone's
  camera (or Welcome's **Join my partner**) lands on the join step, the code already filled in after sign-in. The join
  step also has **Scan QR code**: the camera unfolds in place and the first invite it sees joins. Both phones log offline and sync when they can. When a shared baby has been out of step for
  over five minutes, Today says so under the clocks ("Not synced since 9:40"); Sharing shows the last sync.
  **Delete account** leaves the household (deleting it with its shared entries if no one else is in it), forgets
  the user on the server and signs out; everything stays on the phone. An Apple account confirms with Apple once more,
  so the server can revoke Sign in with Apple. A phone that's signed in records who logged each new entry (the
  account, in `loggedBy`), widget taps included; an edit never changes it, and entries from before, or from a
  phone that isn't signed in, stay unattributed.
- **A caregiver's page** (`sprigbaby.app/c/<token>`), for someone with a caregiver link and no app or account:
  the baby's name, a since strip (since feed, since diaper), **Bottle** (a bottle now: an amount in oz or
  mL by the browser's language, or no amount), **Diaper** (pee, poop, both or dry) and **Sleep** (asleep now, or 10,
  20 or 30 minutes ago; while the baby sleeps, whoever started it, the tile shows how long and ends it with **Woke
  up**), with Undo for 8 seconds on what was logged, and Coming up: the household's reminders and scheduled medicine doses in the next 24 hours, a given dose
  checked off. Light and dark follow the phone. What a caregiver logs carries their name. A link that ended says
  so and shows nothing else.
- **Caregivers** (Settings › Caregivers or Settings › Sharing › Caregivers, once sharing): a name (and the baby, with more than one) and
  **Make a link**, which opens the share sheet with the link and the day it ends. Each link works for 30 days; its
  menu sends it again (from the phone that made it, which keeps the link), renews it for 30 days, or turns it off at
  once. What a caregiver logs stays, with "By Grandma" on its row in History, "logged by Grandma" in the entry
  details, and a `logged_by` column in the CSV export.
- **Assistants** (Settings › Assistants or Settings › Sharing › Assistants, once sharing): connects an AI assistant,
  such as Claude, through Sprig's MCP server (`<server>/mcp`, on the sync Worker). The screen shows that address
  (**Send address**) for the assistant's custom connector. The assistant's sign-in page shows a code like `ABC-234`
  (10 minutes, works once); the parent types it, sees what's asking (its name, its domain when it publishes one, where
  the access goes, a warning for an app on a computer), picks **See and log** or **See only**, and taps **Allow**; the
  page then finishes by itself. **Connected** lists the parent's own assistants (what each can do, since when) with
  **Disconnect** in the menu, which ends it at once. Leaving the household or deleting the account disconnects them
  all. An assistant acts as the parent who allowed it: what it logs is theirs (`loggedBy`), shows on every phone at
  once and wakes the others like any change. Its tools: `get_status` (Today: what's running, the last feed and how
  long ago, the next nursing side, the last diaper and sleep, the baby's age), `list_entries` (by time and kind),
  `get_summary` (totals per day on the household's clock, with days with nothing logged marked, not counted as zero),
  `log_entry` (any kind; something logged now ends a running sleep, as a tap on Today does), `start_timer` and
  `stop_timer` (nursing on a side, switching sides, and sleep, like Today's buttons), `edit_entry` (anyone's entry:
  its time, duration, amounts, a medicine's dose or the note; never its kind, who logged it, or whether it exists),
  `list_medicines` and `give_medicine` (the baby's saved medicines: dose, last dose, the next allowed by the gap the
  parents set or the times it's due; a dose sooner than the gap is refused unless the parent says it was really given),
  `list_reminders` and `add_reminder` (the household's one-off reminders, which every phone shows), `set_day_note`
  (adds to or replaces a day's note; `get_summary` shows them) and `undo_entry` (only what that assistant logged, in
  the last 48 hours). It can't delete anyone's entries, change settings or medicines, invite people or make caregiver
  links. Times go out in the zone of the household's latest entry unless the assistant names one;
  amounts in metric, with the unit in the name.
- **Widgets**. iPhone: "Since last feed" (small, medium with buttons, and the Lock Screen sizes; the rectangular
  Lock Screen one adds the time since the last pump when there was one in the last day) and
  "Quick Log" (start the side up next, or log a pee, poop or both), plus Control Center controls
  (Log Pee, Log Poop, Log Pee + Poop, Start Nursing). Android: "Since last feed" and "Quick Log".
  Both are drawn like Today: the medium Since last feed on both phones is Today's since
  strip (since feed, since diaper) over its tiles, and Quick Log is the Feed tile over Pee, Poop and Both.
  While the potty is Today's big tile, the widgets follow: since pee instead of since diaper, and Pee,
  Poop and Both log a trip to the potty (dry, nothing and accidents are logged in the app). Control
  Center's controls always log a diaper.
  Between feeds they say which side to start on; while nursing, the buttons become a remote. Every
  button shows what it does: ▶ starts a side, ⏸ pauses, ⇄ switches, ✓ Done saves the feed.
- **During a feed**: on iPhone, a Live Activity on the Lock Screen and in the Dynamic Island (the
  side in use and its own time, even when another app's activity shares the island); on Android, an ongoing notification (a Live Update on Android 16). Both have side and Done buttons. Pumping, a timed bottle, a sleep and tummy time get the same, and between feeds the opt-in Next feed card (Settings › Notifications › On the Lock Screen).
- **Apple Watch**: three pages, one job each, moved between with the crown. **Feed** says how long since the baby
  ate and starts the side up next with one tap (the other side and **Bottle** sit under it; Bottle takes its amount
  from the crown, starting at the last bottle's, and breast milk or formula). During a feed it shows both sides as on
  Today: the running one outlined and ticking, tap it to pause, tap the other to switch, Done saves. **Diaper** says how
  long since a diaper, with Pee, Poop and Both (a trip to the potty while the potty is Today's big tile). **Sleep** says
  how long the baby has been awake (Fell asleep) or asleep (Woke up). Each tap buzzes and shows at once. On the watch
  face: Feed (the side up next, or the side running and its time; every size), Since a diaper and Sleep. The watch
  works through the iPhone, with no account: taps made while the phone is out of reach are sent when it's back, each
  with the time it was tapped.
- **Siri and Shortcuts** (iPhone; Settings › Siri lists them): "Log pee in Sprig", "Start nursing on the left in Sprig",
  "Start nursing in Sprig" (the side up next), "Stop nursing in Sprig", Pause or Resume Nursing,
  "Baby fell asleep in Sprig" and "Baby woke up in Sprig".
