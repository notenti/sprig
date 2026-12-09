package app.sprig

import android.app.AlertDialog
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.text.InputType
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.PopupWindow
import android.widget.TextView
import android.text.format.DateFormat as AndroidDateFormat
import java.util.Calendar

// A small toolkit for building Sprig's screens in code: flat controls, hairlines, Allo everywhere.

const val MATCH = MATCH_PARENT
const val WRAP = WRAP_CONTENT

fun Context.label(
    text: CharSequence = "", size: Float = 17f, weight: Int = 400, color: Int = Theme.ink,
    display: Boolean = size >= 24f, lines: Int = 0,
): TextView = TextView(this).apply {
    this.text = text
    setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
    typeface = Theme.font(weight, display)
    setTextColor(color)
    includeFontPadding = true
    if (lines > 0) {
        maxLines = lines
        ellipsize = TextUtils.TruncateAt.END
    }
    if (display) fontFeatureSettings = "tnum"
}

/** Big numbers with tabular digits so timers don't jitter. */
fun Context.figure(text: String, size: Float, weight: Int = 500, color: Int = Theme.ink) =
    label(text, size, weight, color, display = size >= 24f).apply { fontFeatureSettings = "tnum"; maxLines = 1 }

fun Context.secondary(text: CharSequence, size: Float = 13f) = label(text, size, color = Theme.secondary)

fun Context.vbox(gravity: Int = Gravity.START) = LinearLayout(this).apply {
    orientation = LinearLayout.VERTICAL
    this.gravity = gravity
}

fun Context.hbox(gravity: Int = Gravity.CENTER_VERTICAL) = LinearLayout(this).apply {
    orientation = LinearLayout.HORIZONTAL
    this.gravity = gravity
}

/** Adds a child with size, weight and margins in dp. */
fun <T : View> ViewGroup.add(
    v: T, w: Int = MATCH, h: Int = WRAP, weight: Float = 0f,
    top: Int = 0, bottom: Int = 0, start: Int = 0, end: Int = 0, gravity: Int = -1,
): T {
    val c = context
    val ww = if (w > 0) c.dp(w) else w
    val hh = if (h > 0) c.dp(h) else h
    val lp: ViewGroup.MarginLayoutParams = when (this) {
        is LinearLayout -> LinearLayout.LayoutParams(ww, hh, weight).also { if (gravity != -1) it.gravity = gravity }
        is FrameLayout -> FrameLayout.LayoutParams(ww, hh).also { if (gravity != -1) it.gravity = gravity }
        else -> ViewGroup.MarginLayoutParams(ww, hh)
    }
    lp.setMargins(c.dp(start), c.dp(top), c.dp(end), c.dp(bottom))
    lp.marginStart = c.dp(start)
    lp.marginEnd = c.dp(end)
    addView(v, lp)
    return v
}

fun View.pad(all: Int) = apply { setPadding(dp(all), dp(all), dp(all), dp(all)) }
fun View.pad(h: Int, v: Int) = apply { setPadding(dp(h), dp(v), dp(h), dp(v)) }

fun Context.space() = View(this)

fun Context.hairline() = View(this).apply { setBackgroundColor(Theme.hairline) }

fun LinearLayout.addHairline(top: Int = 0, bottom: Int = 0, start: Int = 0) {
    val v = context.hairline()
    add(v, MATCH, 0, top = top, bottom = bottom, start = start).layoutParams.height = 1.coerceAtLeast(context.dp(0.5f))
}

fun Context.icon(res: Int, color: Int = Theme.ink, size: Int = 20) = ImageView(this).apply {
    setImageResource(res)
    imageTintList = ColorStateList.valueOf(color)
    scaleType = ImageView.ScaleType.FIT_CENTER
    layoutParams = LinearLayout.LayoutParams(dp(size), dp(size))
}

fun View.haptic() {
    performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
}

fun View.onTap(block: () -> Unit) = apply {
    isClickable = true
    setOnClickListener { haptic(); block() }
}

