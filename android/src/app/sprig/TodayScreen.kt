package app.sprig

import android.content.Context
import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import kotlin.math.max

class TodayScreen(activity: MainActivity) : Screen(activity) {
    private val ctx: Context = activity
    private val scroll = ScrollView(activity)
    private val column = activity.vbox()
    override val view: View = activity.vbox().apply {
        add(activity.titleBar("Today", activity.toolbarIcon(R.drawable.ic_add, "Add") { addMenu(it) }), MATCH, WRAP)
        add(scroll, MATCH, 0, weight = 1f)
    }
    /** Text that changes every second while something runs, or every minute otherwise. */
    private val tickers = mutableListOf<() -> Unit>()
    private var showAll = false
    private var logRows = mutableMapOf<String, View>()

    init {
        column.setPadding(activity.dp(20), 0, activity.dp(20), activity.dp(32))
        scroll.addView(column)
    }

    override fun tick() = tickers.forEach { it() }

    override fun refresh() {
        tickers.clear()
        column.removeAllViews()
        logRows.clear()
        val now = System.currentTimeMillis()
        val active = Tracker.activeFeed()
        val lastFeed = Tracker.lastFinishedFeed()
        val runningBottle = Tracker.runningBottle()
        val lastBottle = Tracker.lastEvent(EventKind.BOTTLE)

        column.add(sinceStrip(active, lastFeed, lastBottle, runningBottle), MATCH, WRAP, top = 12, bottom = 20)
        column.addHairline()
        val feed = when {
            active != null -> nursingActive(active, lastFeed)
            runningBottle != null -> bottleActive(runningBottle)
            else -> feedIdle(lastFeed, lastBottle)
        }
        column.add(feed, MATCH, WRAP, top = 24, bottom = 24)
        column.addHairline()
        column.add(diaperSection(), MATCH, WRAP, top = 24, bottom = 24)
        column.addHairline()

        val chosen = Prefs.todayKinds
        val todayEvents = Tracker.events.filter { Day.isToday(it.date) }
        val logged = todayEvents.map { it.kind }.toSet()
        val tummyRunning = Tracker.runningTummyTime() != null
        for (kind in Prefs.todayOptionalKinds) {
            if (kind !in chosen && kind !in logged && !(kind == EventKind.TUMMY_TIME && tummyRunning)) continue
            column.add(if (kind == EventKind.TUMMY_TIME) tummySection(todayEvents) else quickSection(kind), MATCH, WRAP)
            column.addHairline()
        }
        column.add(logSection(now), MATCH, WRAP, top = 24)
        tick()
    }

    // MARK: + menu

    private fun addMenu(anchor: View) {
        val items = mutableListOf(
            MenuItem("Add past feed", R.drawable.ic_feed) { activity.push(FeedEditor(activity, null)) },
            MenuItem("Add diaper", R.drawable.ic_pee, Theme.pee) { activity.push(DiaperEditor(activity, null, DiaperKind.PEE)) },
        )
        for (k in EventKind.entries) {
            items.add(MenuItem("Add ${k.title.lowercase()}", k.icon, Theme.kind(k)) { openNewEvent(k) })
        }
        showMenu(anchor, items)
    }

    private fun openNewEvent(kind: EventKind) = activity.push(EventEditor.forNew(activity, kind))

    // MARK: Since strip

