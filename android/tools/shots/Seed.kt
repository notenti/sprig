package app.sprig

import kotlin.random.Random

/** Ten days of plausible entries, for screenshots only (in a throwaway Robolectric store). */
object Seed {
    fun run() {
        val r = Random(7)
        val now = System.currentTimeMillis()
        val hour = 3_600_000L
        var t = now - 10 * 24 * hour
        var side = Side.LEFT
        while (t < now - 40 * 60_000L) {
            if (r.nextInt(6) == 0) {
                val d = EventDraft.after(EventKind.BOTTLE, null).apply { date = t; amountML = 60.0 + r.nextInt(5) * 15; contents = if (r.nextBoolean()) BottleContents.FORMULA else BottleContents.BREAST_MILK }
                Tracker.saveEvent(null, d)
            } else {
                val a = (6 + r.nextInt(12)) * 60.0
                val b = (3 + r.nextInt(10)) * 60.0
                Tracker.saveFeed(null, t, side, if (side == Side.LEFT) a else b, if (side == Side.LEFT) b else a, "")
                side = side.other
            }
            val k = DiaperKind.entries[r.nextInt(3)]
            Tracker.saveDiaper(null, k, t + 50 * 60_000L, "", DiaperAmount.MEDIUM, DiaperAmount.SMALL,
                if (k.hasPoop) PoopColor.YELLOW else null, if (k.hasPoop) PoopConsistency.SEEDY else null)
            if (r.nextInt(5) == 0) Tracker.saveEvent(null, EventDraft(EventKind.TUMMY_TIME).apply { date = t + hour; durationMinutes = 4 + r.nextInt(8) })
            t += (2 * hour + r.nextInt(90) * 60_000L)
        }
        Tracker.saveEvent(null, EventDraft(EventKind.PUMP).apply { date = now - 5 * hour; leftML = 70.0; rightML = 50.0; durationMinutes = 15 })
        Tracker.saveEvent(null, EventDraft(EventKind.TEMPERATURE).apply { date = now - 30 * hour; temperatureC = 37.4 })
        Prefs.birthDate = Day.start(now - 75L * 24 * hour)
        Prefs.sex = "girl"
        for ((days, kg, cm) in listOf(Triple(75, 3.4, 50.0), Triple(60, 4.1, 53.5), Triple(30, 5.0, 57.0), Triple(2, 5.6, 59.5))) {
            Tracker.saveEvent(null, EventDraft(EventKind.GROWTH).apply { date = now - days * 24 * hour; weightKG = kg; lengthCM = cm; headCM = cm * 0.68 })
        }
    }
}