/** Rounded fill with a press ripple. */
fun Context.fill(color: Int, corner: Float = Theme.CORNER, pressColor: Int = Theme.withAlpha(Theme.ink, 0.12f)): Drawable {
    val shape = GradientDrawable().apply { cornerRadius = dp(corner).toFloat(); setColor(color) }
    val mask = GradientDrawable().apply { cornerRadius = dp(corner).toFloat(); setColor(Color.WHITE) }
    return RippleDrawable(ColorStateList.valueOf(pressColor), shape, mask)
}

fun Context.gradientFill(colors: IntArray, corner: Float = Theme.CORNER): Drawable {
    val shape = GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, colors).apply { cornerRadius = dp(corner).toFloat() }
    val mask = GradientDrawable().apply { cornerRadius = dp(corner).toFloat(); setColor(Color.WHITE) }
    return RippleDrawable(ColorStateList.valueOf(Theme.withAlpha(Theme.ink, 0.12f)), shape, mask)
}

enum class ButtonStyle { LINE, PROMINENT, TINTED, SOLID }

/**
 * Flat button: a soft fill (neutral or tinted), or a solid color. No shadow.
 * The label can hold an icon on its leading side.
 */
fun Context.button(
    title: String, style: ButtonStyle = ButtonStyle.LINE, color: Int = Theme.moss, iconRes: Int? = null,
    tints: IntArray? = null, size: Float = 15f, action: () -> Unit,
): LinearLayout {
    val box = hbox(Gravity.CENTER)
    val fg = when (style) {
        ButtonStyle.PROMINENT, ButtonStyle.SOLID -> Theme.paper
        else -> Theme.ink
    }
    box.background = when (style) {
        ButtonStyle.LINE -> fill(Theme.wash)
        ButtonStyle.PROMINENT -> fill(Theme.moss, pressColor = Theme.withAlpha(Theme.paper, 0.25f))
        ButtonStyle.SOLID -> fill(color, pressColor = Theme.withAlpha(Theme.paper, 0.25f))
        ButtonStyle.TINTED -> if (tints != null && tints.size > 1) gradientFill(tints.map { Theme.tint(it) }.toIntArray())
            else fill(Theme.tint(color))
    }
    box.pad(14, 12)
    box.minimumHeight = dp(44)
    if (iconRes != null) box.add(icon(iconRes, fg, 18), WRAP, WRAP, end = if (title.isEmpty()) 0 else 6)
    if (title.isNotEmpty()) box.add(label(title, size, 500, fg, lines = 1), WRAP, WRAP)
    box.contentDescription = title
    box.onTap(action)
    return box
}

fun View.setEnabledLook(enabled: Boolean) {
    isEnabled = enabled
    alpha = if (enabled) 1f else 0.4f
}

/** A section's title with its glyph, and optional trailing content. Sentence case. */
fun Context.sectionHeader(title: String, iconRes: Int? = null, tint: Int = Theme.moss, trailing: View? = null): LinearLayout {
    val row = hbox()
    if (iconRes != null) row.add(icon(iconRes, tint, 18), WRAP, WRAP, end = 8)
    row.add(label(title, 20f, 600, display = false), 0, WRAP, weight = 1f)
    if (trailing != null) row.add(trailing, WRAP, WRAP)
    return row
}

/** iOS-style segmented control: a quiet track with the selected segment raised in paper. */
class Segmented<T>(
    context: Context, private val items: List<Pair<T, String>>, selected: T, private val onChange: (T) -> Unit,
) : LinearLayout(context) {
    var value: T = selected
        private set
    private val labels = mutableListOf<TextView>()

    init {
        orientation = HORIZONTAL
        background = GradientDrawable().apply { cornerRadius = dp(9).toFloat(); setColor(Theme.wash) }
        setPadding(dp(2), dp(2), dp(2), dp(2))
        for ((v, title) in items) {
            val t = context.label(title, 14f, 500, lines = 1)
            t.gravity = Gravity.CENTER
            t.setPadding(dp(6), dp(7), dp(6), dp(7))
            t.onTap { select(v) }
            add(t, 0, WRAP, weight = 1f)
            labels.add(t)
        }
        refresh()
    }

    fun select(v: T) {
        if (v == value) return
        value = v
        refresh()
        onChange(v)
    }

    private fun refresh() {
        items.forEachIndexed { i, (v, _) ->
            val on = v == value
            labels[i].background = if (on) GradientDrawable().apply {
                cornerRadius = dp(7).toFloat(); setColor(if (Theme.dark) Theme.hairline else Theme.paper)
            } else null
            labels[i].typeface = Theme.font(if (on) 600 else 500)
            labels[i].isSelected = on
        }
    }
}