    private fun sinceStrip(active: Feed?, lastFeed: Feed?, lastBottle: Event?, runningBottle: Event?): View {
        val row = ctx.hbox(Gravity.TOP)
        val feedingNow = active != null || runningBottle != null
        val bottleIsLatest = active == null && lastBottle != null && lastBottle.date > (lastFeed?.end ?: Long.MIN_VALUE)
        val lastFedAt = if (bottleIsLatest) lastBottle?.date else lastFeed?.end

        val feedCaption = ctx.hbox()
        feedCaption.add(ctx.secondary(when {
            active != null -> "Feeding"
            runningBottle != null -> "Bottle"
            bottleIsLatest -> "Since bottle"
            else -> "Since feed"
        }), WRAP, WRAP)
        val side = active?.let { it.runningSide ?: it.lastSide } ?: lastFeed?.lastSide
        if (!bottleIsLatest && (runningBottle == null || active != null) && side != null) {
            feedCaption.add(ctx.secondary(" · "), WRAP, WRAP)
            feedCaption.add(CupsView.side(ctx, side, 10), WRAP, WRAP)
        }
        val feedValue = ctx.figure("", 22f, color = if (feedingNow) Theme.live else Theme.ink)
        tickers.add { feedValue.text = if (feedingNow) "Now" else Fmt.since(lastFedAt) }

        val lastPee = Tracker.diapers.firstOrNull { it.pee }?.date
        val lastPoop = Tracker.diapers.firstOrNull { it.poop }?.date
        val peeValue = ctx.figure("", 22f)
        val poopValue = ctx.figure("", 22f)
        tickers.add { peeValue.text = Fmt.since(lastPee); poopValue.text = Fmt.since(lastPoop) }

        fun column(value: TextView, caption: View): LinearLayout = ctx.vbox().apply {
            add(value, MATCH, WRAP)
            add(caption, WRAP, WRAP, top = 2)
        }
        fun glyphCaption(res: Int, color: Int, text: String, size: Int) = ctx.hbox().apply {
            add(ctx.icon(res, color, size), WRAP, WRAP, end = 4)
            add(ctx.secondary(text), WRAP, WRAP)
        }
        row.add(column(feedValue, feedCaption), 0, WRAP, weight = 1f)
        row.add(ctx.hairline(), 1, MATCH, start = 12, end = 14)
        row.add(column(peeValue, glyphCaption(R.drawable.ic_pee, Theme.pee, "Since pee", 13)), 0, WRAP, weight = 1f)
        row.add(ctx.hairline(), 1, MATCH, start = 12, end = 14)
        row.add(column(poopValue, glyphCaption(R.drawable.ic_poop, Theme.poop, "Since poop", 9)), 0, WRAP, weight = 1f)
        return row
    }

    // MARK: Feed, idle

    private fun feedIdle(lastFeed: Feed?, lastBottle: Event?): View {
        val box = ctx.vbox()
        box.add(ctx.sectionHeader("Feed", R.drawable.ic_feed, Theme.ink), MATCH, WRAP)
        val caption = ctx.secondary("")
        tickers.add {
            caption.text = when {
                lastBottle != null && lastBottle.date >= (lastFeed?.end ?: Long.MIN_VALUE) -> {
                    val contents = lastBottle.contents?.let { " of ${it.title.lowercase()}" } ?: ""
                    "${lastBottle.amountML?.let { Units.volume(it) } ?: "Bottle"}$contents · ${Fmt.ago(lastBottle.date)}"
                }
                lastFeed != null -> "Nursed ${Fmt.duration(lastFeed.totalSeconds())} · ${Fmt.ago(lastFeed.end ?: lastFeed.start)}"
                else -> "Not logged yet"
            }
        }
        box.add(caption, MATCH, WRAP, top = 2)

        if (lastFeed != null) {
            box.add(SideRunBar(ctx, lastFeed.runs()), MATCH, 30, top = 16)
            val first = lastFeed.firstSide
            val last = lastFeed.lastSide
            if (first != null && last != null) {
                box.add(ctx.secondary(if (first == last) "Started and finished ${first.title}" else "Started ${first.title}, finished ${last.title}"),
                    MATCH, WRAP, top = 6)
            }
        }

        val next = lastFeed?.nextStartSide ?: Side.LEFT
        val buttons = ctx.hbox(Gravity.FILL_VERTICAL)
        // The suggested side: a big solid button.
        val start = ctx.hbox()
        start.background = ctx.fill(Theme.side(next), pressColor = Theme.withAlpha(Theme.paper, 0.25f))
        start.pad(14, 8)
        start.minimumHeight = ctx.dp(60)
        start.add(ctx.icon(R.drawable.ic_play, Theme.paper, 18), WRAP, WRAP, end = 10)
        val words = ctx.vbox()
        words.add(ctx.label("Start ${next.title}", 17f, 600, Theme.paper, lines = 1), WRAP, WRAP)
        words.add(ctx.label(if (lastFeed == null) "First feed" else "Up next", 13f, color = Theme.withAlpha(Theme.paper, 0.85f)), WRAP, WRAP)
        start.add(words, 0, WRAP, weight = 1f)
        start.contentDescription = "Start ${next.title.lowercase()} side, suggested next"
        start.onTap { startSide(next) }
        buttons.add(start, 0, MATCH, weight = 1f)

        val other = smallTile(CupsView.side(ctx, next.other, 18), next.other.title, Theme.side(next.other)) { startSide(next.other) }
        other.contentDescription = "Start ${next.other.title.lowercase()} side instead"
        buttons.add(other, 72, MATCH, start = 10)
        val bottle = smallTile(ctx.icon(R.drawable.ic_bottle, Theme.bottle, 24), "Bottle", Theme.bottle) { openNewEvent(EventKind.BOTTLE) }
        bottle.contentDescription = "Log a bottle"
        buttons.add(bottle, 72, MATCH, start = 10)
        box.add(buttons, MATCH, WRAP, top = 16)
        return box
    }

