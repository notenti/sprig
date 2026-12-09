package app.sprig

import android.content.Context
import android.content.SharedPreferences
import java.text.DecimalFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.roundToLong

/** Preferences, kept on this device only. */
object Prefs {
    private lateinit var p: SharedPreferences

    fun init(context: Context) {
        if (!::p.isInitialized) p = context.applicationContext.getSharedPreferences("sprig", Context.MODE_PRIVATE)
    }

    /** "automatic", "metric" or "us", as on iOS. */
    var unitSystem: String
        get() = p.getString("unitSystem", "automatic") ?: "automatic"
        set(v) = p.edit().putString("unitSystem", v).apply()

    /** Single-action rows on Today, as comma-separated EventKind raw values. */
    var todayKinds: Set<EventKind>
        get() = (p.getString("todayKinds", "pump,tummyTime") ?: "").split(",").mapNotNull { EventKind.of(it) }.toSet()
        set(v) = p.edit().putString("todayKinds", todayOptionalKinds.filter { it in v }.joinToString(",") { it.raw }).apply()

    /** Bottles live in the Feed section, so they're never a row of their own. */
    val todayOptionalKinds = listOf(
        EventKind.PUMP, EventKind.TUMMY_TIME, EventKind.BATH, EventKind.MEDICINE, EventKind.TEMPERATURE, EventKind.GROWTH,
    )

    /** When on, the widget's diaper buttons open Sprig to set the time and amount instead of logging at once. */
    var widgetAsksAmount: Boolean
        get() = p.getBoolean("widgetAsksAmount", false)
        set(v) = p.edit().putBoolean("widgetAsksAmount", v).apply()

    /** Birth date as epoch millis at local midnight, or 0 when not set. */
    var birthDate: Long
        get() = p.getLong("birthDate", 0)
        set(v) = p.edit().putLong("birthDate", v).apply()

    /** "girl", "boy" or "". */
    var sex: String
        get() = p.getString("babySex", "") ?: ""
        set(v) = p.edit().putString("babySex", v).apply()

    var askedForNotifications: Boolean
        get() = p.getBoolean("askedNotifications", false)
        set(v) = p.edit().putBoolean("askedNotifications", v).apply()
}

/** Metric or US for display and entry. Stored values are always metric. */
object Units {
    val usesMetric: Boolean get() = when (Prefs.unitSystem) {
        "metric" -> true
        "us" -> false
        else -> Locale.getDefault().country !in setOf("US", "LR", "MM")
    }

    const val ML_PER_OUNCE = 29.5735
    fun mlFromOunces(oz: Double) = oz * ML_PER_OUNCE
    fun ouncesFromML(ml: Double) = ml / ML_PER_OUNCE
    fun poundsFromKG(kg: Double) = kg * 2.20462
    fun kgFromPounds(lb: Double) = lb / 2.20462
    fun inchesFromCM(cm: Double) = cm / 2.54
    fun cmFromInches(i: Double) = i * 2.54
    fun fahrenheitFromC(c: Double) = c * 9 / 5 + 32
    fun celsiusFromF(f: Double) = (f - 32) * 5 / 9

    fun num(value: Double, digits: Int): String {
        val f = DecimalFormat.getNumberInstance() as DecimalFormat
        f.maximumFractionDigits = digits
        f.minimumFractionDigits = 0
        return f.format(value)
    }

    /** "90 mL" or "3 oz" */
    fun volume(ml: Double): String = if (usesMetric) "${num(ml, 0)} mL" else "${num(ouncesFromML(ml), 1)} oz"

    /** "4.21 kg" or "9 lb 4 oz" */
    fun weight(kg: Double): String {
        if (usesMetric) return "${num(kg, 2)} kg"
        val totalOz = (poundsFromKG(kg) * 16).roundToInt()
        val lb = totalOz / 16
        val oz = totalOz % 16
        return if (oz == 0) "$lb lb" else "$lb lb $oz oz"
    }

    /** "54.5 cm" or "21.5 in" (inches to the nearest 0.05). */
    fun length(cm: Double): String =
        if (usesMetric) "${num(cm, 1)} cm" else "${num((inchesFromCM(cm) * 20).roundToLong() / 20.0, 2)} in"

    /** "37.8 °C" or "100.1 °F" */
    fun temperature(c: Double): String =
        if (usesMetric) "${num(c, 1)} °C" else "${num(fahrenheitFromC(c), 1)} °F"

