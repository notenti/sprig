package app.sprig

import android.content.Context
import android.graphics.Color
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.BaseAdapter
import android.widget.ListView
import android.widget.Switch
import android.content.res.ColorStateList
import android.widget.Toast
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

enum class HistoryFilter(val title: String) { ALL("All"), FEEDS("Feeds"), DIAPERS("Diapers"), PUMPING("Pumping"), HEALTH("Health"), CARE("Care") }

/** Counts for a day header: feeds (nursing and bottles), pee and poop. */
fun dayCounts(entries: List<Entry>): Triple<Int, Int, Int> {
    var feeds = 0
    var pee = 0
    var poop = 0
    for (e in entries) when (e) {
        is Entry.OfFeed -> feeds++
        is Entry.OfDiaper -> { if (e.diaper.pee) pee++; if (e.diaper.poop) poop++ }
        is Entry.OfEvent -> if (e.event.kind == EventKind.BOTTLE && !e.event.isRunning) feeds++
    }
    return Triple(feeds, pee, poop)
}

fun allEntries(filter: HistoryFilter = HistoryFilter.ALL): List<Entry> {
    val out = mutableListOf<Entry>()
    if (filter == HistoryFilter.ALL || filter == HistoryFilter.FEEDS) Tracker.feeds.forEach { out.add(Entry.OfFeed(it)) }
    if (filter == HistoryFilter.ALL || filter == HistoryFilter.DIAPERS) Tracker.diapers.forEach { out.add(Entry.OfDiaper(it)) }
    for (e in Tracker.events) {
        val keep = when (filter) {
            HistoryFilter.ALL -> true
            HistoryFilter.FEEDS -> e.kind == EventKind.BOTTLE
            HistoryFilter.DIAPERS -> false
            HistoryFilter.PUMPING -> e.kind == EventKind.PUMP
            HistoryFilter.HEALTH -> e.kind == EventKind.MEDICINE || e.kind == EventKind.TEMPERATURE || e.kind == EventKind.GROWTH
            HistoryFilter.CARE -> e.kind == EventKind.TUMMY_TIME || e.kind == EventKind.BATH
        }
        if (keep) out.add(Entry.OfEvent(e))
    }
    out.sortByDescending { it.date }
    return out
}

class HistoryScreen(activity: MainActivity) : Screen(activity) {
    private var filter = HistoryFilter.ALL
    private val list = ListView(activity)
    private val empty = activity.vbox(Gravity.CENTER)
    private val filterButton = activity.label("All", 15f, 500, Theme.moss)
    private var rows: List<Any> = emptyList() // Long (a day) or Entry

    override val view: View = activity.vbox().apply {
        filterButton.background = activity.fill(Theme.wash, 22f)
        filterButton.pad(14, 10)
        filterButton.onTap { pickFilter() }
        add(activity.titleBar("History", filterButton, activity.toolbarIcon(R.drawable.ic_more, "More") { moreMenu(it) }), MATCH, WRAP)
        val frame = android.widget.FrameLayout(activity)
        frame.add(list, MATCH, MATCH)
        frame.add(empty, MATCH, MATCH)
        add(frame, MATCH, 0, weight = 1f)
    }

    private val adapter = object : BaseAdapter() {
        override fun getCount() = rows.size
        override fun getItem(position: Int) = rows[position]
        override fun getItemId(position: Int) = position.toLong()
        override fun getViewTypeCount() = 2
        override fun getItemViewType(position: Int) = if (rows[position] is Long) 0 else 1
        override fun getView(position: Int, convertView: View?, parent: ViewGroup?): View {
            val item = rows[position]
            return if (item is Long) dayHeader(item) else entryRow(activity, item as Entry).apply { pad(20, 10) }
        }
    }