    private fun smallTile(glyph: View, title: String, color: Int, action: () -> Unit): LinearLayout {
        val tile = ctx.vbox(Gravity.CENTER)
        tile.background = ctx.fill(Theme.tint(color))
        tile.minimumHeight = ctx.dp(60)
        tile.add(glyph, WRAP, WRAP)
        tile.add(ctx.secondary(title), WRAP, WRAP, top = 3)
        tile.onTap(action)
        return tile
    }

    private fun startSide(side: Side) {
        Tracker.tap(side)
        activity.askForNotificationsOnce()
    }

    // MARK: Feed, nursing

    private fun nursingActive(feed: Feed, lastFeed: Feed?): View {
        val box = ctx.vbox()
        val next = lastFeed?.nextStartSide ?: Side.LEFT
        val side = feed.runningSide ?: feed.lastSide ?: next
        val header = ctx.hbox(Gravity.BOTTOM)
        val lead = ctx.vbox()
        val status = ctx.hbox()
        if (feed.isPaused) {
            status.add(ctx.icon(R.drawable.ic_pause, Theme.secondary, 14), WRAP, WRAP, end = 6)
            status.add(ctx.label("Paused on ${side.title}", 15f, 600, Theme.secondary), WRAP, WRAP)
        } else {
            status.add(Dot(ctx, Theme.live), WRAP, WRAP, end = 6)
            status.add(ctx.label("On ${side.title}", 15f, 600, Theme.side(side)), WRAP, WRAP)
        }
        lead.add(status, WRAP, WRAP)
        val sideClock = lead.add(ctx.figure("", 44f), WRAP, WRAP)
        header.add(lead, 0, WRAP, weight = 1f)
        val trail = ctx.vbox(Gravity.END)
        val total = trail.add(ctx.figure("", 20f), WRAP, WRAP)
        trail.add(ctx.secondary("Total since ${Fmt.time(feed.start)}"), WRAP, WRAP)
        header.add(trail, WRAP, WRAP, bottom = 8)
        box.add(header, MATCH, WRAP)

        val tiles = ctx.hbox()
        val tileClocks = mutableMapOf<Side, TextView>()
        for (s in Side.entries) {
            val running = feed.runningSide == s
            val color = Theme.side(s)
            val fg = if (running) Theme.paper else color
            val tile = ctx.vbox()
            tile.background = ctx.fill(if (running) color else Theme.tint(color))
            tile.pad(14)
            val top = ctx.hbox()
            top.add(ctx.label(s.title, 15f, 600, fg), 0, WRAP, weight = 1f)
            top.add(ctx.icon(if (running) R.drawable.ic_pause else R.drawable.ic_play, fg, 16), WRAP, WRAP)
            tile.add(top, MATCH, WRAP)
            tileClocks[s] = tile.add(ctx.figure("", 26f, color = fg), WRAP, WRAP, top = 4)
            tile.contentDescription = "${s.title} side. ${if (running) "Running. Tap to pause" else "Tap to switch to this side"}"
            tile.onTap { Tracker.tap(s) }
            tiles.add(tile, 0, WRAP, weight = 1f, start = if (s == Side.RIGHT) 10 else 0)
        }
        box.add(tiles, MATCH, WRAP, top = 16)

        val footer = ctx.hbox()
        footer.add(ctx.button(if (feed.isPaused) "Resume" else "Pause", iconRes = if (feed.isPaused) R.drawable.ic_play else R.drawable.ic_pause) {
            Tracker.pauseOrResume()
        }, 0, WRAP, weight = 1f)
        footer.add(ctx.button("Done", ButtonStyle.PROMINENT, iconRes = R.drawable.ic_check) { Tracker.finish() }, 0, WRAP, weight = 1f, start = 10)
        val more = ctx.button("", iconRes = R.drawable.ic_more) {}
        more.contentDescription = "More"
        more.setOnClickListener { v ->
            showMenu(v, listOf(MenuItem("Discard feed", R.drawable.ic_delete, destructive = true) {
                confirm(ctx, "Discard this feed?", "Discard feed") { Tracker.discardActiveFeed() }
            }))
        }
        footer.add(more, WRAP, WRAP, start = 10)
        box.add(footer, MATCH, WRAP, top = 16)

        tickers.add {
            val now = System.currentTimeMillis()
            sideClock.text = Fmt.clock(feed.seconds(side, now))
            total.text = Fmt.clock(feed.totalSeconds(now))
            for ((s, t) in tileClocks) t.text = Fmt.clock(feed.seconds(s, now))
        }
        return box
    }

