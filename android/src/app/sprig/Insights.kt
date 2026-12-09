package app.sprig

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.Calendar
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

enum class Period(val title: String, val previousName: String) { DAY("Day", "yesterday"), WEEK("Week", "last week"), MONTH("Month", "last month") }
enum class InsightTab(val title: String) { FEEDING("Feeding"), DIAPERS("Diapers"), CARE("Care") }

/** A stretch of time: [start, end). */
data class Span(val start: Long, val end: Long) {
    operator fun contains(t: Long) = t >= start && t < end
    fun overlap(a: Long, b: Long) = max(0L, min(b, end) - max(a, start))
}

/** Pure aggregation behind Insights. No views here. */
object Stats {
    fun span(period: Period, anchor: Long): Span {
        val c = Calendar.getInstance().apply { timeInMillis = Day.start(anchor) }
        when (period) {
            Period.DAY -> {}
            Period.WEEK -> while (c.get(Calendar.DAY_OF_WEEK) != c.firstDayOfWeek) c.add(Calendar.DAY_OF_YEAR, -1)
            Period.MONTH -> c.set(Calendar.DAY_OF_MONTH, 1)
        }
        val start = c.timeInMillis
        when (period) {
            Period.DAY -> c.add(Calendar.DAY_OF_YEAR, 1)
            Period.WEEK -> c.add(Calendar.DAY_OF_YEAR, 7)
            Period.MONTH -> c.add(Calendar.MONTH, 1)
        }
        return Span(start, c.timeInMillis)
    }

    fun shift(period: Period, anchor: Long, n: Int): Long = Calendar.getInstance().apply {
        timeInMillis = anchor
        when (period) {
            Period.DAY -> add(Calendar.DAY_OF_YEAR, n)
            Period.WEEK -> add(Calendar.DAY_OF_YEAR, 7 * n)
            Period.MONTH -> add(Calendar.MONTH, n)
        }
    }.timeInMillis

    fun title(period: Period, s: Span): String = when (period) {
        Period.DAY -> Fmt.dayTitle(s.start)
        Period.WEEK -> "${Fmt.shortDate(s.start)} – ${Fmt.shortDate(s.end - 1)}"
        Period.MONTH -> Fmt.monthYear(s.start)
    }

    /** Days covered so far: a period still going counts only the time elapsed. */
    fun elapsedDays(s: Span, now: Long) = max(1.0, (min(s.end, now) - s.start) / 86_400_000.0)

    /** The first moment anything was logged, so days before it aren't charted as zero. */
    fun firstLogged(): Long? = listOfNotNull(
        Tracker.feeds.minOfOrNull { it.start }, Tracker.diapers.minOfOrNull { it.date }, Tracker.events.minOfOrNull { it.date },
    ).minOrNull()

    class Summary(
        val days: Double,
        val nursing: Int, val bottles: Int, val leftSec: Double, val rightSec: Double,
        val avgFeedSec: Double?, val avgGapSec: Double?, val longestStretchSec: Double?,
        val bottleML: Double, val pumpedML: Double,
        val diapers: Int, val pee: Int, val poop: Int, val longestPoopGapSec: Double?,
        val tummySec: Double, val tummySessions: Int, val longestTummySec: Double?, val baths: Int,
    ) {
        val feeds get() = nursing + bottles
        val nursingSec get() = leftSec + rightSec
    }

