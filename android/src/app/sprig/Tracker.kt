package app.sprig

import android.app.Application
import android.content.Context
import android.util.Log
import android.widget.Toast
import kotlin.math.max

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        context = this
        Prefs.init(this)
    }

    companion object {
        lateinit var context: Context
            private set

        /** For entry points that may run before onCreate has been seen (widgets, notification buttons). */
        fun ensure(c: Context) {
            if (!::context.isInitialized) context = c.applicationContext
            Prefs.init(c)
        }
    }
}

/**
 * Every change to the log goes through here, so the screens, the widget and the nursing
 * notification stay in step. Lists are kept newest first.
 */
object Tracker {
    private var store: Store? = null
    var feeds: MutableList<Feed> = mutableListOf(); private set
    var diapers: MutableList<Diaper> = mutableListOf(); private set
    var events: MutableList<Event> = mutableListOf(); private set

    private val listeners = mutableListOf<() -> Unit>()

    fun start(context: Context) {
        App.ensure(context)
        if (store != null) return
        store = Store(context.applicationContext)
        reload()
    }

    fun reload() {
        val s = store ?: return
        feeds = s.loadFeeds()
        diapers = s.loadDiapers()
        events = s.loadEvents()
    }

    fun addListener(l: () -> Unit) { listeners.add(l) }
    fun removeListener(l: () -> Unit) { listeners.remove(l) }

    // MARK: Queries

    fun activeFeed(): Feed? = feeds.firstOrNull { it.isActive }
    fun lastFinishedFeed(): Feed? = feeds.firstOrNull { !it.isActive }
    /** The side to offer first: where the last session ended. */
    val suggestedSide: Side get() = lastFinishedFeed()?.nextStartSide ?: Side.LEFT

    /** The latest finished entry of a kind (a timer still going doesn't count). */
    fun lastEvent(kind: EventKind): Event? = events.firstOrNull { it.kind == kind && !it.isRunning }
    fun running(kind: EventKind): Event? = events.firstOrNull { it.kind == kind && it.isRunning }
    fun runningTummyTime() = running(EventKind.TUMMY_TIME)
    fun runningBottle() = running(EventKind.BOTTLE)

    // MARK: Diapers

    fun logDiaper(kind: DiaperKind, at: Long = System.currentTimeMillis()): Diaper {
        val d = Diaper(date = at, pee = kind.hasPee, poop = kind.hasPoop)
        insertSorted(diapers, d) { it.date }
        write { it.save(d) }
        return d
    }

    fun saveDiaper(
        existing: Diaper?, kind: DiaperKind, date: Long, note: String, peeAmount: DiaperAmount?, poopAmount: DiaperAmount?,
        poopColor: PoopColor?, poopConsistency: PoopConsistency?,
    ) {
        val d = existing ?: Diaper()
        d.kind = kind
        d.date = date
        d.note = note
        d.peeAmount = if (kind.hasPee) peeAmount else null
        d.poopAmount = if (kind.hasPoop) poopAmount else null
        d.poopColor = if (kind.hasPoop) poopColor else null
        d.poopConsistency = if (kind.hasPoop) poopConsistency else null
        diapers.remove(d)
        insertSorted(diapers, d) { it.date }
        write { it.save(d) }
    }

    fun delete(d: Diaper) {
        diapers.remove(d)
        write { it.deleteDiaper(d.id) }
    }

    // MARK: Events

    fun saveEvent(existing: Event?, draft: EventDraft) {
        val e = existing ?: Event(kind = draft.kind, date = draft.date)
        draft.applyTo(e)
        events.remove(e)
        insertSorted(events, e) { it.date }
        write { it.save(e) }
    }

    fun delete(e: Event) {
        events.remove(e)
        write { it.deleteEvent(e.id) }
    }

    fun startTummyTime(now: Long = System.currentTimeMillis()) {
        if (runningTummyTime() != null) return
        val e = Event(kind = EventKind.TUMMY_TIME, date = now)
        insertSorted(events, e) { it.date }
        write { it.save(e) }
    }

    fun stopTummyTime(now: Long = System.currentTimeMillis()) {
        val e = runningTummyTime() ?: return
        e.durationSeconds = max(1.0, (now - e.date) / 1000.0)
        write { it.save(e) }
    }

    fun startBottle(contents: BottleContents, now: Long = System.currentTimeMillis()) {
        if (runningBottle() != null) return
        val e = Event(kind = EventKind.BOTTLE, date = now, contents = contents)
        insertSorted(events, e) { it.date }
        write { it.save(e) }
    }

    fun discardBottle() {
        runningBottle()?.let { delete(it) }
    }

    fun setNote(note: String, entry: Entry) {
        when (entry) {
            is Entry.OfFeed -> { entry.feed.note = note; write { it.save(entry.feed) } }
            is Entry.OfDiaper -> { entry.diaper.note = note; write { it.save(entry.diaper) } }
            is Entry.OfEvent -> { entry.event.note = note; write { it.save(entry.event) } }
        }
    }