    // MARK: Feed, bottle timer

    private fun bottleActive(bottle: Event): View {
        val box = ctx.vbox()
        val status = ctx.hbox()
        status.add(Dot(ctx, Theme.live), WRAP, WRAP, end = 6)
        status.add(ctx.label("Bottle${bottle.contents?.let { " of ${it.title.lowercase()}" } ?: ""}", 15f, 600, Theme.bottle), WRAP, WRAP)
        val head = ctx.hbox(Gravity.BOTTOM)
        val lead = ctx.vbox()
        lead.add(status, WRAP, WRAP)
        val clock = lead.add(ctx.figure("", 44f), WRAP, WRAP)
        head.add(lead, 0, WRAP, weight = 1f)
        head.add(ctx.icon(R.drawable.ic_bottle, Theme.bottle, 36).apply { rotation = -16f }, WRAP, WRAP, bottom = 8)
        box.add(head, MATCH, WRAP)
        box.add(ctx.secondary("Started ${Fmt.time(bottle.date)}"), MATCH, WRAP, top = 4)
        val row = ctx.hbox()
        row.add(ctx.button("Done", ButtonStyle.SOLID, Theme.bottle, R.drawable.ic_check) {
            activity.push(EventEditor.forExisting(activity, bottle))
        }, 0, WRAP, weight = 1f)
        val more = ctx.button("", iconRes = R.drawable.ic_more) {}
        more.contentDescription = "More"
        more.setOnClickListener { v ->
            showMenu(v, listOf(MenuItem("Discard bottle", R.drawable.ic_delete, destructive = true) {
                confirm(ctx, "Discard this bottle?", "Discard bottle") { Tracker.discardBottle() }
            }))
        }
        row.add(more, WRAP, WRAP, start = 10)
        box.add(row, MATCH, WRAP, top = 16)
        tickers.add { clock.text = Fmt.clock(bottle.elapsed()) }
        return box
    }

    // MARK: Diaper

    private fun diaperSection(): View {
        val box = ctx.vbox()
        val last = Tracker.diapers.firstOrNull()
        box.add(ctx.sectionHeader("Diaper", R.drawable.ic_pee, Theme.pee), MATCH, WRAP)
        val caption = box.add(ctx.secondary(""), MATCH, WRAP, top = 2)
        tickers.add { caption.text = last?.let { "${it.kind.title} · ${Fmt.ago(it.date)}" } ?: "Not logged yet" }
        val pad = ctx.hbox()
        for (kind in DiaperKind.entries) {
            val tile = ctx.vbox(Gravity.CENTER)
            tile.background = when (kind) {
                DiaperKind.PEE -> ctx.fill(Theme.tint(Theme.pee))
                DiaperKind.POOP -> ctx.fill(Theme.tint(Theme.poop))
                DiaperKind.BOTH -> ctx.gradientFill(intArrayOf(Theme.tint(Theme.pee), Theme.tint(Theme.poop)))
            }
            tile.minimumHeight = ctx.dp(68)
            tile.add(ctx.diaperGlyph(kind, 22), WRAP, 26)
            tile.add(ctx.label(kind.shortTitle, 15f, 500), WRAP, WRAP, top = 6)
            tile.contentDescription = "Log ${kind.title.lowercase()}"
            tile.onTap { activity.push(DiaperEditor(activity, null, kind)) }
            pad.add(tile, 0, WRAP, weight = 1f, start = if (kind == DiaperKind.PEE) 0 else 10)
        }
        box.add(pad, MATCH, WRAP, top = 14)
        return box
    }