    init {
        list.adapter = adapter
        list.divider = null
        list.selector = activity.fill(Color.TRANSPARENT, 0f)
        list.setPadding(0, 0, 0, activity.dp(24))
        list.clipToPadding = false
        list.setOnItemClickListener { _, v, pos, _ ->
            v.haptic()
            when (val item = rows[pos]) {
                is Long -> activity.push(DayPage(activity, item))
                is Entry -> openEntry(activity, item)
            }
        }
        list.setOnItemLongClickListener { _, v, pos, _ ->
            val item = rows[pos] as? Entry ?: return@setOnItemLongClickListener false
            showMenu(v, listOf(MenuItem("Delete", R.drawable.ic_delete, destructive = true) {
                confirm(activity, "Delete this entry?", "Delete") { Tracker.delete(item) }
            }))
            true
        }
        val mark = SprigMarkView(activity)
        empty.add(mark, 64, 64)
        empty.add(activity.label("Nothing logged yet", 20f, 600), WRAP, WRAP, top = 12)
        empty.add(activity.secondary("Everything you log shows up here.", 15f), WRAP, WRAP, top = 4)
    }

    private fun dayHeader(day: Long): View {
        val ctx: Context = activity
        val row = ctx.hbox()
        row.setPadding(ctx.dp(20), ctx.dp(18), ctx.dp(20), ctx.dp(6))
        row.add(ctx.label(Fmt.dayTitle(day), 17f, 600), 0, WRAP, weight = 1f)
        val entries = rows.filterIsInstance<Entry>().filter { Day.start(it.date) == day }
        val (f, p, o) = dayCounts(entries)
        row.add(ctx.daySummary(f, p, o), WRAP, WRAP)
        row.add(ctx.icon(R.drawable.ic_chevron_right, Theme.tertiary, 16), WRAP, WRAP, start = 4)
        return row
    }

    override fun refresh() {
        val entries = allEntries(filter)
        val out = mutableListOf<Any>()
        var day = Long.MIN_VALUE
        for (e in entries) {
            val d = Day.start(e.date)
            if (d != day) { out.add(d); day = d }
            out.add(e)
        }
        rows = out
        filterButton.text = filter.title
        empty.visibility = if (rows.isEmpty()) View.VISIBLE else View.GONE
        adapter.notifyDataSetChanged()
    }

    private fun pickFilter() {
        showMenu(filterButton, HistoryFilter.entries.map { f ->
            MenuItem(f.title, if (f == filter) R.drawable.ic_check else null, Theme.moss) { filter = f; refresh() }
        })
    }

    private fun moreMenu(anchor: View) {
        showMenu(anchor, listOf(
            MenuItem("Export CSV", R.drawable.ic_share) { exportCSV() },
            MenuItem("Import CSV", R.drawable.ic_add) { importCSV() },
        ))
    }

    /** Reads a Sprig CSV (from either app), shows what it would add, and adds it on confirmation. */
    private fun importCSV() {
        activity.openDocument { uri ->
            val text = try {
                activity.contentResolver.openInputStream(uri)?.use { it.readBytes().toString(Charsets.UTF_8) } ?: ""
            } catch (t: Throwable) {
                Toast.makeText(activity, "Couldn't read that file.", Toast.LENGTH_LONG).show(); return@openDocument
            }
            val batch = try { Csv.parse(text) } catch (t: Throwable) {
                Toast.makeText(activity, "That doesn't look like a Sprig export.", Toast.LENGTH_LONG).show(); return@openDocument
            }
            if (batch.isEmpty) {
                Toast.makeText(activity, if (batch.duplicates > 0) "Everything in that file is already in Sprig." else "Nothing to import in that file.",
                    Toast.LENGTH_LONG).show()
                return@openDocument
            }
            val parts = listOfNotNull(
                batch.feeds.size.takeIf { it > 0 }?.let { "$it ${if (it == 1) "feed" else "feeds"}" },
                batch.diapers.size.takeIf { it > 0 }?.let { "$it ${if (it == 1) "diaper" else "diapers"}" },
                batch.events.size.takeIf { it > 0 }?.let { "$it other ${if (it == 1) "entry" else "entries"}" },
            )
            val notes = mutableListOf<String>()
            if (batch.duplicates > 0) notes.add("${batch.duplicates} already in Sprig will be skipped.")
            if (batch.skipped > 0) notes.add("${batch.skipped} rows can't be read and will be skipped.")
            notes.add("Diaper amounts aren't in CSV exports, so imported diapers have none.")
            android.app.AlertDialog.Builder(activity)
                .setTitle("Add ${parts.joinToString(", ")}?")
                .setMessage(notes.joinToString("\n\n"))
                .setPositiveButton("Import") { _, _ -> Tracker.importEntries(batch); Toast.makeText(activity, "Imported", Toast.LENGTH_SHORT).show() }
                .setNegativeButton("Cancel", null)
                .show()
        }
    }