    fun weightChange(kg: Double): String {
        val sign = if (kg < 0) "−" else "+"
        if (usesMetric) {
            val g = abs(kg) * 1000
            return if (g < 1000) "$sign${num(g, 0)} g" else "$sign${num(g / 1000, 2)} kg"
        }
        val totalOz = (abs(poundsFromKG(kg)) * 16).roundToInt()
        val lb = totalOz / 16
        val oz = totalOz % 16
        if (lb == 0) return "$sign$oz oz"
        return if (oz == 0) "$sign$lb lb" else "$sign$lb lb $oz oz"
    }

    fun lengthChange(cm: Double): String = (if (cm < 0) "−" else "+") + length(abs(cm))

    val volumeUnit get() = if (usesMetric) "mL" else "oz"
    val lengthUnit get() = if (usesMetric) "cm" else "in"
    val temperatureUnit get() = if (usesMetric) "°C" else "°F"
    /** Step for bottle and pump steppers: 10 mL or half an ounce. */
    val volumeStepML get() = if (usesMetric) 10.0 else mlFromOunces(0.5)
}

object Fmt {
    /** "45m", "1h 5m", "2h" */
    fun duration(seconds: Double): String {
        val total = max(0, seconds.roundToInt())
        val h = total / 3600
        val m = (total % 3600) / 60
        if (h > 0) return if (m > 0) "${h}h ${m}m" else "${h}h"
        if (m > 0) return "${m}m"
        return if (total > 0) "${total}s" else "0m"
    }

    /** "4:05", "1:02:09" */
    fun clock(seconds: Double): String {
        val total = max(0, seconds.toInt())
        val h = total / 3600
        val m = (total % 3600) / 60
        val s = total % 60
        return if (h > 0) String.format(Locale.US, "%d:%02d:%02d", h, m, s) else String.format(Locale.US, "%d:%02d", m, s)
    }

    /** "just now", "25m ago", "1h 20m ago" */
    fun ago(date: Long?, now: Long = System.currentTimeMillis()): String {
        if (date == null) return "—"
        val s = (now - date) / 1000
        if (s < 60) return "just now"
        val total = (s / 60).toInt()
        val h = total / 60
        val m = total % 60
        if (h == 0) return "${m}m ago"
        return if (m == 0) "${h}h ago" else "${h}h ${m}m ago"
    }

    /** Elapsed time without "ago", for labelled columns. */
    fun since(date: Long?, now: Long = System.currentTimeMillis()): String = ago(date, now).removeSuffix(" ago")

    fun time(ms: Long): String = android.text.format.DateFormat.getTimeFormat(App.context).format(Date(ms))

    /** ICU formats: the best pattern for a skeleton can use symbols java.text doesn't know (such as "c"). */
    private fun pattern(skeleton: String): android.icu.text.SimpleDateFormat =
        android.icu.text.SimpleDateFormat(android.text.format.DateFormat.getBestDateTimePattern(Locale.getDefault(), skeleton), Locale.getDefault())

    /** "Tuesday, Dec 9" */
    fun dayTitle(ms: Long): String {
        if (Day.isToday(ms)) return "Today"
        if (Day.start(ms) == Day.add(Day.start(System.currentTimeMillis()), -1)) return "Yesterday"
        return pattern("EEEEMMMd").format(Date(ms))
    }

    fun date(ms: Long): String = pattern("yMMMd").format(Date(ms))
    fun shortDate(ms: Long): String = pattern("MMMd").format(Date(ms))
    fun monthYear(ms: Long): String = pattern("MMMMy").format(Date(ms))
    fun weekdayShort(ms: Long): String = pattern("EEEEE").format(Date(ms))
    fun dateTime(ms: Long): String = "${pattern("MMMd").format(Date(ms))}, ${time(ms)}"
    fun hour(ms: Long): String = pattern("j").format(Date(ms))
}

/** Calendar days in the phone's time zone. */
object Day {
    fun start(ms: Long): Long = Calendar.getInstance().apply {
        timeInMillis = ms
        set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    fun add(ms: Long, days: Int): Long = Calendar.getInstance().apply { timeInMillis = ms; add(Calendar.DAY_OF_YEAR, days) }.timeInMillis

    fun isToday(ms: Long): Boolean = start(ms) == start(System.currentTimeMillis())

    fun hourOf(ms: Long): Int = Calendar.getInstance().apply { timeInMillis = ms }.get(Calendar.HOUR_OF_DAY)
}
