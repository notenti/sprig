package app.sprig

import android.content.Context
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.view.View
import kotlin.math.max

/**
 * Sprig's design system: warm charcoal on white, hairlines instead of cards, and woodland colors
 * that each stand for one thing (pine left, amber right, rain pee, bark poop, heather bottle,
 * clay pumping, berry running, moss actions). Care and health stay in ink.
 */
object Theme {
    var dark = false
        private set

    fun update(context: Context) {
        dark = (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    }

    private fun c(light: Int, dark: Int): Int = (if (this.dark) dark else light) or 0xFF000000.toInt()

    val moss get() = c(0x4E6B43, 0x93B285)
    val pine get() = c(0x2F6B5D, 0x7DBDAB)
    val amber get() = c(0xC07A2B, 0xE2A45C)
    val berry get() = c(0xA6402E, 0xD9705B)
    val rain get() = c(0x3F7BAA, 0x82B2D8)
    val bark get() = c(0x7A5A3E, 0xA88363)
    val heather get() = c(0x7A6596, 0xB3A2D1)
    val clay get() = c(0xA35D6A, 0xD8939F)

    val ink get() = c(0x2F2D29, 0xECE9E1)
    val stone get() = c(0xB2ADA3, 0x6F6B63)
    val paper get() = c(0xFFFFFF, 0x151515)
    val wash get() = c(0xF1EFE8, 0x292826)
    val hairline get() = c(0xE3E0D7, 0x3A3834)
    /** Secondary text: ink at 60%. */
    val secondary get() = withAlpha(ink, 0.6f)
    val tertiary get() = withAlpha(ink, 0.35f)

    val left get() = pine
    val right get() = amber
    val pee get() = rain
    val poop get() = bark
    val live get() = berry
    val bottle get() = heather
    val pump get() = clay

    fun side(s: Side) = if (s == Side.LEFT) left else right

    /** Each log type's color. Care and health stay in ink. */
    fun kind(k: EventKind) = when (k) {
        EventKind.BOTTLE -> bottle
        EventKind.PUMP -> pump
        else -> ink
    }

    /** A soft fill in a woodland color, for controls and selected states. */
    fun tint(color: Int, pressed: Boolean = false) = withAlpha(color, if (pressed) 0.24f else 0.13f)

    fun withAlpha(color: Int, a: Float): Int = (color and 0x00FFFFFF) or ((a * 255).toInt().coerceIn(0, 255) shl 24)

    fun poopSwatch(p: PoopColor): Int = when (p) {
        PoopColor.YELLOW -> Color.rgb(217, 168, 43)
        PoopColor.GREEN -> Color.rgb(115, 135, 56)
        PoopColor.BROWN -> Color.rgb(122, 82, 48)
        PoopColor.BLACK -> Color.rgb(33, 28, 26)
        PoopColor.RED -> Color.rgb(179, 64, 46)
        PoopColor.WHITE -> Color.rgb(237, 230, 214)
    }

    const val CORNER = 10f

    // MARK: Type

    private val faces = HashMap<String, Typeface>()

    /** Allo at a weight (400 regular … 700 bold). Large sizes use its Display optical size. */
    fun font(weight: Int = 400, display: Boolean = false): Typeface {
        val key = "$weight-$display"
        return faces.getOrPut(key) {
            try {
                Typeface.Builder(App.context.assets, "fonts/AlloVariable.ttf")
                    .setFontVariationSettings("'wght' $weight, 'opsz' ${if (display) 32 else 14}, 'ROND' 50")
                    .build() ?: Typeface.DEFAULT
            } catch (t: Throwable) {
                Typeface.DEFAULT
            }
        }
    }
}

/** dp to px. */
fun Context.dp(v: Float): Int = (v * resources.displayMetrics.density + 0.5f).toInt()
fun Context.dp(v: Int): Int = dp(v.toFloat())
fun View.dp(v: Int): Int = context.dp(v)
fun View.dpf(v: Float): Float = v * resources.displayMetrics.density

/**
 * The two sides drawn as a bra: left cup on the left, right on the right, each filled from the
 * bottom by its share of the feed. A side with no time is a pale outline. Port of the iOS Cups.
 */
object CupsArt {
    const val ASPECT = 39f / 20f