    fun summary(s: Span, now: Long): Summary {
        val feeds = Tracker.feeds.filter { it.start in s }.sortedBy { it.start }
        var left = 0.0
        var right = 0.0
        for (f in Tracker.feeds) for (seg in f.segments) {
            val o = s.overlap(seg.start, seg.end ?: now) / 1000.0
            if (seg.side == Side.LEFT) left += o else right += o
        }
        val bottles = Tracker.events.filter { it.kind == EventKind.BOTTLE && !it.isRunning && it.date in s }
        val pumps = Tracker.events.filter { it.kind == EventKind.PUMP && it.date in s }
        // Every feed as a span; a bottle is an instant.
        val spans = (feeds.map { it.start to it.endOrNow(now) } + bottles.map { it.date to it.date }).sortedBy { it.first }
        var avgGap: Double? = null
        var longest: Double? = null
        if (spans.size > 1) {
            avgGap = spans.zipWithNext { a, b -> (b.first - a.first) / 1000.0 }.average()
            longest = spans.zipWithNext { a, b -> (b.first - a.second) / 1000.0 }.max()
        }
        val ds = Tracker.diapers.filter { it.date in s }
        val poops = Tracker.diapers.filter { it.poop }.map { it.date }.sorted()
        val poopGaps = poops.zipWithNext().filter { it.second in s }.map { (it.second - it.first) / 1000.0 }.toMutableList()
        val openEnd = min(s.end, now)
        if (openEnd > s.start) poops.lastOrNull { it < openEnd }?.let { poopGaps.add((openEnd - it) / 1000.0) }
        val tummy = Tracker.events.filter { it.kind == EventKind.TUMMY_TIME && !it.isRunning && it.date in s }
        return Summary(
            elapsedDays(s, now), feeds.size, bottles.size, left, right,
            if (feeds.isEmpty()) null else feeds.map { it.totalSeconds(now) }.average(), avgGap, longest,
            bottles.sumOf { it.amountML ?: 0.0 }, pumps.sumOf { it.pumpedML },
            ds.size, ds.count { it.pee }, ds.count { it.poop }, poopGaps.maxOrNull(),
            tummy.sumOf { it.elapsed() }, tummy.size, tummy.maxOfOrNull { it.elapsed() }, Tracker.events.count { it.kind == EventKind.BATH && it.date in s },
        )
    }

    /** Buckets: one per day of a week or month, or one per hour of a single day. null = not recorded (future, or before the first log). */
    fun buckets(period: Period, s: Span, now: Long): List<Span?> {
        val first = firstLogged()?.let { Day.start(it) } ?: return emptyList()
        val out = mutableListOf<Span?>()
        if (period == Period.DAY) {
            for (h in 0 until 24) {
                val c = Calendar.getInstance().apply { timeInMillis = s.start; add(Calendar.HOUR_OF_DAY, h) }
                val a = c.timeInMillis
                c.add(Calendar.HOUR_OF_DAY, 1)
                out.add(if (a > now || c.timeInMillis <= first) null else Span(a, c.timeInMillis))
            }
        } else {
            var d = s.start
            while (d < s.end) {
                val e = Day.add(d, 1)
                out.add(if (d > now || e <= first) null else Span(d, e))
                d = e
            }
        }
        return out
    }

    fun nursingMinutes(b: Span, side: Side, now: Long) =
        Tracker.feeds.sumOf { f -> f.segments.filter { it.side == side }.sumOf { b.overlap(it.start, it.end ?: now) } } / 60_000.0
}

class InsightsScreen(activity: MainActivity) : Screen(activity) {
    private var tab = InsightTab.FEEDING
    private var period = Period.WEEK
    private var anchor = System.currentTimeMillis()
    private val column = activity.vbox()
    private val titleView = activity.label("", 17f, 600).apply { gravity = Gravity.CENTER }
    private val next = activity.button("", iconRes = R.drawable.ic_chevron_right) { move(1) }

    override val view: View = activity.vbox().apply {
        add(activity.titleBar("Insights"), MATCH, WRAP)
        val controls = activity.vbox()
        controls.setPadding(activity.dp(20), 0, activity.dp(20), 0)
        controls.add(Segmented(activity, InsightTab.entries.map { it to it.title }, tab) { tab = it; refresh() }, MATCH, WRAP, top = 4)
        controls.add(Segmented(activity, Period.entries.map { it to it.title }, period) { period = it; anchor = System.currentTimeMillis(); refresh() }, MATCH, WRAP, top = 10)
        val nav = activity.hbox()
        val prev = activity.button("", iconRes = R.drawable.ic_chevron_left) { move(-1) }
        prev.contentDescription = "Previous"
        next.contentDescription = "Next"
        nav.add(prev, WRAP, WRAP)
        nav.add(titleView, 0, WRAP, weight = 1f)
        nav.add(next, WRAP, WRAP)
        controls.add(nav, MATCH, WRAP, top = 10, bottom = 4)
        add(controls, MATCH, WRAP)
        val scroll = ScrollView(activity)
        column.setPadding(activity.dp(20), 0, activity.dp(20), activity.dp(40))
        scroll.addView(column)
        add(scroll, MATCH, 0, weight = 1f)
    }

