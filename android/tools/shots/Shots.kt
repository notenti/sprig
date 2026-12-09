package app.sprig

import android.graphics.Bitmap
import android.graphics.Canvas
import android.view.View
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper
import java.io.File
import java.io.FileOutputStream

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = App::class, qualifiers = "w411dp-h891dp-xxhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class Shots {
    private val out = File(System.getProperty("shots.out") ?: "out")

    private fun snap(a: MainActivity, name: String) {
        ShadowLooper.idleMainLooper()
        val root: View = a.window.decorView
        root.measure(View.MeasureSpec.makeMeasureSpec(1233, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(2600, View.MeasureSpec.EXACTLY))
        root.layout(0, 0, 1233, 2600)
        val b = Bitmap.createBitmap(1233, 2600, Bitmap.Config.ARGB_8888)
        root.draw(Canvas(b))
        out.mkdirs()
        FileOutputStream(File(out, "$name.png")).use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    private fun widget(a: MainActivity, name: String) {
        val holder = android.widget.FrameLayout(a)
        val v = SprigWidget.build(a).apply(a, holder)
        v.measure(View.MeasureSpec.makeMeasureSpec(900, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(420, View.MeasureSpec.EXACTLY))
        v.layout(0, 0, 900, 420)
        val b = Bitmap.createBitmap(900, 420, Bitmap.Config.ARGB_8888)
        Canvas(b).apply { drawColor(0xFF7A8A99.toInt()); v.draw(this) }
        FileOutputStream(File(out, "$name.png")).use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test
    fun screens() {
        val c = Robolectric.buildActivity(MainActivity::class.java).setup()
        val a = c.get()
        snap(a, "01-today-empty")
        Seed.run()
        a.select(0)
        snap(a, "02-today")
        Tracker.tap(Side.RIGHT, System.currentTimeMillis() - 7 * 60_000)
        a.select(0)
        snap(a, "03-nursing")
        org.robolectric.Shadows.shadowOf(a.application).grantPermissions(android.Manifest.permission.POST_NOTIFICATIONS)
        NursingNotification.sync(a)
        val nm = a.getSystemService(android.app.NotificationManager::class.java)
        val shown = org.robolectric.Shadows.shadowOf(nm).allNotifications
        File(out, "notification.txt").writeText(shown.joinToString("\n") { n ->
            "${n.extras.getCharSequence("android.title")} | ${n.extras.getCharSequence("android.text")} | " + n.actions.joinToString { it.title }
        })
        widget(a, "12-widget-nursing")
        Tracker.finish()
        widget(a, "13-widget-idle")
        for ((i, n) in listOf(1 to "04-history", 2 to "05-insights", 3 to "06-growth", 4 to "07-settings")) { a.select(i); snap(a, n) }
        a.select(0)
        a.push(DiaperEditor(a, null, DiaperKind.BOTH)); snap(a, "08-diaper-editor"); a.pop()
        a.push(EventEditor.forNew(a, EventKind.BOTTLE)); snap(a, "09-bottle-editor"); a.pop()
        a.push(FeedEditor(a, null)); snap(a, "10-feed-editor"); a.pop()
        a.push(DayPage(a, Day.start(System.currentTimeMillis()))); snap(a, "11-day"); a.pop()
        File(out, "csv.txt").writeText(Csv.export())
    }

    /** Export, wipe, import: the log comes back the same, and importing it again adds nothing. */
    @Test
    fun csvRoundTrip() {
        Robolectric.buildActivity(MainActivity::class.java).setup()
        Seed.run()
        Tracker.saveDiaper(null, DiaperKind.POOP, System.currentTimeMillis() - 90_000, "said \"hi\", then\nslept", null, null, PoopColor.entries.first(), null)
        val before = Csv.export()
        val again = Csv.parse(before)
        check(again.isEmpty && again.skipped == 0) { "re-import would add ${again.feeds.size}/${again.diapers.size}/${again.events.size}, skip ${again.skipped}" }
        Tracker.feeds.toList().forEach { Tracker.delete(it) }
        Tracker.diapers.toList().forEach { Tracker.delete(it) }
        Tracker.events.toList().forEach { Tracker.delete(it) }
        check(Tracker.feeds.isEmpty() && Tracker.diapers.isEmpty() && Tracker.events.isEmpty())
        val batch = Csv.parse(before)
        check(batch.skipped == 0 && batch.duplicates == 0) { "skipped ${batch.skipped}, duplicates ${batch.duplicates}" }
        Tracker.importEntries(batch)
        Tracker.reload()
        val after = Csv.export()
        val a = Csv.rows(before).drop(1).map { it.joinToString("|") }.sorted()
        val b = Csv.rows(after).drop(1).map { it.joinToString("|") }.sorted()
        if (a != b) error("round trip differs:\n" + (a - b.toSet()).take(5).joinToString("\n") + "\n---\n" + (b - a.toSet()).take(5).joinToString("\n"))
        File(out, "csv-roundtrip.txt").writeText("OK ${a.size} rows")
    }

    @Test
    @Config(qualifiers = "+night")
    fun dark() {
        val a = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        Seed.run()
        Tracker.tap(Side.LEFT, System.currentTimeMillis() - 4 * 60_000)
        a.select(0); snap(a, "20-dark-today")
        Tracker.finish()
        a.select(2); snap(a, "21-dark-insights")
        a.select(3); snap(a, "22-dark-growth")
        a.push(DiaperEditor(a, null, DiaperKind.POOP)); snap(a, "23-dark-diaper")
    }
}
