package app.sprig

import java.util.UUID
import kotlin.math.max
import kotlin.math.roundToInt

// Raw values match the iOS app (they're stored and exported), so a CSV from either reads the same.

enum class Side(val raw: String) {
    LEFT("left"), RIGHT("right");

    val other: Side get() = if (this == LEFT) RIGHT else LEFT
    val title: String get() = if (this == LEFT) "Left" else "Right"

    companion object {
        fun of(raw: String?): Side = entries.firstOrNull { it.raw == raw } ?: LEFT
    }
}

enum class DiaperKind(val raw: String) {
    PEE("pee"), POOP("poop"), BOTH("both");

    val hasPee: Boolean get() = this != POOP
    val hasPoop: Boolean get() = this != PEE
    val title: String get() = when (this) { PEE -> "Pee"; POOP -> "Poop"; BOTH -> "Pee + poop" }
    val shortTitle: String get() = if (this == BOTH) "Both" else title

    companion object {
        fun of(pee: Boolean, poop: Boolean): DiaperKind = when {
            pee && poop -> BOTH
            poop -> POOP
            else -> PEE
        }
        fun of(raw: String?): DiaperKind? = entries.firstOrNull { it.raw == raw }
    }
}

/** How big a pee or poop was. Stored as 0, 1, 2 like the iOS app. */
enum class DiaperAmount(val raw: Int, val title: String) {
    SMALL(0, "Small"), MEDIUM(1, "Medium"), LARGE(2, "Large");

    companion object {
        fun of(raw: Int?): DiaperAmount? = entries.firstOrNull { it.raw == raw }
    }
}

enum class PoopColor(val raw: String) {
    YELLOW("yellow"), GREEN("green"), BROWN("brown"), BLACK("black"), RED("red"), WHITE("white");

    val title: String get() = raw.replaceFirstChar { it.uppercase() }
    /** Worth a call to the pediatrician (black is normal only in the first few days). */
    val isWarning: Boolean get() = this == RED || this == WHITE || this == BLACK

    companion object {
        fun of(raw: String?): PoopColor? = entries.firstOrNull { it.raw == raw }
    }
}

enum class PoopConsistency(val raw: String) {
    RUNNY("runny"), LOOSE("loose"), SEEDY("seedy"), SOFT("soft"), HARD("hard"), MUCOUSY("mucousy");

    val title: String get() = raw.replaceFirstChar { it.uppercase() }

    companion object {
        fun of(raw: String?): PoopConsistency? = entries.firstOrNull { it.raw == raw }
    }
}

enum class EventKind(val raw: String, val title: String) {
    BOTTLE("bottle", "Bottle"),
    PUMP("pump", "Pumping"),
    MEDICINE("medicine", "Medicine"),
    TEMPERATURE("temperature", "Temperature"),
    GROWTH("growth", "Growth"),
    TUMMY_TIME("tummyTime", "Tummy time"),
    BATH("bath", "Bath");

    val icon: Int get() = when (this) {
        BOTTLE -> R.drawable.ic_bottle
        PUMP -> R.drawable.ic_pump
        MEDICINE -> R.drawable.ic_medicine
        TEMPERATURE -> R.drawable.ic_temperature
        GROWTH -> R.drawable.ic_growth
        TUMMY_TIME -> R.drawable.ic_tummy
        BATH -> R.drawable.ic_bath
    }

    companion object {
        fun of(raw: String?): EventKind? = entries.firstOrNull { it.raw == raw }
    }
}

enum class BottleContents(val raw: String, val title: String) {
    BREAST_MILK("breastMilk", "Breast milk"), FORMULA("formula", "Formula");

    companion object {
        fun of(raw: String?): BottleContents? = entries.firstOrNull { it.raw == raw }
    }
}

enum class TemperatureMethod(val raw: String) {
    RECTAL("rectal"), ARMPIT("armpit"), EAR("ear"), FOREHEAD("forehead");

    val title: String get() = raw.replaceFirstChar { it.uppercase() }

    companion object {
        fun of(raw: String?): TemperatureMethod? = entries.firstOrNull { it.raw == raw }
    }
}

fun newId(): String = UUID.randomUUID().toString().uppercase()

// MARK: - Records (times are epoch milliseconds)

class Diaper(
    val id: String = newId(),
    var date: Long = System.currentTimeMillis(),
    var pee: Boolean = true,
    var poop: Boolean = false,
    var note: String = "",
    var peeAmount: DiaperAmount? = null,
    var poopAmount: DiaperAmount? = null,
    var poopColor: PoopColor? = null,
    var poopConsistency: PoopConsistency? = null,
) {
    var kind: DiaperKind
        get() = DiaperKind.of(pee, poop)
        set(value) { pee = value.hasPee; poop = value.hasPoop }
}