    fun draw(canvas: Canvas, x: Float, y: Float, height: Float, left: Double, right: Double, tint: Int? = null) {
        val u = height / 20f
        val top = max(max(left, right), 0.0001)
        val line = max(1f, 1.3f * u)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        for ((side, value) in listOf(Side.LEFT to left, Side.RIGHT to right)) {
            val mirror = side == Side.RIGHT
            val dx = if (mirror) 19f else 0f
            fun px(ix: Float) = x + ((if (mirror) 20 - ix else ix) + dx) * u
            fun py(iy: Float) = y + iy * u
            val cup = Path().apply {
                moveTo(px(3f), py(4.5f))
                cubicTo(px(8f), py(6.5f), px(14f), py(9f), px(19f), py(11f))
                cubicTo(px(17.5f), py(16f), px(14f), py(18.5f), px(10f), py(18.5f))
                cubicTo(px(5f), py(18.5f), px(1.8f), py(14.5f), px(1.8f), py(9.5f))
                cubicTo(px(1.8f), py(7.4f), px(2.3f), py(5.8f), px(3f), py(4.5f))
                close()
            }
            val strap = Path().apply { moveTo(px(3f), py(4.6f)); lineTo(px(3.8f), py(0.6f)) }
            val empty = value <= 0
            val color = tint ?: Theme.side(side)
            val strong = if (tint == null) 1f else 0.85f
            val edge = Theme.withAlpha(color, if (empty) 0.45f else strong)
            if (!empty) {
                paint.style = Paint.Style.FILL
                paint.color = Theme.withAlpha(color, 0.22f)
                canvas.drawPath(cup, paint)
                val share = (value / top).toFloat()
                val fillTop = py(18.5f - 14f * share)
                canvas.save()
                canvas.clipPath(cup)
                paint.color = Theme.withAlpha(color, strong)
                canvas.drawRect(x, fillTop, x + height * ASPECT, y + height, paint)
                canvas.restore()
            }
            paint.style = Paint.Style.STROKE
            paint.strokeWidth = line
            paint.strokeJoin = Paint.Join.ROUND
            paint.strokeCap = Paint.Cap.ROUND
            paint.color = edge
            canvas.drawPath(cup, paint)
            canvas.drawPath(strap, paint)
        }
    }
}

/** A View that draws the cups at its height. */
class CupsView(context: Context, var left: Double, var right: Double, private val heightDp: Int, var tint: Int? = null) : View(context) {
    init {
        contentDescription = listOf(Side.LEFT to left, Side.RIGHT to right).filter { it.second > 0 }
            .joinToString(", ") { "${it.first.title} ${Fmt.duration(it.second)}" }
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val h = dp(heightDp)
        setMeasuredDimension((h * CupsArt.ASPECT).toInt() + 2, h)
    }

    override fun onDraw(canvas: Canvas) = CupsArt.draw(canvas, 1f, 0f, height.toFloat(), left, right, tint)

    companion object {
        fun side(context: Context, side: Side, heightDp: Int, tint: Int? = null) =
            CupsView(context, if (side == Side.LEFT) 1.0 else 0.0, if (side == Side.RIGHT) 1.0 else 0.0, heightDp, tint).also {
                it.contentDescription = side.title
            }

        fun feed(context: Context, feed: Feed, heightDp: Int) =
            CupsView(context, feed.seconds(Side.LEFT), feed.seconds(Side.RIGHT), heightDp)
    }
}

/** A small berry sprig: a curved stem, alternating leaves and a cluster of berries. */
class SprigMarkView(context: Context) : View(context) {
    override fun onDraw(canvas: Canvas) {
        val s = minOf(width, height).toFloat()
        val ox = (width - s) / 2
        val oy = (height - s) / 2
        fun x(v: Float) = ox + v * s
        fun y(v: Float) = oy + v * s
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.color = Theme.moss
        p.style = Paint.Style.STROKE
        p.strokeWidth = max(1f, s * 0.045f)
        p.strokeCap = Paint.Cap.ROUND
        canvas.drawPath(Path().apply {
            moveTo(x(0.22f), y(0.94f))
            cubicTo(x(0.30f), y(0.62f), x(0.48f), y(0.36f), x(0.66f), y(0.24f))
        }, p)
        p.style = Paint.Style.FILL
        val leaves = listOf(
            Triple(0.27f, 0.74f, -2.35), Triple(0.37f, 0.58f, 0.35), Triple(0.42f, 0.50f, -2.20), Triple(0.53f, 0.37f, 0.20),
        )
        for ((lx, ly, angle) in leaves) {
            val len = s * 0.25f
            val wid = s * 0.10f
            canvas.save()
            canvas.translate(x(lx), y(ly))
            canvas.rotate(Math.toDegrees(angle).toFloat())
            canvas.drawPath(Path().apply {
                moveTo(0f, 0f); quadTo(len * 0.5f, -wid, len, 0f); quadTo(len * 0.5f, wid, 0f, 0f)
            }, p)
            canvas.restore()
        }
        val r = s * 0.075f
        for ((bx, by) in listOf(0.70f to 0.17f, 0.82f to 0.22f, 0.74f to 0.30f, 0.62f to 0.13f)) {
            p.color = Theme.berry
            canvas.drawCircle(x(bx), y(by), r, p)
            p.color = Theme.withAlpha(Color.WHITE, 0.45f)
            val h = r * 0.35f
            canvas.drawOval(RectF(x(bx) - r * 0.45f, y(by) - r * 0.55f, x(bx) - r * 0.45f + h, y(by) - r * 0.55f + h), p)
        }
    }
}