    private fun exportCSV() {
        val csv = Csv.export()
        val stamp = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        activity.createDocument("sprig-export-$stamp.csv", "text/csv") { uri ->
            try {
                activity.contentResolver.openOutputStream(uri)?.use { it.write(csv.toByteArray()) }
                Toast.makeText(activity, "Exported", Toast.LENGTH_SHORT).show()
            } catch (t: Throwable) {
                Toast.makeText(activity, "Couldn't export: ${t.message}", Toast.LENGTH_LONG).show()
            }
        }
    }
}

/** The same columns as the iOS export, so the two read alike. */
object Csv {
    fun export(): String {
        val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US)
        fun t(ms: Long) = iso.format(Date(ms))
        fun esc(s: String) = "\"" + s.replace("\"", "\"\"") + "\""
        fun n(v: Double?) = v?.let { String.format(Locale.US, "%.2f", it) } ?: ""
        val rows = mutableListOf(
            "type,start,end,left_minutes,right_minutes,first_side,pee,poop,note," +
                "amount_ml,left_ml,right_ml,contents,medicine,dose,temperature_c,method,weight_kg,length_cm,head_cm," +
                "poop_color,poop_consistency"
        )
        for (f in Tracker.feeds.filter { !it.isActive }) {
            rows.add(listOf(
                "feed", t(f.start), t(f.end ?: f.start),
                String.format(Locale.US, "%.1f", f.seconds(Side.LEFT) / 60), String.format(Locale.US, "%.1f", f.seconds(Side.RIGHT) / 60),
                f.firstSide?.raw ?: "", "", "", esc(f.note),
            ).joinToString(","))
        }
        for (d in Tracker.diapers) {
            rows.add(listOf(
                "diaper", t(d.date), "", "", "", "", if (d.pee) "1" else "0", if (d.poop) "1" else "0", esc(d.note),
                "", "", "", "", "", "", "", "", "", "", "", d.poopColor?.raw ?: "", d.poopConsistency?.raw ?: "",
            ).joinToString(","))
        }
        for (e in Tracker.events) {
            val end = e.durationSeconds?.let { t(e.date + (it * 1000).toLong()) } ?: ""
            rows.add(listOf(
                e.kind.raw, t(e.date), end, "", "", "", "", "", esc(e.note),
                n(e.amountML), n(e.leftML), n(e.rightML), e.contents?.raw ?: "", esc(e.name), esc(e.dose),
                n(e.temperatureC), e.method?.raw ?: "", n(e.weightKG), n(e.lengthCM), n(e.headCM),
            ).joinToString(","))
        }
        return rows.joinToString("\n")
    }

    /** What an import would add. */
    class Batch(val feeds: List<Feed>, val diapers: List<Diaper>, val events: List<Event>, val duplicates: Int, val skipped: Int) {
        val isEmpty get() = feeds.isEmpty() && diapers.isEmpty() && events.isEmpty()
    }

    /** Splits CSV text into rows of fields (quoted fields may hold commas, quotes and newlines). */
    fun rows(text: String): List<List<String>> {
        val out = mutableListOf<List<String>>()
        var row = mutableListOf<String>()
        val field = StringBuilder()
        var quoted = false
        var i = 0
        while (i < text.length) {
            val c = text[i]
            if (quoted) {
                if (c == '"') {
                    if (i + 1 < text.length && text[i + 1] == '"') { field.append('"'); i++ } else quoted = false
                } else field.append(c)
            } else when (c) {
                '"' -> quoted = true
                ',' -> { row.add(field.toString()); field.setLength(0) }
                '\r' -> {}
                '\n' -> { row.add(field.toString()); field.setLength(0); out.add(row); row = mutableListOf() }
                else -> field.append(c)
            }
            i++
        }
        if (field.isNotEmpty() || row.isNotEmpty()) { row.add(field.toString()); out.add(row) }
        return out
    }

    /**
     * Reads a Sprig export into new entries. Rows already in Sprig (same kind, same start to the
     * second) are left out, as are timers still running on the other phone and rows it can't read.
     */
    fun parse(text: String): Batch {
        val all = rows(text.removePrefix("\uFEFF"))
        val header = all.firstOrNull()?.map { it.trim() } ?: error("empty")
        require("type" in header && "start" in header) { "not a Sprig export" }
        val col = header.withIndex().associate { it.value to it.index }
        fun key(type: String, ms: Long) = "$type|${ms / 1000}"
        val existing = HashSet<String>()
        Tracker.feeds.forEach { existing.add(key("feed", it.start)) }
        Tracker.diapers.forEach { existing.add(key("diaper", it.date)) }
        Tracker.events.forEach { existing.add(key(it.kind.raw, it.date)) }
        val feeds = mutableListOf<Feed>()
        val diapers = mutableListOf<Diaper>()
        val events = mutableListOf<Event>()
        var dup = 0
        var skipped = 0
        for (r in all.drop(1)) {
            if (r.all { it.isBlank() }) continue
            fun f(name: String) = col[name]?.let { r.getOrNull(it) }?.trim() ?: ""
            fun d(name: String) = f(name).toDoubleOrNull()
            fun t(name: String): Long? = f(name).takeIf { it.isNotEmpty() }?.let {
                try { java.time.OffsetDateTime.parse(it).toInstant().toEpochMilli() } catch (e: Exception) { null }
            }
            val type = f("type")
            val start = t("start")
            if (start == null) { skipped++; continue }
            if (!existing.add(key(type, start))) { dup++; continue }
            when (type) {
                "feed" -> {
                    val first = Side.of(f("first_side").ifEmpty { "left" })
                    val mins = mapOf(Side.LEFT to (d("left_minutes") ?: 0.0), Side.RIGHT to (d("right_minutes") ?: 0.0))
                    val feed = Feed(start = start, note = f("note"))
                    var at = start
                    for (side in listOf(first, first.other)) {
                        val ms = ((mins[side] ?: 0.0) * 60_000).toLong()
                        if (ms <= 0) continue
                        feed.segments.add(Segment(side = side, start = at, end = at + ms))
                        at += ms
                    }
                    if (feed.segments.isEmpty()) { skipped++; continue }
                    // Keep the exported end (it includes pauses) when it's sensible.
                    feed.end = t("end")?.takeIf { it >= at } ?: at
                    feeds.add(feed)
                }
                "diaper" -> {
                    val pee = f("pee") == "1"
                    val poop = f("poop") == "1"
                    if (!pee && !poop) { skipped++; continue }
                    diapers.add(Diaper(date = start, pee = pee, poop = poop, note = f("note"),
                        poopColor = if (poop) PoopColor.of(f("poop_color")) else null,
                        poopConsistency = if (poop) PoopConsistency.of(f("poop_consistency")) else null))
                }
                else -> {
                    val kind = EventKind.of(type)
                    if (kind == null) { skipped++; continue }
                    val end = t("end")
                    val e = Event(kind = kind, date = start, note = f("note"),
                        amountML = d("amount_ml"), contents = BottleContents.of(f("contents")),
                        leftML = d("left_ml"), rightML = d("right_ml"),
                        durationSeconds = end?.let { (it - start) / 1000.0 },
                        name = f("medicine"), dose = f("dose"), temperatureC = d("temperature_c"),
                        method = TemperatureMethod.of(f("method")),
                        weightKG = d("weight_kg"), lengthCM = d("length_cm"), headCM = d("head_cm"))
                    // A timer still running on the other phone isn't finished: leave it there.
                    if (e.isRunning) { skipped++; continue }
                    events.add(e)
                }
            }
        }
        return Batch(feeds, diapers, events, dup, skipped)
    }
}