    // MARK: Single-action rows

    private fun quickRow(kind: EventKind, caption: TextView, alert: Boolean, action: View): View {
        val row = ctx.hbox()
        row.pad(0, 18)
        val left = ctx.vbox()
        left.add(ctx.sectionHeader(kind.title, kind.icon, if (alert) Theme.live else Theme.kind(kind)), MATCH, WRAP)
        caption.setTextColor(if (alert) Theme.live else Theme.secondary)
        left.add(caption, MATCH, WRAP, top = 2)
        row.add(left, 0, WRAP, weight = 1f, end = 16)
        row.add(action, WRAP, WRAP)
        return row
    }

    private fun quickSection(kind: EventKind): View {
        val last = Tracker.lastEvent(kind)
        val caption = ctx.secondary("").apply { maxLines = 1 }
        tickers.add { caption.text = last?.summary() ?: "Not logged yet" }
        val log = ctx.button("Log", ButtonStyle.TINTED, if (kind == EventKind.PUMP) Theme.pump else Theme.moss) { openNewEvent(kind) }
        log.contentDescription = "Log ${kind.title.lowercase()}"
        return quickRow(kind, caption, last?.isFever == true, log)
    }

    /** Tummy time runs as a timer: Start, then Stop. Touch and hold to add one from earlier. */
    private fun tummySection(todayEvents: List<Event>): View {
        val running = Tracker.runningTummyTime()
        val caption = ctx.secondary("")
        val today = todayEvents.filter { it.kind == EventKind.TUMMY_TIME && !it.isRunning }
        tickers.add {
            caption.text = if (running != null) Fmt.clock(running.elapsed()) else if (today.isEmpty()) "None today" else {
                val total = today.sumOf { it.elapsed() }
                "${Fmt.duration(total)} today · ${today.size} ${if (today.size == 1) "time" else "times"}"
            }
        }
        val button = if (running == null) ctx.button("Start", ButtonStyle.TINTED, Theme.moss) { Tracker.startTummyTime() }
        else ctx.button("Stop", ButtonStyle.SOLID, Theme.live) { Tracker.stopTummyTime() }
        button.contentDescription = if (running == null) "Start tummy time. Touch and hold for more" else "Stop tummy time"
        button.setOnLongClickListener { v ->
            val items = mutableListOf(MenuItem("Add past tummy time", R.drawable.ic_add) { openNewEvent(EventKind.TUMMY_TIME) })
            if (running != null) items.add(MenuItem("Edit running timer", R.drawable.ic_edit) { activity.push(EventEditor.forExisting(activity, running)) })
            showMenu(v, items)
            true
        }
        return quickRow(EventKind.TUMMY_TIME, caption, running != null, button)
    }

    // MARK: Log