    private fun move(n: Int) {
        val target = Stats.shift(period, anchor, n)
        if (Stats.span(period, target).start > System.currentTimeMillis()) return
        anchor = target
        refresh()
    }

    override fun refresh() {
        val a = activity
        val now = System.currentTimeMillis()
        val span = Stats.span(period, anchor)
        val prevSpan = Stats.span(period, Stats.shift(period, anchor, -1))
        titleView.text = Stats.title(period, span)
        next.setEnabledLook(span.end <= now)
        column.removeAllViews()
        val s = Stats.summary(span, now)
        val p = Stats.summary(prevSpan, now)
        val buckets = Stats.buckets(period, span, now)
        if (buckets.all { it == null }) {
            column.add(a.secondary("Nothing logged in this period.", 15f), MATCH, WRAP, top = 24)
            return
        }
        // Per day for weeks and months; plain totals for a single day.
        val perDay = period != Period.DAY
        val per = if (perDay) " a day" else ""
        fun rate(v: Double, sum: Stats.Summary) = if (perDay) v / sum.days else v
        val grid = StatGrid(a)
        val vs = "vs ${period.previousName}"
        when (tab) {
            InsightTab.FEEDING -> {
                grid.stat("Feeds$per", Units.num(rate(s.feeds.toDouble(), s), 1), "$vs: ${Units.num(rate(p.feeds.toDouble(), p), 1)}",
                    if (s.bottles > 0) "${s.nursing} nursing, ${s.bottles} bottles" else null)
                grid.stat("Nursing time$per", Fmt.duration(rate(s.nursingSec, s)), "$vs: ${Fmt.duration(rate(p.nursingSec, p))}")
                grid.stat("Average nursing", s.avgFeedSec?.let { Fmt.duration(it) } ?: "—", "$vs: ${p.avgFeedSec?.let { Fmt.duration(it) } ?: "—"}")
                grid.stat("Average gap", s.avgGapSec?.let { Fmt.duration(it) } ?: "—", "start to start")
                grid.stat("Longest stretch", s.longestStretchSec?.let { Fmt.duration(it) } ?: "—", "between feeds")
                if (s.bottleML > 0 || p.bottleML > 0) grid.stat("Bottles$per", Units.volume(rate(s.bottleML, s)), "$vs: ${Units.volume(rate(p.bottleML, p))}")
                if (s.pumpedML > 0 || p.pumpedML > 0) grid.stat("Pumped$per", Units.volume(rate(s.pumpedML, s)), "$vs: ${Units.volume(rate(p.pumpedML, p))}")
            }
            InsightTab.DIAPERS -> {
                grid.stat("Diapers$per", Units.num(rate(s.diapers.toDouble(), s), 1), "$vs: ${Units.num(rate(p.diapers.toDouble(), p), 1)}")
                grid.stat("Pee$per", Units.num(rate(s.pee.toDouble(), s), 1), "$vs: ${Units.num(rate(p.pee.toDouble(), p), 1)}")
                grid.stat("Poop$per", Units.num(rate(s.poop.toDouble(), s), 1), "$vs: ${Units.num(rate(p.poop.toDouble(), p), 1)}")
                grid.stat("Longest without poop", s.longestPoopGapSec?.let { Fmt.duration(it) } ?: "—", "ending in this period")
            }
            InsightTab.CARE -> {
                grid.stat("Tummy time$per", Fmt.duration(rate(s.tummySec, s)), "$vs: ${Fmt.duration(rate(p.tummySec, p))}")
                grid.stat("Sessions", "${s.tummySessions}", "$vs: ${p.tummySessions}")
                grid.stat("Longest session", s.longestTummySec?.let { Fmt.duration(it) } ?: "—", null)
                grid.stat("Baths", "${s.baths}", "$vs: ${p.baths}")
            }
        }
        column.add(grid, MATCH, WRAP, top = 8)
        if (perDay) column.add(a.secondary("Per-day figures divide by the ${Units.num(s.days, 1)} days so far in this period.", 12f), MATCH, WRAP, top = 6)

        val labels = labels(buckets, span)
        fun chart(title: String, unit: (Double) -> String, vararg series: Pair<String, (Span) -> Double>, colors: IntArray) {
            column.addHairline(top = 22)
            column.add(a.label(title, 17f, 600), MATCH, WRAP, top = 18)
            val legend = a.hbox()
            series.forEachIndexed { i, (name, _) ->
                if (series.size > 1) {
                    legend.add(Dot(a, colors[i], 8), WRAP, WRAP, end = 5)
                    legend.add(a.secondary(name), WRAP, WRAP, end = 14)
                }
            }
            val readout = a.secondary(if (perDay) "By day. Tap a bar for its values." else "By hour. Tap a bar for its values.")
            column.add(legend, MATCH, WRAP, top = 4)
            column.add(readout, MATCH, WRAP, top = 2)
            val values = series.map { (_, f) -> buckets.map { b -> b?.let(f) } }
            column.add(BarChart(a, labels, values, colors, unit) { i ->
                readout.text = if (i == null) "" else {
                    val head = if (perDay) Fmt.dayTitle(buckets[i]!!.start) else Fmt.hour(buckets[i]!!.start)
                    head + ": " + series.indices.joinToString(", ") { k -> "${series[k].first.lowercase()} ${unit(values[k][i] ?: 0.0)}" }
                }
            }, MATCH, 170, top = 10)
        }
        val count: (Double) -> String = { Units.num(it, 1) }
        val minutes: (Double) -> String = { Fmt.duration(it * 60) }
        val volume: (Double) -> String = { Units.volume(it) }
        when (tab) {
            InsightTab.FEEDING -> {
                chart("Feeds", count,
                    "Nursing" to { b -> Tracker.feeds.count { it.start in b }.toDouble() },
                    "Bottles" to { b -> Tracker.events.count { it.kind == EventKind.BOTTLE && !it.isRunning && it.date in b }.toDouble() },
                    colors = intArrayOf(Theme.ink, Theme.bottle))
                chart("Time on each side", minutes,
                    "Left" to { b -> Stats.nursingMinutes(b, Side.LEFT, now) },
                    "Right" to { b -> Stats.nursingMinutes(b, Side.RIGHT, now) },
                    colors = intArrayOf(Theme.left, Theme.right))
                if (s.bottleML > 0 || s.pumpedML > 0) chart("Volume", volume,
                    "Bottles" to { b -> Tracker.events.filter { it.kind == EventKind.BOTTLE && it.date in b }.sumOf { it.amountML ?: 0.0 } },
                    "Pumped" to { b -> Tracker.events.filter { it.kind == EventKind.PUMP && it.date in b }.sumOf { it.pumpedML } },
                    colors = intArrayOf(Theme.bottle, Theme.pump))
                if (s.nursingSec > 0) {
                    column.addHairline(top = 22)
                    column.add(a.label("Left and right", 17f, 600), MATCH, WRAP, top = 18)
                    val pct = (s.leftSec / s.nursingSec * 100).toInt()
                    column.add(a.secondary("Left $pct%, right ${100 - pct}% of nursing time"), MATCH, WRAP, top = 2)
                    column.add(SideRunBar(a, listOf(SideRun(Side.LEFT, s.leftSec), SideRun(Side.RIGHT, s.rightSec))), MATCH, 30, top = 10)
                }
            }
            InsightTab.DIAPERS -> chart("Diapers", count,
                "Pee" to { b -> Tracker.diapers.count { it.pee && it.date in b }.toDouble() },
                "Poop" to { b -> Tracker.diapers.count { it.poop && it.date in b }.toDouble() },
                colors = intArrayOf(Theme.pee, Theme.poop))
            InsightTab.CARE -> chart("Tummy time", minutes,
                "Tummy time" to { b -> Tracker.events.filter { it.kind == EventKind.TUMMY_TIME && !it.isRunning && it.date in b }.sumOf { it.elapsed() } / 60 },
                colors = intArrayOf(Theme.ink))
        }
    }

