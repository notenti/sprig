package app.sprig

import android.graphics.drawable.GradientDrawable
import android.text.Editable
import android.text.TextWatcher
import android.view.Gravity
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.TextView
import java.util.Locale
import kotlin.math.max
import kotlin.math.roundToInt

private fun EditText.onChange(block: (String) -> Unit) = addTextChangedListener(object : TextWatcher {
    override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
    override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
    override fun afterTextChanged(s: Editable?) = block(s?.toString() ?: "")
})

/** A positive number from a field ("2,5" works too), or null. */
fun parseNumber(text: String): Double? = text.trim().replace(",", ".").toDoubleOrNull()?.takeIf { it > 0 }

fun numberText(v: Double): String = String.format(Locale.US, "%.2f", v).trimEnd('0').trimEnd('.')

// MARK: - Feed

class FeedEditor(activity: MainActivity, private val feed: Feed?) :
    Page(activity, if (feed == null) "Add feed" else "Edit feed", "Save") {
    private var start = feed?.start ?: (System.currentTimeMillis() - 25 * 60_000L)
    private var firstSide = feed?.firstSide ?: Tracker.suggestedSide
    private var left = ((feed?.seconds(Side.LEFT) ?: 0.0) / 60).roundToInt()
    private var right = ((feed?.seconds(Side.RIGHT) ?: 0.0) / 60).roundToInt()
    private val note: EditText

    init {
        val a = activity
        row(DateTimeRow(a, "Started", start) { start = it }, hairline = false)
        row(a.formRow("First side", Segmented(a, Side.entries.map { it to it.title }, firstSide) { firstSide = it }.also {
            it.minimumWidth = a.dp(170)
        }))
        sectionTitle("Time on each side")
        val total = a.label("", color = Theme.secondary)
        fun refreshTotal() {
            total.text = Fmt.duration((left + right) * 60.0)
            setCanSave(left + right > 0)
        }
        row(Stepper(a, "Left", { "$left min" }, { left = max(0, left - 1) }, { left = minOf(180, left + 1) }, ::refreshTotal), hairline = false)
        row(Stepper(a, "Right", { "$right min" }, { right = max(0, right - 1) }, { right = minOf(180, right + 1) }, ::refreshTotal))
        row(a.formRow("Total", total))
        refreshTotal()
        sectionTitle("Note")
        note = a.field("Optional", feed?.note ?: "", multiline = true)
        row(note, hairline = false)
        if (feed != null) {
            body.add(a.button("Delete feed", ButtonStyle.LINE) {
                confirm(a, "Delete this feed?", "Delete feed") { Tracker.delete(feed); a.pop() }
            }.also { (it.getChildAt(0) as TextView).setTextColor(Theme.live) }, MATCH, WRAP, top = 28)
        }
    }

    override fun onSave() {
        Tracker.saveFeed(feed, start, firstSide, left * 60.0, right * 60.0, note.text.toString())
        activity.pop()
    }
}

// MARK: - Diaper

