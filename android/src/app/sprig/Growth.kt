package app.sprig

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.view.MotionEvent
import android.view.View
import android.widget.ScrollView
import android.widget.TextView
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.pow
import kotlin.math.sqrt

enum class GrowthMetric(val key: String, val title: String) { WEIGHT("weight", "Weight"), LENGTH("length", "Length"), HEAD("head", "Head") }

/** WHO Child Growth Standards (0–24 months) from the LMS table. */
object GrowthStandards {
    const val MAX_MONTHS = 24.0
    const val Z3 = -1.8808
    const val Z15 = -1.0364
    const val Z85 = 1.0364
    const val Z97 = 1.8808

    class LMS(val l: Double, val m: Double, val s: Double) {
        fun z(x: Double) = if (abs(l) < 1e-9) ln(x / m) / s else ((x / m).pow(l) - 1) / (l * s)
        fun value(z: Double) = if (abs(l) < 1e-9) m * exp(s * z) else m * (1 + l * s * z).pow(1 / l)
    }

    fun months(birth: Long, date: Long) = (date - birth) / 86_400_000.0 / 30.4375

    fun lms(metric: GrowthMetric, sex: String, months: Double): LMS? {
        if (months < 0 || months > MAX_MONTHS) return null
        val rows = growthTable["$sex-${metric.key}"] ?: return null
        val i = minOf(months.toInt(), rows.size - 2)
        val t = months - i
        val a = rows[i]
        val b = rows[i + 1]
        return LMS(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)
    }

    fun percentile(z: Double) = 50 * (1 + erf(z / sqrt(2.0)))

    /** Abramowitz and Stegun 7.1.26: good to about 1e-7, plenty for a percentile. */
    private fun erf(x: Double): Double {
        val t = 1 / (1 + 0.3275911 * abs(x))
        val y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * exp(-x * x)
        return if (x >= 0) y else -y
    }

    fun describe(p: Double): String {
        if (p < 1) return "Below the 1st percentile"
        if (p > 99) return "Above the 99th percentile"
        val n = Math.round(p).toInt()
        val suffix = if (n % 100 in 11..13) "th" else when (n % 10) { 1 -> "st"; 2 -> "nd"; 3 -> "rd"; else -> "th" }
        return "$n$suffix percentile"
    }
}

private fun GrowthMetric.valueOf(e: Event): Double? = when (this) {
    GrowthMetric.WEIGHT -> e.weightKG
    GrowthMetric.LENGTH -> e.lengthCM
    GrowthMetric.HEAD -> e.headCM
}

/** Shown in the chosen units: kg or lb, cm or in. */
private fun GrowthMetric.display(v: Double): Double = when (this) {
    GrowthMetric.WEIGHT -> if (Units.usesMetric) v else Units.poundsFromKG(v)
    else -> if (Units.usesMetric) v else Units.inchesFromCM(v)
}

private fun GrowthMetric.format(v: Double) = if (this == GrowthMetric.WEIGHT) Units.weight(v) else Units.length(v)
private fun GrowthMetric.change(v: Double) = if (this == GrowthMetric.WEIGHT) Units.weightChange(v) else Units.lengthChange(v)

class GrowthScreen(activity: MainActivity) : Screen(activity) {
    private val column = activity.vbox()
    override val view: View = activity.vbox().apply {
        add(activity.titleBar("Growth", activity.toolbarIcon(R.drawable.ic_add, "Add measurement") {
            activity.push(EventEditor.forNew(activity, EventKind.GROWTH))
        }), MATCH, WRAP)
        val scroll = ScrollView(activity)
        column.setPadding(activity.dp(20), 0, activity.dp(20), activity.dp(40))
        scroll.addView(column)
        add(scroll, MATCH, 0, weight = 1f)
    }