class Segment(
    val id: String = newId(),
    var side: Side,
    var start: Long,
    /** null while this side is the one running. */
    var end: Long? = null,
) {
    fun seconds(now: Long = System.currentTimeMillis()): Double = max(0L, (end ?: now) - start) / 1000.0
}

/** One run of a side within a feed, with back-to-back segments on that side merged. */
data class SideRun(val side: Side, var seconds: Double)

/** One nursing session: timed segments on a side. Time between segments (a pause) doesn't count. */
class Feed(
    val id: String = newId(),
    var start: Long = System.currentTimeMillis(),
    /** null while the session is in progress. */
    var end: Long? = null,
    var note: String = "",
    val segments: MutableList<Segment> = mutableListOf(),
) {
    val ordered: List<Segment> get() = segments.sortedBy { it.start }
    val isActive: Boolean get() = end == null
    val runningSegment: Segment? get() = segments.firstOrNull { it.end == null }
    val runningSide: Side? get() = runningSegment?.side
    val isPaused: Boolean get() = isActive && runningSegment == null
    val firstSide: Side? get() = ordered.firstOrNull()?.side
    val lastSide: Side? get() = ordered.lastOrNull()?.side

    /** Where the next feed should start: the side this one finished on (it usually got the shorter turn). */
    val nextStartSide: Side get() = lastSide ?: Side.LEFT

    fun seconds(side: Side, now: Long = System.currentTimeMillis()): Double =
        segments.filter { it.side == side }.sumOf { it.seconds(now) }

    fun totalSeconds(now: Long = System.currentTimeMillis()): Double =
        seconds(Side.LEFT, now) + seconds(Side.RIGHT, now)

    fun runs(now: Long = System.currentTimeMillis()): List<SideRun> {
        val out = mutableListOf<SideRun>()
        for (s in ordered) {
            val last = out.lastOrNull()
            if (last != null && last.side == s.side) last.seconds += s.seconds(now)
            else out.add(SideRun(s.side, s.seconds(now)))
        }
        return out
    }

    /** End time for stats: the stored end, or now while it runs. */
    fun endOrNow(now: Long = System.currentTimeMillis()): Long = end ?: now
}

/** Everything logged besides nursing and diapers. Values are metric. */
class Event(
    val id: String = newId(),
    var kind: EventKind,
    var date: Long = System.currentTimeMillis(),
    var note: String = "",
    /** Bottle: amount fed. null while a timed bottle is still going. */
    var amountML: Double? = null,
    var contents: BottleContents? = null,
    var leftML: Double? = null,
    var rightML: Double? = null,
    /** Pumping, tummy time and timed bottles. Tummy time leaves it null while the timer runs. */
    var durationSeconds: Double? = null,
    var name: String = "",
    var dose: String = "",
    var temperatureC: Double? = null,
    var method: TemperatureMethod? = null,
    var weightKG: Double? = null,
    var lengthCM: Double? = null,
    var headCM: Double? = null,
) {
    val pumpedML: Double get() = (leftML ?: 0.0) + (rightML ?: 0.0)

    /** Tummy time or a bottle with its timer still going. */
    val isRunning: Boolean get() = when (kind) {
        EventKind.TUMMY_TIME -> durationSeconds == null
        EventKind.BOTTLE -> amountML == null
        else -> false
    }

    fun elapsed(now: Long = System.currentTimeMillis()): Double = durationSeconds ?: (max(0L, now - date) / 1000.0)

    /** 38 °C (100.4 °F) or higher is a fever for a baby. */
    val isFever: Boolean get() = (temperatureC ?: 0.0) >= 38.0

    val title: String get() = when (kind) {
        EventKind.BOTTLE -> if (isRunning) "Bottle, running" else amountML?.let { "Bottle, ${Units.volume(it)}" } ?: "Bottle"
        EventKind.PUMP -> "Pumped ${Units.volume(pumpedML)}"
        EventKind.MEDICINE -> name.ifEmpty { "Medicine" }
        EventKind.TEMPERATURE -> temperatureC?.let { Units.temperature(it) } ?: "Temperature"
        EventKind.GROWTH -> weightKG?.let { Units.weight(it) } ?: "Growth"
        EventKind.TUMMY_TIME -> if (isRunning) "Tummy time, running" else "Tummy time, ${Fmt.duration(elapsed())}"
        EventKind.BATH -> "Bath"
    }

    val detail: String? get() {
        val parts = mutableListOf<String>()
        when (kind) {
            EventKind.BOTTLE -> {
                contents?.let { parts.add(it.title) }
                val d = durationSeconds
                if (!isRunning && d != null && d > 0) parts.add(Fmt.duration(d))
            }
            EventKind.PUMP -> {
                leftML?.takeIf { it > 0 }?.let { parts.add("L ${Units.volume(it)}") }
                rightML?.takeIf { it > 0 }?.let { parts.add("R ${Units.volume(it)}") }
                durationSeconds?.takeIf { it > 0 }?.let { parts.add(Fmt.duration(it)) }
            }
            EventKind.MEDICINE -> if (dose.isNotEmpty()) parts.add(dose)
            EventKind.TEMPERATURE -> {
                if (isFever) parts.add("Fever")
                method?.let { parts.add(it.title) }
            }
            EventKind.GROWTH -> {
                lengthCM?.let { parts.add("Length ${Units.length(it)}") }
                headCM?.let { parts.add("Head ${Units.length(it)}") }
            }
            else -> {}
        }
        var text = parts.joinToString(" · ")
        if (note.isNotEmpty()) text += if (text.isEmpty()) note else " — $note"
        return text.ifEmpty { null }
    }

    /** What shows under a quick-log button: the last value and how long ago. */
    fun summary(now: Long = System.currentTimeMillis()): String {
        val ago = Fmt.ago(date, now)
        return when (kind) {
            EventKind.BOTTLE -> if (isRunning) "Running · ${Fmt.duration(elapsed(now))}"
                else "${amountML?.let { Units.volume(it) } ?: "Bottle"} · $ago"
            EventKind.PUMP -> "${Units.volume(pumpedML)} · $ago"
            EventKind.MEDICINE -> "${name.ifEmpty { "Given" }} · $ago"
            EventKind.TEMPERATURE -> "${temperatureC?.let { Units.temperature(it) } ?: "—"} · $ago"
            EventKind.GROWTH -> "${weightKG?.let { Units.weight(it) } ?: "Measured"} · $ago"
            EventKind.TUMMY_TIME -> "${Fmt.duration(elapsed(now))} · $ago"
            EventKind.BATH -> ago.replaceFirstChar { it.uppercase() }
        }
    }
}