class DiaperEditor(activity: MainActivity, private val diaper: Diaper?, kind: DiaperKind) :
    Page(activity, if (diaper == null) "Add diaper" else "Edit diaper", "Save") {
    private var kind = kind
    private var date = diaper?.date ?: System.currentTimeMillis()
    private var peeAmount = diaper?.peeAmount ?: DiaperAmount.MEDIUM
    private var poopAmount = diaper?.poopAmount ?: DiaperAmount.MEDIUM
    private var poopColor = diaper?.poopColor
    private var poopConsistency = diaper?.poopConsistency
    private val note = activity.field("Optional (rash, …)", diaper?.note ?: "", multiline = true)
    private val details = activity.vbox()

    init {
        val a = activity
        body.add(Segmented(a, DiaperKind.entries.map { it to it.shortTitle }, kind) { this.kind = it; buildDetails() }, MATCH, WRAP, top = 8, bottom = 6)
        row(DateTimeRow(a, "Time", date) { date = it }, hairline = false)
        body.add(details, MATCH, WRAP)
        sectionTitle("Note")
        row(note, hairline = false)
        if (diaper != null) {
            body.add(a.button("Delete diaper", ButtonStyle.LINE) {
                confirm(a, "Delete this diaper?", "Delete diaper") { Tracker.delete(diaper); a.pop() }
            }.also { (it.getChildAt(0) as TextView).setTextColor(Theme.live) }, MATCH, WRAP, top = 28)
        }
        buildDetails()
    }

    private fun buildDetails() {
        val a = activity
        details.removeAllViews()
        fun title(t: String) = details.add(a.label(t, 13f, 500, Theme.secondary), MATCH, WRAP, top = 22, bottom = 8)
        if (kind.hasPee) {
            title("Pee")
            details.add(a.label("Amount", 15f, 500), MATCH, WRAP, bottom = 8)
            details.add(Segmented(a, DiaperAmount.entries.map { it to it.title }, peeAmount) { peeAmount = it }, MATCH, WRAP)
        }
        if (kind.hasPoop) {
            title("Poop")
            details.add(a.label("Amount", 15f, 500), MATCH, WRAP, bottom = 8)
            details.add(Segmented(a, DiaperAmount.entries.map { it to it.title }, poopAmount) { poopAmount = it }, MATCH, WRAP)
            val colorTitle = a.hbox()
            colorTitle.add(a.label("Color", 15f, 500), 0, WRAP, weight = 1f)
            val colorName = colorTitle.add(a.label(poopColor?.title ?: "Not set", 15f, color = Theme.secondary), WRAP, WRAP)
            details.add(colorTitle, MATCH, WRAP, top = 18, bottom = 4)
            val warning = a.label("Red, white or pale poop is worth a call to your pediatrician. So is black poop after the first few days.",
                13f, color = Theme.live)
            val swatches = a.hbox()
            val rings = mutableMapOf<PoopColor, FrameLayout>()
            fun refreshSwatches() {
                colorName.text = poopColor?.title ?: "Not set"
                warning.visibility = if (poopColor?.isWarning == true) android.view.View.VISIBLE else android.view.View.GONE
                for ((c, f) in rings) {
                    f.removeAllViews()
                    if (c == poopColor) {
                        val light = c == PoopColor.YELLOW || c == PoopColor.WHITE
                        f.add(a.icon(R.drawable.ic_check, if (light) 0xFF000000.toInt() else 0xFFFFFFFF.toInt(), 16), WRAP, WRAP, gravity = Gravity.CENTER)
                    }
                }
            }
            for (c in PoopColor.entries) {
                val dot = FrameLayout(a)
                dot.background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL; setColor(Theme.poopSwatch(c)); setStroke(a.dp(1), Theme.withAlpha(Theme.ink, 0.15f))
                }
                dot.contentDescription = c.title
                dot.onTap { poopColor = if (poopColor == c) null else c; refreshSwatches() }
                rings[c] = dot
                val cell = FrameLayout(a)
                cell.add(dot, 32, 32, gravity = Gravity.CENTER)
                swatches.add(cell, 0, 48, weight = 1f)
            }
            details.add(swatches, MATCH, WRAP)
            details.add(warning, MATCH, WRAP, top = 4)
            refreshSwatches()
            details.add(a.label("Consistency", 15f, 500), MATCH, WRAP, top = 14, bottom = 8)
            val (scroll, chips) = a.chipRow()
            val chipViews = mutableMapOf<PoopConsistency, TextView>()
            fun refreshChips() {
                for ((c, v) in chipViews) {
                    val on = c == poopConsistency
                    v.background = a.fill(if (on) Theme.tint(Theme.poop, true) else Theme.wash, 16f)
                    v.typeface = Theme.font(if (on) 600 else 400)
                }
            }
            for (c in PoopConsistency.entries) {
                val chip = a.label(c.title, 15f)
                chip.pad(14, 8)
                chip.onTap { poopConsistency = if (poopConsistency == c) null else c; refreshChips() }
                chipViews[c] = chip
                chips.add(chip, WRAP, WRAP, end = 8)
            }
            refreshChips()
            details.add(scroll, MATCH, WRAP)
        }
    }

    override fun onSave() {
        Tracker.saveDiaper(diaper, kind, date, note.text.toString(), peeAmount, poopAmount, poopColor, poopConsistency)
        activity.pop()
    }
}

// MARK: - Bottle, pumping, medicine, temperature, growth, tummy time, bath