/** One day, midnight to midnight: its ribbon and every entry. Arrows move a day at a time. */
class DayPage(activity: MainActivity, private var day: Long) : Page(activity, "") {
    override fun refresh() {
        body.removeAllViews()
        val a = activity
        setTitle(Fmt.dayTitle(day))
        val nav = a.hbox()
        val prev = a.button("", iconRes = R.drawable.ic_chevron_left) { day = Day.add(day, -1); refresh() }
        prev.contentDescription = "Previous day"
        nav.add(prev, WRAP, WRAP)
        val entries = allEntries().filter { Day.start(it.date) == day }
        val (f, p, o) = dayCounts(entries)
        val mid = a.hbox(Gravity.CENTER)
        mid.add(a.daySummary(f, p, o, 15f), WRAP, WRAP)
        nav.add(mid, 0, WRAP, weight = 1f)
        val next = a.button("", iconRes = R.drawable.ic_chevron_right) { day = Day.add(day, 1); refresh() }
        next.contentDescription = "Next day"
        next.setEnabledLook(day < Day.start(System.currentTimeMillis()))
        nav.add(next, WRAP, WRAP)
        body.add(nav, MATCH, WRAP, top = 4, bottom = 16)
        if (entries.isEmpty()) {
            body.add(a.secondary("Nothing logged this day.", 15f), MATCH, WRAP, top = 12)
            return
        }
        val feeds = entries.filterIsInstance<Entry.OfFeed>().map { it.feed }
        val diapers = entries.filterIsInstance<Entry.OfDiaper>().map { it.diaper }
        val events = entries.filterIsInstance<Entry.OfEvent>().map { it.event }
        body.add(DayRibbon(a, day, feeds, diapers, events) {}, MATCH, 44, bottom = 12)
        // Oldest first, like reading a day.
        var lastFeedEnd: Long? = null
        for (e in entries.sortedBy { it.date }) {
            val isFeed = e is Entry.OfFeed || (e is Entry.OfEvent && e.event.kind == EventKind.BOTTLE)
            if (isFeed && lastFeedEnd != null) {
                body.add(a.secondary("${Fmt.duration((e.date - lastFeedEnd) / 1000.0)} since the last feed", 12f).apply {
                    setPadding(a.dp(44), 0, 0, 0)
                }, MATCH, WRAP)
            }
            if (isFeed) lastFeedEnd = when (e) {
                is Entry.OfFeed -> e.feed.end ?: System.currentTimeMillis()
                else -> e.date + ((e as Entry.OfEvent).event.durationSeconds ?: 0.0).toLong() * 1000
            }
            val row = entryRow(a, e)
            row.onTap { openEntry(a, e) }
            body.add(row, MATCH, WRAP)
        }
    }