/** An editable copy of an event, so Cancel leaves the stored one untouched. */
class EventDraft(var kind: EventKind) {
    var date: Long = System.currentTimeMillis()
    var note = ""
    var amountML = 0.0
    var contents = BottleContents.BREAST_MILK
    var leftML = 0.0
    var rightML = 0.0
    var durationMinutes = 15
    /** The stored length, kept to the second until the minutes are changed. */
    private var storedSeconds: Double? = null
    private var storedMinutes: Int = -1
    var name = ""
    var dose = ""
    var temperatureC: Double? = null
    var method = TemperatureMethod.ARMPIT
    var weightKG: Double? = null
    var lengthCM: Double? = null
    var headCM: Double? = null

    companion object {
        fun copy(e: Event): EventDraft = EventDraft(e.kind).apply {
            date = e.date
            note = e.note
            amountML = e.amountML ?: 0.0
            contents = e.contents ?: BottleContents.BREAST_MILK
            leftML = e.leftML ?: 0.0
            rightML = e.rightML ?: 0.0
            // A running timer opens at its length so far; saving it stops the timer.
            val seconds = if (e.isRunning) e.elapsed() else (e.durationSeconds ?: 0.0)
            val floor = if (e.kind == EventKind.TUMMY_TIME || e.isRunning) 1 else 0
            durationMinutes = max(floor, (seconds / 60).roundToInt())
            if (e.kind == EventKind.PUMP || e.kind == EventKind.TUMMY_TIME || e.kind == EventKind.BOTTLE) {
                storedSeconds = seconds
                storedMinutes = durationMinutes
            }
            name = e.name
            dose = e.dose
            temperatureC = e.temperatureC
            method = e.method ?: TemperatureMethod.ARMPIT
            weightKG = e.weightKG
            lengthCM = e.lengthCM
            headCM = e.headCM
        }

        /** A new entry that starts from the last one of its kind (same bottle size, same medicine…). */
        fun after(kind: EventKind, last: Event?): EventDraft = EventDraft(kind).apply {
            if (kind == EventKind.TUMMY_TIME) durationMinutes = 5
            if (kind == EventKind.BOTTLE) durationMinutes = 0
            if (last == null) {
                amountML = if (Units.usesMetric) 60.0 else Units.mlFromOunces(2.0)
                return@apply
            }
            when (kind) {
                EventKind.BOTTLE -> {
                    amountML = last.amountML ?: 0.0
                    contents = last.contents ?: BottleContents.BREAST_MILK
                }
                EventKind.PUMP -> {
                    leftML = last.leftML ?: 0.0
                    rightML = last.rightML ?: 0.0
                    durationMinutes = ((last.durationSeconds ?: 900.0) / 60).roundToInt()
                }
                EventKind.MEDICINE -> { name = last.name; dose = last.dose }
                EventKind.TEMPERATURE -> method = last.method ?: TemperatureMethod.ARMPIT
                EventKind.TUMMY_TIME -> last.durationSeconds?.let { durationMinutes = max(1, (it / 60).roundToInt()) }
                else -> {}
            }
        }
    }