/** A row in a form: title on the left, content on the right, at least 52dp tall. */
fun Context.formRow(title: String, trailing: View? = null, titleColor: Int = Theme.ink): LinearLayout {
    val row = hbox()
    row.minimumHeight = dp(52)
    row.add(label(title, 17f, color = titleColor), 0, WRAP, weight = 1f)
    if (trailing != null) row.add(trailing, WRAP, WRAP)
    return row
}

/** "Title   value   (−)(+)" */
class Stepper(
    context: Context, title: String, private val format: () -> String,
    private val onMinus: () -> Unit, private val onPlus: () -> Unit, private val onChange: () -> Unit = {},
) : LinearLayout(context) {
    private val value: TextView

    init {
        orientation = HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        minimumHeight = dp(52)
        add(context.label(title), 0, WRAP, weight = 1f)
        value = add(context.label(format(), color = Theme.secondary).apply { fontFeatureSettings = "tnum" }, WRAP, WRAP, end = 12)
        val pair = context.hbox()
        pair.background = GradientDrawable().apply { cornerRadius = dp(9).toFloat(); setColor(Theme.wash) }
        for ((glyph, act) in listOf("−" to onMinus, "+" to onPlus)) {
            val b = context.label(glyph, 20f, 500)
            b.gravity = Gravity.CENTER
            b.contentDescription = if (glyph == "+") "Increase $title" else "Decrease $title"
            b.background = context.fill(Color.TRANSPARENT, 9f)
            b.onTap { act(); refresh(); onChange() }
            pair.add(b, 48, 36)
        }
        add(pair, WRAP, WRAP)
    }

    fun refresh() { value.text = format() }
}

/** A text field styled for forms. */
fun Context.field(hint: String, text: String = "", numeric: Boolean = false, multiline: Boolean = false): EditText =
    EditText(this).apply {
        setText(text)
        this.hint = hint
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
        typeface = Theme.font(400)
        setTextColor(Theme.ink)
        setHintTextColor(Theme.tertiary)
        background = null
        setPadding(0, dp(14), 0, dp(14))
        inputType = when {
            numeric -> InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL
            multiline -> InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            else -> InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS
        }
        if (numeric) {
            gravity = Gravity.END or Gravity.CENTER_VERTICAL
            fontFeatureSettings = "tnum"
        }
    }

/** A tappable date and time that can't go past now. */
class DateTimeRow(context: Context, title: String, var value: Long, private val dateOnly: Boolean = false, private val onChange: (Long) -> Unit = {}) :
    LinearLayout(context) {
    private val text: TextView

    init {
        orientation = HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        minimumHeight = dp(52)
        add(context.label(title), 0, WRAP, weight = 1f)
        text = add(context.label("", 16f, 500), WRAP, WRAP)
        text.background = context.fill(Theme.wash, 8f)
        text.pad(12, 7)
        text.onTap { pick() }
        refresh()
    }

    private fun refresh() {
        text.text = if (dateOnly) Fmt.date(value) else if (Day.isToday(value)) "Today, ${Fmt.time(value)}" else Fmt.dateTime(value)
    }

    private fun pick() {
        val cal = Calendar.getInstance().apply { timeInMillis = value }
        val dlg = DatePickerDialog(context, { _, y, m, d ->
            cal.set(y, m, d)
            if (dateOnly) {
                set(Day.start(cal.timeInMillis))
            } else {
                TimePickerDialog(context, { _, h, min ->
                    cal.set(Calendar.HOUR_OF_DAY, h); cal.set(Calendar.MINUTE, min); cal.set(Calendar.SECOND, 0)
                    set(cal.timeInMillis)
                }, cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE), AndroidDateFormat.is24HourFormat(context)).show()
            }
        }, cal.get(Calendar.YEAR), cal.get(Calendar.MONTH), cal.get(Calendar.DAY_OF_MONTH))
        dlg.datePicker.maxDate = System.currentTimeMillis()
        dlg.show()
    }

    private fun set(v: Long) {
        // Entries can't be in the future.
        value = minOf(v, System.currentTimeMillis())
        refresh()
        onChange(value)
    }
}