    private fun logSection(now: Long): View {
        val box = ctx.vbox()
        val feeds = Tracker.feeds.filter { Day.isToday(it.start) }
        val diapers = Tracker.diapers.filter { Day.isToday(it.date) }
        val events = Tracker.events.filter { Day.isToday(it.date) }
        val bottles = events.count { it.kind == EventKind.BOTTLE && !it.isRunning }
        val summary = ctx.hbox()
        summary.add(ctx.daySummary(feeds.size + bottles, diapers.count { it.pee }, diapers.count { it.poop }), WRAP, WRAP)
        summary.add(ctx.icon(R.drawable.ic_chevron_right, Theme.tertiary, 16), WRAP, WRAP, start = 4)
        summary.contentDescription = "Open the full day"
        summary.onTap { activity.push(DayPage(activity, Day.start(now))) }
        box.add(ctx.sectionHeader("Log", R.drawable.ic_history, Theme.ink, summary), MATCH, WRAP, bottom = 10)

        val entries = (feeds.map { Entry.OfFeed(it) } + diapers.map { Entry.OfDiaper(it) } + events.map { Entry.OfEvent(it) })
            .sortedByDescending { it.date }
        if (entries.isEmpty()) {
            box.add(ctx.secondary("Nothing logged today yet.", 15f), MATCH, WRAP, top = 8)
            return box
        }
        box.add(DayRibbon(ctx, Day.start(now), feeds, diapers, events) { t -> jumpTo(entries, t) }, MATCH, 44, bottom = 8)

        // The last six hours (at least four entries), with Show all for the rest of the day.
        val recent = entries.filterIndexed { i, e -> i < 4 || e.date >= now - 6 * 3_600_000L }
        val shown = if (showAll) entries else recent
        for (e in shown) {
            val row = entryRow(ctx, e)
            row.onTap { openEntry(activity, e) }
            logRows[e.key] = row
            box.add(row, MATCH, WRAP)
        }
        if (shown.size < entries.size) {
            box.add(ctx.button("Show all ${entries.size}", ButtonStyle.LINE) { showAll = true; refresh() }, MATCH, WRAP, top = 8)
        }
        return box
    }

    private fun jumpTo(entries: List<Entry>, t: Long) {
        val nearest = entries.minByOrNull { kotlin.math.abs(it.date - t) } ?: return
        if (logRows[nearest.key] == null) { showAll = true; refresh() }
        val row = logRows[nearest.key] ?: return
        row.post {
            var y = row.top
            var p = row.parent as? View
            while (p != null && p !== column) { y += p.top; p = p.parent as? View }
            scroll.smoothScrollTo(0, max(0, y - row.height))
            row.background = GradientDrawable().apply { setColor(Theme.wash); cornerRadius = row.dpf(8f) }
            row.postDelayed({ row.background = null }, 900)
        }
    }
}

/** A feed drawn as one block per side, as wide as the time spent there; left on the left. */
class SideRunBar(context: Context, runs: List<SideRun>) : LinearLayout(context) {
    init {
        orientation = HORIZONTAL
        val bySide = Side.entries.mapNotNull { s -> runs.filter { it.side == s }.sumOf { it.seconds }.takeIf { it > 0 }?.let { SideRun(s, it) } }
        val total = max(1.0, bySide.sumOf { it.seconds })
        contentDescription = bySide.joinToString(", ") { "${it.side.title} ${Fmt.duration(it.seconds)}" }
        bySide.forEachIndexed { i, run ->
            val chip = context.hbox(Gravity.CENTER)
            chip.background = GradientDrawable().apply { cornerRadius = dp(6).toFloat(); setColor(Theme.tint(Theme.side(run.side))) }
            chip.add(CupsView.side(context, run.side, 12), WRAP, WRAP, end = 4)
            chip.add(context.label(Fmt.duration(run.seconds), 13f, 500, Theme.side(run.side), lines = 1), WRAP, WRAP)
            chip.minimumWidth = dp(64)
            add(chip, 0, MATCH, weight = (run.seconds / total).toFloat().coerceAtLeast(0.22f), start = if (i > 0) 3 else 0)
        }
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
    }
}

/** One entry in a log: its glyph, title and detail, and the time. */
fun entryRow(ctx: Context, e: Entry): LinearLayout {
    val row = ctx.hbox()
    row.pad(0, 10)
    val glyph: View = when (e) {
        is Entry.OfFeed -> if (e.feed.isActive) Dot(ctx, Theme.live, 9) else CupsView.feed(ctx, e.feed, 15)
        is Entry.OfDiaper -> ctx.diaperGlyph(e.diaper.kind, 16)
        is Entry.OfEvent -> ctx.icon(e.event.kind.icon, if (e.event.isFever) Theme.live else Theme.kind(e.event.kind), 18)
    }
    val slot = android.widget.FrameLayout(ctx)
    slot.add(glyph, WRAP, WRAP, gravity = Gravity.CENTER)
    row.add(slot, 32, WRAP, end = 12)
    val words = ctx.vbox()
    words.add(ctx.label(e.title, 16f), MATCH, WRAP)
    e.detail?.let { words.add(ctx.secondary(it, 14f), MATCH, WRAP, top = 1) }
    row.add(words, 0, WRAP, weight = 1f)
    row.add(ctx.label(Fmt.time(e.date), 14f, color = Theme.secondary).apply { fontFeatureSettings = "tnum" }, WRAP, WRAP, start = 8)
    row.contentDescription = listOfNotNull(e.title, e.detail, Fmt.time(e.date)).joinToString(", ")
    return row
}