    private fun labels(buckets: List<Span?>, span: Span): List<String> = when (period) {
        Period.DAY -> (0 until 24).map { h -> if (h % 6 == 0) Fmt.hour(span.start + h * 3_600_000L) else "" }
        Period.WEEK -> (0 until buckets.size).map { Fmt.weekdayShort(Day.add(span.start, it)) }
        Period.MONTH -> (0 until buckets.size).map { i -> val d = i + 1; if (d == 1 || d % 7 == 0) "$d" else "" }
    }
}

/** Two columns of figures: label, big value, and a comparison under it. */
class StatGrid(context: Context) : LinearLayout(context) {
    private var row: LinearLayout? = null

    init { orientation = VERTICAL }

    fun stat(label: String, value: String, compare: String?, extra: String? = null) {
        val c = context
        val r = row?.takeIf { it.childCount < 2 } ?: c.hbox(Gravity.TOP).also { row = it; add(it, MATCH, WRAP, top = 14) }
        val cell = c.vbox()
        cell.add(c.secondary(label), MATCH, WRAP)
        cell.add(c.figure(value, 24f), MATCH, WRAP)
        extra?.let { cell.add(c.label(it, 12f, color = Theme.secondary), MATCH, WRAP) }
        compare?.let { cell.add(c.label(it, 12f, color = Theme.tertiary), MATCH, WRAP) }
        cell.contentDescription = listOfNotNull(label, value, compare, extra).joinToString(", ")
        r.add(cell, 0, WRAP, weight = 1f)
    }
}