    fun delete(entry: Entry) = when (entry) {
        is Entry.OfFeed -> delete(entry.feed)
        is Entry.OfDiaper -> delete(entry.diaper)
        is Entry.OfEvent -> delete(entry.event)
    }

    // MARK: Nursing

    /** The main side button: start, switch to the other side, or pause the running side. */
    fun tap(side: Side, now: Long = System.currentTimeMillis()) {
        val feed = activeFeed() ?: return begin(side, now)
        val running = feed.runningSegment
        if (running != null) {
            running.end = now
            if (running.side != side) feed.segments.add(Segment(side = side, start = now))
        } else {
            feed.segments.add(Segment(side = side, start = now))
        }
        write { it.save(feed) }
    }

    /** Switch to the other side, or start the other side if paused. */
    fun switchSide(now: Long = System.currentTimeMillis()) {
        val feed = activeFeed() ?: return
        val current = feed.runningSide ?: feed.lastSide ?: suggestedSide
        val running = feed.runningSegment
        if (running != null) running.end = now
        feed.segments.add(Segment(side = current.other, start = now))
        write { it.save(feed) }
    }

    fun pauseOrResume(now: Long = System.currentTimeMillis()) {
        val feed = activeFeed() ?: return
        val running = feed.runningSegment
        if (running != null) running.end = now
        else feed.segments.add(Segment(side = feed.lastSide ?: suggestedSide, start = now))
        write { it.save(feed) }
    }

    fun finish(now: Long = System.currentTimeMillis()) {
        val feed = activeFeed() ?: return
        feed.runningSegment?.end = now
        if (feed.totalSeconds(now) < 1) {
            feeds.remove(feed)
            write { it.deleteFeed(feed.id) }
        } else {
            feed.end = feed.ordered.lastOrNull()?.end ?: now
            write { it.save(feed) }
        }
    }

    fun discardActiveFeed() {
        activeFeed()?.let { delete(it) }
    }

    /** Create or rewrite a finished feed from per-side durations (manual entry and edits). */
    fun saveFeed(existing: Feed?, start: Long, firstSide: Side, leftSeconds: Double, rightSeconds: Double, note: String) {
        val feed = existing ?: Feed(start = start)
        feed.segments.clear()
        var t = start
        for (side in listOf(firstSide, firstSide.other)) {
            val secs = if (side == Side.LEFT) leftSeconds else rightSeconds
            if (secs <= 0) continue
            val end = t + (secs * 1000).toLong()
            feed.segments.add(Segment(side = side, start = t, end = end))
            t = end
        }
        feed.start = start
        feed.end = t
        feed.note = note
        feeds.remove(feed)
        insertSorted(feeds, feed) { it.start }
        write { it.save(feed) }
    }

    /** Adds imported entries (never replaces any) in one transaction. */
    fun importEntries(batch: Csv.Batch) {
        val s = store ?: return
        try {
            s.saveAll(batch.feeds, batch.diapers, batch.events)
        } catch (t: Throwable) {
            Log.e("Sprig", "Import failed", t)
            Toast.makeText(App.context, "Couldn't import. Nothing was added.", Toast.LENGTH_LONG).show()
            reload()
            commit()
            return
        }
        feeds.addAll(batch.feeds); feeds.sortByDescending { it.start }
        diapers.addAll(batch.diapers); diapers.sortByDescending { it.date }
        events.addAll(batch.events); events.sortByDescending { it.date }
        commit()
    }

    fun delete(feed: Feed) {
        feeds.remove(feed)
        write { it.deleteFeed(feed.id) }
    }

    private fun begin(side: Side, now: Long) {
        val feed = Feed(start = now)
        feed.segments.add(Segment(side = side, start = now))
        insertSorted(feeds, feed) { it.start }
        write { it.save(feed) }
    }

    // MARK: Persist and fan out

    private fun <T> insertSorted(list: MutableList<T>, item: T, key: (T) -> Long) {
        val k = key(item)
        val i = list.indexOfFirst { key(it) < k }
        if (i < 0) list.add(item) else list.add(i, item)
    }

    private fun write(block: (Store) -> Unit) {
        val s = store ?: return
        try {
            block(s)
        } catch (t: Throwable) {
            // Never let the screen show something that isn't on disk: reload what was saved.
            Log.e("Sprig", "Save failed", t)
            Toast.makeText(App.context, "Couldn't save that. Try again.", Toast.LENGTH_LONG).show()
            reload()
        }
        commit()
    }

    /** Tell the screens, the widget and the nursing notification. */
    fun commit() {
        listeners.toList().forEach { it() }
        NursingNotification.sync(App.context)
        SprigWidget.refresh(App.context)
    }
}