/** Opens an entry's editor (a feed still running has none: it lives on Today). */
fun openEntry(activity: MainActivity, e: Entry) {
    when (e) {
        is Entry.OfFeed -> if (!e.feed.isActive) activity.push(FeedEditor(activity, e.feed))
        is Entry.OfDiaper -> activity.push(DiaperEditor(activity, e.diaper, e.diaper.kind))
        is Entry.OfEvent -> activity.push(EventEditor.forExisting(activity, e.event))
    }
}

/**
 * The day as a ribbon from midnight to midnight: nursing spans in each side's color, bottle ticks,
 * pee and poop dots, and a line at now. Tap to jump to the entry nearest that time.
 */
class DayRibbon(
    context: Context, private val dayStart: Long, private val feeds: List<Feed>, private val diapers: List<Diaper>,
    private val events: List<Event>, private val onTapTime: (Long) -> Unit,
) : View(context) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val dayLength = Day.add(dayStart, 1) - dayStart

    init {
        contentDescription = "Today at a glance. Tap to jump to that time in the log."
    }

    private fun x(t: Long): Float = ((t - dayStart).toFloat() / dayLength).coerceIn(0f, 1f) * width

    override fun onDraw(canvas: Canvas) {
        val now = System.currentTimeMillis()
        val h = height.toFloat()
        val barTop = h * 0.30f
        val barBottom = h * 0.62f
        // Track
        p.style = Paint.Style.FILL
        p.color = Theme.wash
        canvas.drawRoundRect(RectF(0f, barTop, width.toFloat(), barBottom), dpf(4f), dpf(4f), p)
        for (f in feeds) for (s in f.segments) {
            p.color = Theme.side(s.side)
            val l = x(s.start)
            val r = max(l + dpf(2f), x(s.end ?: now))
            canvas.drawRect(l, barTop, r, barBottom, p)
        }
        p.color = Theme.bottle
        for (e in events) if (e.kind == EventKind.BOTTLE && !e.isRunning) {
            val cx = x(e.date)
            canvas.drawRoundRect(RectF(cx - dpf(1.5f), barTop - dpf(4f), cx + dpf(1.5f), barBottom + dpf(4f)), dpf(1.5f), dpf(1.5f), p)
        }
        val dotY = h * 0.14f
        for (d in diapers) {
            val cx = x(d.date)
            if (d.pee) { p.color = Theme.pee; canvas.drawCircle(cx - if (d.poop) dpf(3f) else 0f, dotY, dpf(3f), p) }
            if (d.poop) { p.color = Theme.poop; canvas.drawCircle(cx + if (d.pee) dpf(3f) else 0f, dotY, dpf(3f), p) }
        }
        // Now
        if (now in dayStart until dayStart + dayLength) {
            p.color = Theme.live
            p.strokeWidth = dpf(1.5f)
            canvas.drawLine(x(now), barTop - dpf(6f), x(now), barBottom + dpf(6f), p)
        }
        // Hours
        p.color = Theme.secondary
        p.textSize = dpf(10f)
        p.typeface = Theme.font(400)
        for (hour in listOf(0, 6, 12, 18)) {
            val t = dayStart + hour * 3_600_000L
            val label = Fmt.hour(t)
            val tx = (x(t)).coerceAtMost(width - p.measureText(label))
            canvas.drawText(label, tx, h - dpf(2f), p)
        }
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (event.action == MotionEvent.ACTION_UP) {
            haptic()
            onTapTime(dayStart + (event.x / width * dayLength).toLong())
            performClick()
        }
        return true
    }

    override fun performClick(): Boolean = super.performClick()
}

/** Dashes for a rail after now. */
val dashed = DashPathEffect(floatArrayOf(6f, 6f), 0f)