/** Stacked bars. A null bucket wasn't recorded (the future, or before the first log): nothing is drawn. */
class BarChart(
    context: Context, private val labels: List<String>, private val series: List<List<Double?>>, private val colors: IntArray,
    private val unit: (Double) -> String, private val onSelect: (Int?) -> Unit,
) : View(context) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private var selected: Int? = null
    private val n = labels.size
    private val totals = (0 until n).map { i -> series.sumOf { it[i] ?: 0.0 } }
    private val top = niceMax(totals.maxOrNull() ?: 0.0)

    init { contentDescription = "Bar chart" }

    private fun niceMax(v: Double): Double {
        if (v <= 0) return 1.0
        val steps = listOf(1.0, 2.0, 2.5, 5.0, 10.0)
        var mag = 1.0
        while (v / mag > 10) mag *= 10
        while (v / mag < 1) mag /= 10
        return (steps.first { it * mag >= v } * mag)
    }

    override fun onDraw(canvas: Canvas) {
        val axis = dpf(16f)
        val left = dpf(2f)
        val right = dpf(40f)
        val h = height - axis
        val w = width - left - right
        val slot = w / n
        val barW = max(dpf(2f), slot * 0.62f)
        p.typeface = Theme.font(400)
        p.textSize = dpf(10f)
        // Grid
        for (k in 0..2) {
            val v = top * k / 2
            val y = h - (v / top * (h - dpf(6f))).toFloat()
            p.color = Theme.hairline
            canvas.drawRect(left, y, left + w, y + 1, p)
            p.color = Theme.secondary
            canvas.drawText(unit(v), left + w + dpf(4f), y + dpf(3f), p)
        }
        for (i in 0 until n) {
            val x = left + slot * i + (slot - barW) / 2
            var y = h
            if (series.all { it[i] == null }) continue
            for ((k, s) in series.withIndex()) {
                val v = s[i] ?: 0.0
                if (v <= 0) continue
                val bh = (v / top * (h - dpf(6f))).toFloat()
                p.color = if (selected == null || selected == i) colors[k] else Theme.withAlpha(colors[k], 0.35f)
                canvas.drawRoundRect(RectF(x, y - bh, x + barW, y), dpf(2f), dpf(2f), p)
                y -= bh
            }
            if (labels[i].isNotEmpty()) {
                p.color = Theme.secondary
                val tw = p.measureText(labels[i])
                canvas.drawText(labels[i], (x + barW / 2 - tw / 2).coerceIn(0f, width - tw), height - dpf(3f), p)
            }
        }
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        val slot = (width - dpf(42f)) / n
        when (event.action) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE -> {
                parent.requestDisallowInterceptTouchEvent(true)
                val i = ((event.x - dpf(2f)) / slot).toInt().coerceIn(0, n - 1)
                val target = if (series.all { it[i] == null }) null else i
                if (target != selected) { selected = target; haptic(); onSelect(target); invalidate() }
            }
        }
        return true
    }
}