    /** Seconds to save: the stored length if the minutes are untouched. */
    val durationSeconds: Double get() {
        val s = storedSeconds
        return if (s != null && storedMinutes == durationMinutes) s else durationMinutes * 60.0
    }

    val canSave: Boolean get() = when (kind) {
        EventKind.BOTTLE -> amountML > 0
        EventKind.PUMP -> leftML + rightML > 0
        EventKind.MEDICINE -> name.isNotBlank()
        EventKind.TEMPERATURE -> (temperatureC ?: 0.0).let { it > 30 && it < 45 }
        EventKind.GROWTH -> weightKG != null || lengthCM != null || headCM != null
        EventKind.TUMMY_TIME -> durationMinutes > 0
        EventKind.BATH -> true
    }

    fun applyTo(e: Event) {
        e.kind = kind
        e.date = date
        e.note = note
        // Clear fields that belong to other kinds so an edit never leaves stray values.
        e.amountML = if (kind == EventKind.BOTTLE) amountML else null
        e.contents = if (kind == EventKind.BOTTLE) contents else null
        e.leftML = if (kind == EventKind.PUMP) leftML else null
        e.rightML = if (kind == EventKind.PUMP) rightML else null
        e.durationSeconds = when (kind) {
            EventKind.PUMP, EventKind.TUMMY_TIME -> durationSeconds
            EventKind.BOTTLE -> durationSeconds.takeIf { it > 0 }
            else -> null
        }
        e.name = if (kind == EventKind.MEDICINE) name.trim() else ""
        e.dose = if (kind == EventKind.MEDICINE) dose.trim() else ""
        e.temperatureC = if (kind == EventKind.TEMPERATURE) temperatureC else null
        e.method = if (kind == EventKind.TEMPERATURE) method else null
        e.weightKG = if (kind == EventKind.GROWTH) weightKG else null
        e.lengthCM = if (kind == EventKind.GROWTH) lengthCM else null
        e.headCM = if (kind == EventKind.GROWTH) headCM else null
    }
}

/** Any one entry, for logs and History. */
sealed class Entry {
    abstract val date: Long
    abstract val key: String

    class OfFeed(val feed: Feed) : Entry() {
        override val date get() = feed.start
        override val key get() = "feed-${feed.id}"
    }
    class OfDiaper(val diaper: Diaper) : Entry() {
        override val date get() = diaper.date
        override val key get() = "diaper-${diaper.id}"
    }
    class OfEvent(val event: Event) : Entry() {
        override val date get() = event.date
        override val key get() = "event-${event.id}"
    }

    val title: String get() = when (this) {
        is OfFeed -> if (feed.isActive) "Nursing now" else "Nursing, ${Fmt.duration(feed.totalSeconds())}"
        is OfDiaper -> diaper.kind.title
        is OfEvent -> event.title
    }

    val detail: String? get() = when (this) {
        is OfFeed -> {
            val first = feed.firstSide ?: Side.LEFT
            var text = listOf(first, first.other).filter { feed.seconds(it) > 0 }
                .joinToString(" · ") { "${it.title} ${Fmt.duration(feed.seconds(it))}" }
            if (feed.note.isNotEmpty()) text += if (text.isEmpty()) feed.note else " — ${feed.note}"
            text.ifEmpty { null }
        }
        is OfDiaper -> {
            val d = diaper
            val parts = mutableListOf<String>()
            if (d.pee) d.peeAmount?.let { parts.add(if (d.poop) "${it.title} pee" else it.title) }
            if (d.poop) d.poopAmount?.let { parts.add(if (d.pee) "${it.title.lowercase()} poop" else it.title) }
            if (d.poop) {
                val looks = listOfNotNull(d.poopColor?.title, d.poopConsistency?.title).map { it.lowercase() }
                if (looks.isNotEmpty()) {
                    val t = looks.joinToString(", ")
                    parts.add(if (parts.isEmpty()) t.replaceFirstChar { it.uppercase() } else t)
                }
            }
            var text = parts.joinToString(", ")
            if (d.note.isNotEmpty()) text += if (text.isEmpty()) d.note else " — ${d.note}"
            text.ifEmpty { null }
        }
        is OfEvent -> event.detail
    }
}