    override fun refresh() {
        val a = activity
        column.removeAllViews()
        val all = Tracker.events.filter { it.kind == EventKind.GROWTH }.sortedBy { it.date }
        if (all.isEmpty()) {
            val empty = a.vbox(android.view.Gravity.CENTER_HORIZONTAL)
            empty.add(SprigMarkView(a), 64, 64, top = 60)
            empty.add(a.label("No measurements yet", 20f, 600), WRAP, WRAP, top = 12)
            empty.add(a.secondary("Add weight, length or head size from a checkup or a home scale.", 15f).apply {
                gravity = android.view.Gravity.CENTER
            }, MATCH, WRAP, top = 4)
            empty.add(a.button("Add measurement", ButtonStyle.PROMINENT) { a.push(EventEditor.forNew(a, EventKind.GROWTH)) }, WRAP, WRAP, top = 20)
            column.add(empty, MATCH, WRAP)
            return
        }
        val birth = Prefs.birthDate.takeIf { it > 0 }
        val sex = Prefs.sex.takeIf { it.isNotEmpty() }
        for (metric in GrowthMetric.entries) {
            val points = all.mapNotNull { e -> metric.valueOf(e)?.let { e.date to it } }
            if (points.isEmpty()) continue
            val (lastDate, last) = points.last()
            val header = a.vbox()
            header.add(a.label(metric.title, 20f, 600), MATCH, WRAP)
            val value = a.hbox(android.view.Gravity.BOTTOM)
            value.add(a.figure(metric.format(last), 28f), WRAP, WRAP)
            if (points.size > 1) {
                val prev = points[points.size - 2].second
                value.add(a.secondary("${metric.change(last - prev)} since ${Fmt.shortDate(points[points.size - 2].first)}", 13f),
                    WRAP, WRAP, start = 10, bottom = 5)
            }
            header.add(value, MATCH, WRAP)
            val sub = mutableListOf(Fmt.date(lastDate))
            if (birth != null && sex != null) {
                GrowthStandards.lms(metric, sex, GrowthStandards.months(birth, lastDate))?.let {
                    sub.add(GrowthStandards.describe(GrowthStandards.percentile(it.z(last))))
                }
            }
            val readout = header.add(a.secondary(sub.joinToString(" · ")), MATCH, WRAP)
            column.add(header, MATCH, WRAP, top = 16)
            column.add(GrowthChart(a, metric, points, birth, sex) { text -> readout.text = text ?: sub.joinToString(" · ") }, MATCH, 200, top = 10, bottom = 20)
            column.addHairline()
        }
        if (birth == null || sex == null) {
            column.add(a.secondary("Add a birth date and sex in Settings to compare with the WHO growth charts.", 13f), MATCH, WRAP, top = 14)
        } else {
            column.add(a.secondary("Shaded: WHO Child Growth Standards, 15th–85th and 3rd–97th percentiles. Dashed: median.", 13f), MATCH, WRAP, top = 14)
        }
        column.add(a.label("Measurements", 20f, 600), MATCH, WRAP, top = 26, bottom = 4)
        for (e in all.reversed()) {
            val row = entryRow(a, Entry.OfEvent(e))
            (row.getChildAt(row.childCount - 1) as TextView).text = Fmt.date(e.date)
            row.onTap { a.push(EventEditor.forExisting(a, e)) }
            column.add(row, MATCH, WRAP)
        }
    }
}

/**
 * Measurements over time. With a birth date and sex, x is age in months and the WHO bands are
 * shaded behind; otherwise x is the date. Drag to read any point.
 */