    init { refresh() }
}

class SettingsScreen(activity: MainActivity) : Screen(activity) {
    private val column = activity.vbox()
    override val view: View = activity.vbox().apply {
        add(activity.titleBar("Settings"), MATCH, WRAP)
        val scroll = android.widget.ScrollView(activity)
        column.setPadding(activity.dp(20), 0, activity.dp(20), activity.dp(40))
        scroll.addView(column)
        add(scroll, MATCH, 0, weight = 1f)
    }

    private fun title(t: String) = column.add(activity.label(t, 13f, 500, Theme.secondary), MATCH, WRAP, top = 26, bottom = 2)
    private fun note(t: String) = column.add(activity.label(t, 13f, color = Theme.secondary), MATCH, WRAP, top = 6)

    private fun toggle(title: String, on: Boolean, iconRes: Int? = null, iconColor: Int = Theme.ink, set: (Boolean) -> Unit): View {
        val a = activity
        val row = a.hbox()
        row.minimumHeight = a.dp(52)
        if (iconRes != null) row.add(a.icon(iconRes, iconColor, 20), WRAP, WRAP, end = 14)
        row.add(a.label(title), 0, WRAP, weight = 1f)
        val s = Switch(a)
        s.isChecked = on
        val states = arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf())
        s.thumbTintList = ColorStateList(states, intArrayOf(Theme.moss, if (Theme.dark) Theme.stone else Color.WHITE))
        s.trackTintList = ColorStateList(states, intArrayOf(Theme.withAlpha(Theme.moss, 0.5f), Theme.hairline))
        s.setOnCheckedChangeListener { v, checked -> v.haptic(); set(checked) }
        s.contentDescription = title
        row.add(s, WRAP, WRAP)
        row.setOnClickListener { s.toggle() }
        return row
    }

    override fun refresh() {
        val a = activity
        column.removeAllViews()

        title("Baby")
        val birth = Prefs.birthDate
        if (birth > 0) {
            column.add(DateTimeRow(a, "Birth date", birth, dateOnly = true) { Prefs.birthDate = it }, MATCH, WRAP)
        } else {
            column.add(a.formRow("Birth date", a.button("Add birth date", ButtonStyle.TINTED) {
                Prefs.birthDate = Day.start(System.currentTimeMillis()); refresh()
            }), MATCH, WRAP)
        }
        column.addHairline()
        column.add(a.formRow("Sex", Segmented(a, listOf("" to "Not set", "girl" to "Girl", "boy" to "Boy"), Prefs.sex) { Prefs.sex = it }
            .also { it.minimumWidth = a.dp(220) }), MATCH, WRAP)
        note("Used only to compare growth with the WHO charts. Stays on this phone.")

        title("Units")
        column.add(Segmented(a, listOf("automatic" to "Automatic", "metric" to "Metric", "us" to "US"), Prefs.unitSystem) {
            Prefs.unitSystem = it; refresh()
        }, MATCH, WRAP, top = 8)
        val names = if (Units.usesMetric) "mL, kg, cm and °C" else "oz, lb, inches and °F"
        note(if (Prefs.unitSystem == "automatic") "Following this phone's region: $names." else "Bottles, weights and temperatures show in $names.")

        title("Show on Today")
        val kinds = Prefs.todayKinds
        Prefs.todayOptionalKinds.forEachIndexed { i, k ->
            if (i > 0) column.addHairline(start = 34)
            column.add(toggle(k.title, k in kinds, k.icon, Theme.kind(k)) { on ->
                Prefs.todayKinds = if (on) Prefs.todayKinds + k else Prefs.todayKinds - k
            }, MATCH, WRAP)
        }
        note("Feed and Diaper are always there. Hidden ones are still in the + menu, and show on Today on a day you log them.")

        title("Widget")
        column.add(toggle("Ask for amount", Prefs.widgetAsksAmount) { Prefs.widgetAsksAmount = it; refresh() }, MATCH, WRAP)
        note(if (Prefs.widgetAsksAmount) "Tapping Pee or Poop on the widget opens Sprig so you can set the time and pick small, medium or large."
            else "Tapping Pee or Poop on the widget logs it right away, with no amount. Turn this on to pick the time and amount first.")

        title("Your data")
        note("Everything stays on this phone: no account, no cloud, no analytics. History › Export CSV saves a copy wherever you choose.")
        val version = try { a.packageManager.getPackageInfo(a.packageName, 0).versionName } catch (t: Throwable) { "" }
        column.add(a.label("Sprig $version for Android", 13f, color = Theme.tertiary), MATCH, WRAP, top = 24)
    }
}