data class MenuItem(val title: String, val iconRes: Int? = null, val color: Int? = null, val destructive: Boolean = false, val action: () -> Unit)

/** A small popup menu in Allo, anchored under a view. */
fun showMenu(anchor: View, items: List<MenuItem>) {
    val c = anchor.context
    val list = c.vbox()
    list.background = GradientDrawable().apply {
        cornerRadius = c.dp(14).toFloat()
        setColor(if (Theme.dark) Theme.wash else Theme.paper)
        setStroke(1, Theme.hairline)
    }
    list.setPadding(0, c.dp(6), 0, c.dp(6))
    val popup = PopupWindow(list, c.dp(260), WRAP, true)
    for (item in items) {
        val row = c.hbox()
        row.pad(16, 12)
        row.background = c.fill(Color.TRANSPARENT, 0f)
        val color = if (item.destructive) Theme.live else Theme.ink
        row.add(c.label(item.title, 16f, color = color), 0, WRAP, weight = 1f)
        if (item.iconRes != null) row.add(c.icon(item.iconRes, item.color ?: color, 20), WRAP, WRAP)
        row.onTap { popup.dismiss(); item.action() }
        list.add(row, MATCH, WRAP)
    }
    popup.elevation = c.dp(12).toFloat()
    popup.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
    popup.showAsDropDown(anchor, -c.dp(200), 0)
}

fun confirm(context: Context, title: String, button: String, action: () -> Unit) {
    AlertDialog.Builder(context)
        .setTitle(title)
        .setPositiveButton(button) { _, _ -> action() }
        .setNegativeButton("Cancel", null)
        .show()
        .also { d -> d.getButton(AlertDialog.BUTTON_POSITIVE)?.setTextColor(Theme.live) }
}

/** A horizontally scrolling row of chips. */
fun Context.chipRow(): Pair<HorizontalScrollView, LinearLayout> {
    val scroll = HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false }
    val row = hbox()
    scroll.addView(row)
    return scroll to row
}

/** A filled circle, for the "running" dot. */
class Dot(context: Context, private val color: Int, private val sizeDp: Int = 7) : View(context) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = this@Dot.color }
    override fun onMeasure(w: Int, h: Int) = setMeasuredDimension(dp(sizeDp), dp(sizeDp))
    override fun onDraw(canvas: Canvas) = canvas.drawCircle(width / 2f, height / 2f, width / 2f, p)
}

/** The pee and/or poop glyph for a diaper, in its woodland color. */
fun Context.diaperGlyph(kind: DiaperKind, size: Int = 18): LinearLayout {
    val row = hbox(Gravity.CENTER)
    if (kind.hasPee) row.add(icon(R.drawable.ic_pee, Theme.pee, size), WRAP, WRAP)
    if (kind.hasPoop) row.add(icon(R.drawable.ic_poop, Theme.poop, (size * 0.7f).toInt()), WRAP, WRAP, start = if (kind.hasPee) 2 else 0)
    row.contentDescription = kind.title
    return row
}

/** "4 feeds · 💧6 · ●1" with glyphs standing in for the words pee and poop. */
fun Context.daySummary(feeds: Int, pee: Int, poop: Int, size: Float = 13f): LinearLayout {
    val row = hbox()
    row.add(secondary("$feeds ${if (feeds == 1) "feed" else "feeds"}", size), WRAP, WRAP, end = 10)
    row.add(icon(R.drawable.ic_pee, Theme.pee, 13), WRAP, WRAP, end = 3)
    row.add(secondary("$pee", size), WRAP, WRAP, end = 10)
    row.add(icon(R.drawable.ic_poop, Theme.poop, 9), WRAP, WRAP, end = 3)
    row.add(secondary("$poop", size), WRAP, WRAP)
    row.contentDescription = "$feeds feeds, $pee pee, $poop poop"
    return row
}