class EventEditor private constructor(activity: MainActivity, private val event: Event?, private val draft: EventDraft) :
    Page(activity, "", "Save") {
    private val metric = Units.usesMetric
    private val kind = draft.kind
    private val isFinishingBottle = kind == EventKind.BOTTLE && event?.isRunning == true
    private var temperature = draft.temperatureC?.let { numberText(if (metric) it else Units.fahrenheitFromC(it)) } ?: ""
    private var weight = ""
    private var weightOunces = ""
    private var length = draft.lengthCM?.let { numberText(if (metric) it else Units.inchesFromCM(it)) } ?: ""
    private var head = draft.headCM?.let { numberText(if (metric) it else Units.inchesFromCM(it)) } ?: ""
    private val note = activity.field("Optional", draft.note, multiline = true)
    private var feverNote: TextView? = null

    companion object {
        fun forNew(activity: MainActivity, kind: EventKind) =
            EventEditor(activity, null, EventDraft.after(kind, Tracker.lastEvent(kind)))

        fun forExisting(activity: MainActivity, e: Event): EventEditor {
            val draft = EventDraft.copy(e)
            if (e.kind == EventKind.BOTTLE && e.isRunning) {
                draft.amountML = Tracker.lastEvent(EventKind.BOTTLE)?.amountML ?: if (Units.usesMetric) 60.0 else Units.mlFromOunces(2.0)
            }
            return EventEditor(activity, e, draft)
        }
    }

    init {
        val a = activity
        setTitle(when {
            event == null -> "Add ${kind.title.lowercase()}"
            isFinishingBottle -> "Finish bottle"
            else -> "Edit ${kind.title.lowercase()}"
        })
        draft.weightKG?.let { kg ->
            if (metric) weight = numberText(kg) else {
                val oz = Units.poundsFromKG(kg) * 16
                weight = (oz / 16).toInt().toString()
                weightOunces = numberText(oz % 16)
            }
        }
        if (kind == EventKind.BOTTLE) {
            body.add(Segmented(a, BottleContents.entries.map { it to it.title }, draft.contents) { draft.contents = it }, MATCH, WRAP, top = 8, bottom = 6)
        }
        val started = kind == EventKind.PUMP || kind == EventKind.TUMMY_TIME || (kind == EventKind.BOTTLE && draft.durationMinutes > 0)
        row(DateTimeRow(a, if (started) "Started" else "Time", draft.date) { draft.date = it }, hairline = false)
        if (kind == EventKind.BOTTLE && event == null) {
            body.add(a.button("Start bottle timer", ButtonStyle.TINTED, Theme.bottle, R.drawable.ic_timer) {
                Tracker.startBottle(draft.contents)
                a.pop()
            }.also { it.contentDescription = "Start bottle timer. Set the amount when it's done." }, MATCH, WRAP, top = 12)
        }
        fields()
        sectionTitle("Note")
        note.onChange { draft.note = it }
        row(note, hairline = false)
        if (event != null) {
            body.add(a.button("Delete ${kind.title.lowercase()}", ButtonStyle.LINE) {
                confirm(a, "Delete this entry?", "Delete ${kind.title.lowercase()}") { Tracker.delete(event); a.pop() }
            }.also { (it.getChildAt(0) as TextView).setTextColor(Theme.live) }, MATCH, WRAP, top = 28)
        }
        update()
    }

    private fun volumeStepper(title: String, get: () -> Double, set: (Double) -> Unit) = Stepper(activity, title, { Units.volume(get()) },
        { set(max(0.0, snap(get() - Units.volumeStepML))) }, { set(snap(get() + Units.volumeStepML)) }, ::update)

    private fun snap(v: Double): Double = (v / Units.volumeStepML).roundToInt() * Units.volumeStepML

    private fun numberRow(title: String, unit: String, text: String, onText: (String) -> Unit): android.view.View {
        val a = activity
        val r = a.hbox()
        r.minimumHeight = a.dp(52)
        if (title.isNotEmpty()) r.add(a.label(title), WRAP, WRAP)
        val f = a.field("0", text, numeric = true)
        f.onChange { onText(it); update() }
        r.add(f, 0, WRAP, weight = 1f, start = 12)
        r.add(a.label(unit, color = Theme.secondary), WRAP, WRAP, start = 8)
        return r
    }

    private fun fields() {
        val a = activity
        when (kind) {
            EventKind.BOTTLE -> {
                sectionTitle("Amount")
                row(volumeStepper("Fed", { draft.amountML }) { draft.amountML = it }, hairline = false)
                row(Stepper(a, "Duration", { if (draft.durationMinutes == 0) "Not timed" else Fmt.duration(draft.durationSeconds) },
                    { draft.durationMinutes = max(0, draft.durationMinutes - 1) }, { draft.durationMinutes = minOf(90, draft.durationMinutes + 1) }))
                if (isFinishingBottle) footnote("The timer is running. Saving stops it at this length.")
            }
            EventKind.PUMP -> {
                sectionTitle("Amount")
                val total = a.label("", color = Theme.secondary)
                val refreshTotal = { total.text = Units.volume(draft.leftML + draft.rightML) }
                row(Stepper(a, "Left", { Units.volume(draft.leftML) }, { draft.leftML = max(0.0, snap(draft.leftML - Units.volumeStepML)) },
                    { draft.leftML = snap(draft.leftML + Units.volumeStepML) }) { refreshTotal(); update() }, hairline = false)
                row(Stepper(a, "Right", { Units.volume(draft.rightML) }, { draft.rightML = max(0.0, snap(draft.rightML - Units.volumeStepML)) },
                    { draft.rightML = snap(draft.rightML + Units.volumeStepML) }) { refreshTotal(); update() })
                row(a.formRow("Total", total))
                refreshTotal()
                row(Stepper(a, "Duration", { Fmt.duration(draft.durationSeconds) },
                    { draft.durationMinutes = max(0, draft.durationMinutes - 1) }, { draft.durationMinutes = minOf(90, draft.durationMinutes + 1) }))
            }
            EventKind.MEDICINE -> {
                sectionTitle("Medicine")
                val name = a.field("Name", draft.name)
                val dose = a.field("Dose (e.g. 2.5 mL)", draft.dose).apply { inputType = android.text.InputType.TYPE_CLASS_TEXT }
                name.onChange { draft.name = it; update() }
                dose.onChange { draft.dose = it }
                row(name, hairline = false)
                row(dose)
                val seen = HashSet<String>()
                val recent = Tracker.events.filter { it.kind == EventKind.MEDICINE && it.name.isNotEmpty() && seen.add(it.name.lowercase()) }.take(5)
                if (recent.isNotEmpty()) {
                    val (scroll, chips) = a.chipRow()
                    for (m in recent) {
                        val chip = a.label(if (m.dose.isEmpty()) m.name else "${m.name} · ${m.dose}", 14f, 500)
                        chip.background = a.fill(Theme.tint(Theme.moss), 16f)
                        chip.pad(12, 8)
                        chip.onTap { name.setText(m.name); dose.setText(m.dose) }
                        chips.add(chip, WRAP, WRAP, end = 8)
                    }
                    body.add(scroll, MATCH, WRAP, top = 8)
                }
                if (event == null && draft.name.isEmpty()) name.requestFocus()
            }
            EventKind.TEMPERATURE -> {
                sectionTitle("Reading")
                row(numberRow("Reading", Units.temperatureUnit, temperature) { temperature = it }, hairline = false)
                row(a.formRow("Taken", Segmented(a, TemperatureMethod.entries.map { it to it.title }, draft.method) { draft.method = it }
                    .also { it.minimumWidth = a.dp(250) }))
                feverNote = footnote("Fever: ${Units.temperature(38.0)} or higher", Theme.live)
            }
            EventKind.GROWTH -> {
                sectionTitle("Measurements")
                if (metric) row(numberRow("Weight", "kg", weight) { weight = it }, hairline = false)
                else {
                    val r = a.hbox()
                    r.add(numberRow("Weight", "lb", weight) { weight = it }, 0, WRAP, weight = 1f)
                    r.add(numberRow("", "oz", weightOunces) { weightOunces = it }, 120, WRAP, start = 12)
                    row(r, hairline = false)
                }
                row(numberRow("Length", Units.lengthUnit, length) { length = it })
                row(numberRow("Head", Units.lengthUnit, head) { head = it })
                footnote("Fill in whatever was measured.")
            }
            EventKind.TUMMY_TIME -> {
                row(Stepper(a, "Duration", { Fmt.duration(draft.durationSeconds) },
                    { draft.durationMinutes = max(1, draft.durationMinutes - 1) }, { draft.durationMinutes = minOf(120, draft.durationMinutes + 1) }))
                if (event?.isRunning == true) footnote("The timer is running. Saving stops it at this length.")
            }
            EventKind.BATH -> {}
        }
    }

    /** Reads the text fields into the draft (converting from US units) and updates Save. */
    private fun update() {
        draft.temperatureC = parseNumber(temperature)?.let { if (metric) it else Units.celsiusFromF(it) }
        if (metric) draft.weightKG = parseNumber(weight) else {
            val lb = parseNumber(weight)
            val oz = parseNumber(weightOunces)
            draft.weightKG = if (lb == null && oz == null) null else Units.kgFromPounds((lb ?: 0.0) + (oz ?: 0.0) / 16)
        }
        draft.lengthCM = parseNumber(length)?.let { if (metric) it else Units.cmFromInches(it) }
        draft.headCM = parseNumber(head)?.let { if (metric) it else Units.cmFromInches(it) }
        feverNote?.visibility = if ((draft.temperatureC ?: 0.0) >= 38.0) android.view.View.VISIBLE else android.view.View.GONE
        setCanSave(draft.canSave)
    }

    override fun onSave() {
        update()
        if (!draft.canSave) return
        Tracker.saveEvent(event, draft)
        activity.pop()
    }
}