class GrowthChart(
    context: Context, private val metric: GrowthMetric, private val points: List<Pair<Long, Double>>,
    private val birth: Long?, private val sex: String?, private val onRead: (String?) -> Unit,
) : View(context) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val usesAge = birth != null && sex != null
    private var selected: Int? = null

    private fun xValue(t: Long): Double = if (usesAge) GrowthStandards.months(birth!!, t) else t / 86_400_000.0

    private val xMin: Double
    private val xMax: Double
    private val yMin: Double
    private val yMax: Double

    init {
        val xs = points.map { xValue(it.first) }
        var lo = xs.min()
        var hi = xs.max()
        if (usesAge) { lo = minOf(lo, 0.0).coerceAtLeast(0.0); hi = (hi + 1).coerceAtMost(GrowthStandards.MAX_MONTHS).coerceAtLeast(lo + 1) }
        if (hi - lo < 1) { lo -= 0.5; hi += 0.5 }
        xMin = lo; xMax = hi
        val ys = points.map { metric.display(it.second) }.toMutableList()
        if (usesAge) {
            var m = xMin
            while (m <= xMax) {
                GrowthStandards.lms(metric, sex!!, m)?.let {
                    ys.add(metric.display(it.value(GrowthStandards.Z3))); ys.add(metric.display(it.value(GrowthStandards.Z97)))
                }
                m += 0.25
            }
        }
        val pad = (ys.max() - ys.min()).coerceAtLeast(0.5) * 0.08
        yMin = ys.min() - pad
        yMax = ys.max() + pad
        contentDescription = "${metric.title} chart, ${points.size} measurements"
    }

    private val left get() = dpf(36f)
    private val bottomPad get() = dpf(20f)
    private fun px(x: Double) = (left + (x - xMin) / (xMax - xMin) * (width - left - dpf(8f))).toFloat()
    private fun py(y: Double) = ((height - bottomPad) - (y - yMin) / (yMax - yMin) * (height - bottomPad - dpf(14f))).toFloat()

    override fun onDraw(canvas: Canvas) {
        p.typeface = Theme.font(400)
        p.textSize = dpf(10f)
        // Grid and y labels
        p.style = Paint.Style.FILL
        for (i in 0..3) {
            val v = yMin + (yMax - yMin) * i / 3
            val y = py(v)
            p.color = Theme.hairline
            canvas.drawRect(left, y, width.toFloat(), y + 1, p)
            p.color = Theme.secondary
            canvas.drawText(Units.num(v, 1), 0f, y - dpf(2f), p)
        }
        // WHO bands
        if (usesAge) {
            fun band(zLo: Double, zHi: Double, alpha: Float) {
                val path = Path()
                val steps = 60
                val xs = (0..steps).map { xMin + (xMax - xMin) * it / steps }
                xs.forEachIndexed { i, m ->
                    val l = GrowthStandards.lms(metric, sex!!, m) ?: return@forEachIndexed
                    val y = py(metric.display(l.value(zHi)))
                    if (i == 0) path.moveTo(px(m), y) else path.lineTo(px(m), y)
                }
                for (m in xs.reversed()) {
                    val l = GrowthStandards.lms(metric, sex!!, m) ?: continue
                    path.lineTo(px(m), py(metric.display(l.value(zLo))))
                }
                path.close()
                p.color = Theme.withAlpha(Theme.moss, alpha)
                canvas.drawPath(path, p)
            }
            band(GrowthStandards.Z3, GrowthStandards.Z97, 0.08f)
            band(GrowthStandards.Z15, GrowthStandards.Z85, 0.12f)
            val median = Path()
            var first = true
            var m = xMin
            while (m <= xMax + 1e-9) {
                GrowthStandards.lms(metric, sex!!, m)?.let {
                    val y = py(metric.display(it.m))
                    if (first) median.moveTo(px(m), y) else median.lineTo(px(m), y)
                    first = false
                }
                m += (xMax - xMin) / 60
            }
            p.style = Paint.Style.STROKE
            p.strokeWidth = dpf(1f)
            p.color = Theme.withAlpha(Theme.moss, 0.6f)
            p.pathEffect = android.graphics.DashPathEffect(floatArrayOf(dpf(4f), dpf(4f)), 0f)
            canvas.drawPath(median, p)
            p.pathEffect = null
        }
        // X labels
        p.style = Paint.Style.FILL
        p.color = Theme.secondary
        if (usesAge) {
            val span = xMax - xMin
            val step = if (span > 12) 3 else if (span > 4) 1 else 1
            var mo = kotlin.math.ceil(xMin).toInt()
            while (mo <= xMax) {
                if (mo % step == 0) canvas.drawText(if (mo == 0) "Birth" else "${mo} mo", px(mo.toDouble()) - dpf(6f), height - dpf(4f), p)
                mo++
            }
        } else {
            canvas.drawText(Fmt.shortDate(points.first().first), left, height - dpf(4f), p)
            val endLabel = Fmt.shortDate(points.last().first)
            canvas.drawText(endLabel, width - p.measureText(endLabel) - dpf(4f), height - dpf(4f), p)
        }
        // Measurements
        p.color = Theme.ink
        p.style = Paint.Style.STROKE
        p.strokeWidth = dpf(2f)
        val line = Path()
        points.forEachIndexed { i, (t, v) ->
            val x = px(xValue(t)); val y = py(metric.display(v))
            if (i == 0) line.moveTo(x, y) else line.lineTo(x, y)
        }
        canvas.drawPath(line, p)
        p.style = Paint.Style.FILL
        points.forEachIndexed { i, (t, v) ->
            val r = if (i == selected) dpf(5f) else dpf(3.5f)
            p.color = Theme.paper
            canvas.drawCircle(px(xValue(t)), py(metric.display(v)), r + dpf(1.5f), p)
            p.color = if (i == selected) Theme.moss else Theme.ink
            canvas.drawCircle(px(xValue(t)), py(metric.display(v)), r, p)
        }
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        when (event.action) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE -> {
                parent.requestDisallowInterceptTouchEvent(true)
                val i = points.indices.minByOrNull { abs(px(xValue(points[it].first)) - event.x) } ?: return true
                if (i != selected) {
                    selected = i
                    haptic()
                    val (t, v) = points[i]
                    var text = "${metric.format(v)} on ${Fmt.date(t)}"
                    if (usesAge) GrowthStandards.lms(metric, sex!!, GrowthStandards.months(birth!!, t))?.let {
                        text += " · ${GrowthStandards.describe(GrowthStandards.percentile(it.z(v)))}"
                    }
                    onRead(text)
                    invalidate()
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                selected = null
                onRead(null)
                invalidate()
            }
        }
        return true
    }
}
