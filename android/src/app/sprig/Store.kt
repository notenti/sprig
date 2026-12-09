package app.sprig

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

/**
 * The log on disk: one SQLite database in the app's private storage (no cloud backup).
 * Rows are written one at a time by id, so a row this version can't read (a future kind, say)
 * is skipped when loading but never rewritten or dropped.
 */
class Store(context: Context) : SQLiteOpenHelper(context, "sprig.db", null, 1) {

    override fun onConfigure(db: SQLiteDatabase) {
        db.enableWriteAheadLogging()
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE feeds (id TEXT PRIMARY KEY, start INTEGER NOT NULL, end_time INTEGER, note TEXT NOT NULL DEFAULT '')")
        db.execSQL("CREATE TABLE segments (id TEXT PRIMARY KEY, feed_id TEXT NOT NULL, side TEXT NOT NULL, start INTEGER NOT NULL, end_time INTEGER)")
        db.execSQL("CREATE INDEX segments_feed ON segments(feed_id)")
        db.execSQL(
            "CREATE TABLE diapers (id TEXT PRIMARY KEY, date INTEGER NOT NULL, pee INTEGER NOT NULL, poop INTEGER NOT NULL, " +
                "note TEXT NOT NULL DEFAULT '', pee_amount INTEGER, poop_amount INTEGER, poop_color TEXT, poop_consistency TEXT)"
        )
        db.execSQL(
            "CREATE TABLE events (id TEXT PRIMARY KEY, kind TEXT NOT NULL, date INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', " +
                "amount_ml REAL, contents TEXT, left_ml REAL, right_ml REAL, duration_s REAL, name TEXT NOT NULL DEFAULT '', " +
                "dose TEXT NOT NULL DEFAULT '', temperature_c REAL, method TEXT, weight_kg REAL, length_cm REAL, head_cm REAL)"
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // Version 1 is the only schema so far. Future versions add columns; they never drop data.
    }

    // MARK: Load

    fun loadFeeds(): MutableList<Feed> {
        val db = readableDatabase
        val segs = HashMap<String, MutableList<Segment>>()
        db.rawQuery("SELECT id, feed_id, side, start, end_time FROM segments", null).use { c ->
            while (c.moveToNext()) {
                segs.getOrPut(c.getString(1)) { mutableListOf() }
                    .add(Segment(c.getString(0), Side.of(c.getString(2)), c.getLong(3), c.longOrNull(4)))
            }
        }
        val out = mutableListOf<Feed>()
        db.rawQuery("SELECT id, start, end_time, note FROM feeds ORDER BY start DESC", null).use { c ->
            while (c.moveToNext()) {
                val id = c.getString(0)
                out.add(Feed(id, c.getLong(1), c.longOrNull(2), c.getString(3) ?: "", segs[id] ?: mutableListOf()))
            }
        }
        return out
    }

    fun loadDiapers(): MutableList<Diaper> {
        val out = mutableListOf<Diaper>()
        readableDatabase.rawQuery(
            "SELECT id, date, pee, poop, note, pee_amount, poop_amount, poop_color, poop_consistency FROM diapers ORDER BY date DESC", null
        ).use { c ->
            while (c.moveToNext()) {
                out.add(
                    Diaper(
                        c.getString(0), c.getLong(1), c.getInt(2) != 0, c.getInt(3) != 0, c.getString(4) ?: "",
                        DiaperAmount.of(c.intOrNull(5)), DiaperAmount.of(c.intOrNull(6)),
                        PoopColor.of(c.getString(7)), PoopConsistency.of(c.getString(8)),
                    )
                )
            }
        }
        return out
    }

    fun loadEvents(): MutableList<Event> {
        val out = mutableListOf<Event>()
        readableDatabase.rawQuery(
            "SELECT id, kind, date, note, amount_ml, contents, left_ml, right_ml, duration_s, name, dose, " +
                "temperature_c, method, weight_kg, length_cm, head_cm FROM events ORDER BY date DESC", null
        ).use { c ->
            while (c.moveToNext()) {
                val kind = EventKind.of(c.getString(1)) ?: continue
                out.add(
                    Event(
                        c.getString(0), kind, c.getLong(2), c.getString(3) ?: "",
                        c.doubleOrNull(4), BottleContents.of(c.getString(5)), c.doubleOrNull(6), c.doubleOrNull(7),
                        c.doubleOrNull(8), c.getString(9) ?: "", c.getString(10) ?: "", c.doubleOrNull(11),
                        TemperatureMethod.of(c.getString(12)), c.doubleOrNull(13), c.doubleOrNull(14), c.doubleOrNull(15),
                    )
                )
            }
        }
        return out
    }

    // MARK: Write

    fun save(feed: Feed) = tx { db ->
        db.insertWithOnConflict("feeds", null, ContentValues().apply {
            put("id", feed.id); put("start", feed.start); putOrNull("end_time", feed.end); put("note", feed.note)
        }, SQLiteDatabase.CONFLICT_REPLACE)
        db.delete("segments", "feed_id = ?", arrayOf(feed.id))
        for (s in feed.segments) {
            db.insert("segments", null, ContentValues().apply {
                put("id", s.id); put("feed_id", feed.id); put("side", s.side.raw); put("start", s.start); putOrNull("end_time", s.end)
            })
        }
    }

    fun save(d: Diaper) = tx { db ->
        db.insertWithOnConflict("diapers", null, ContentValues().apply {
            put("id", d.id); put("date", d.date); put("pee", if (d.pee) 1 else 0); put("poop", if (d.poop) 1 else 0)
            put("note", d.note); putOrNull("pee_amount", d.peeAmount?.raw); putOrNull("poop_amount", d.poopAmount?.raw)
            put("poop_color", d.poopColor?.raw); put("poop_consistency", d.poopConsistency?.raw)
        }, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun save(e: Event) = tx { db ->
        db.insertWithOnConflict("events", null, ContentValues().apply {
            put("id", e.id); put("kind", e.kind.raw); put("date", e.date); put("note", e.note)
            putOrNull("amount_ml", e.amountML); put("contents", e.contents?.raw)
            putOrNull("left_ml", e.leftML); putOrNull("right_ml", e.rightML); putOrNull("duration_s", e.durationSeconds)
            put("name", e.name); put("dose", e.dose); putOrNull("temperature_c", e.temperatureC); put("method", e.method?.raw)
            putOrNull("weight_kg", e.weightKG); putOrNull("length_cm", e.lengthCM); putOrNull("head_cm", e.headCM)
        }, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun deleteFeed(id: String) = tx { db ->
        db.delete("segments", "feed_id = ?", arrayOf(id))
        db.delete("feeds", "id = ?", arrayOf(id))
    }

    fun deleteDiaper(id: String) = tx { it.delete("diapers", "id = ?", arrayOf(id)) }
    fun deleteEvent(id: String) = tx { it.delete("events", "id = ?", arrayOf(id)) }

    /** Saves many entries in one transaction: all of them, or none if anything fails. */
    fun saveAll(feeds: List<Feed>, diapers: List<Diaper>, events: List<Event>) = tx {
        feeds.forEach { save(it) }
        diapers.forEach { save(it) }
        events.forEach { save(it) }
    }

    private inline fun tx(block: (SQLiteDatabase) -> Unit) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            block(db)
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }
}

private fun Cursor.longOrNull(i: Int): Long? = if (isNull(i)) null else getLong(i)
private fun Cursor.intOrNull(i: Int): Int? = if (isNull(i)) null else getInt(i)
private fun Cursor.doubleOrNull(i: Int): Double? = if (isNull(i)) null else getDouble(i)

private fun ContentValues.putOrNull(key: String, v: Long?) = if (v == null) putNull(key) else put(key, v)
private fun ContentValues.putOrNull(key: String, v: Int?) = if (v == null) putNull(key) else put(key, v)
private fun ContentValues.putOrNull(key: String, v: Double?) = if (v == null) putNull(key) else put(key, v)
