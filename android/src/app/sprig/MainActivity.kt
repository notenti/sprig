package app.sprig

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.inputmethod.InputMethodManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/** A tab's content. Rebuilt on data changes; `tick` runs every second for running timers. */
abstract class Screen(val activity: MainActivity) {
    abstract val view: View
    open fun refresh() {}
    open fun tick() {}
    open fun onShow() {}
}

/**
 * A full-screen sheet over the tabs (editors, details): Cancel on the left, the title, and an
 * optional Save on the right. The body scrolls.
 */
open class Page(val activity: MainActivity, title: String, saveTitle: String? = null) {
    val root: LinearLayout = activity.vbox()
    val body: LinearLayout = activity.vbox()
    private val saveButton: TextView?
    private val titleView: TextView
    val scroll: ScrollView

    init {
        root.setBackgroundColor(Theme.paper)
        root.isClickable = true // keeps taps from reaching the tabs underneath
        val bar = activity.hbox()
        bar.pad(8, 6)
        val close = activity.icon(R.drawable.ic_close, Theme.ink, 24)
        close.contentDescription = "Cancel"
        close.setPadding(activity.dp(10), activity.dp(10), activity.dp(10), activity.dp(10))
        close.background = activity.fill(Theme.wash, 22f)
        close.onTap { activity.pop() }
        bar.add(close, 44, 44)
        titleView = activity.label(title, 17f, 600, lines = 1).apply { gravity = Gravity.CENTER }
        bar.add(titleView, 0, WRAP, weight = 1f, start = 8, end = 8)
        if (saveTitle != null) {
            saveButton = activity.label(saveTitle, 16f, 600, Theme.paper).apply {
                gravity = Gravity.CENTER
                background = activity.fill(Theme.moss, 22f, Theme.withAlpha(Theme.paper, 0.25f))
                setPadding(activity.dp(16), 0, activity.dp(16), 0)
                onTap { if (isEnabled) onSave() }
            }
            bar.add(saveButton, WRAP, 44)
        } else {
            saveButton = null
            bar.add(activity.space(), 44, 44)
        }
        root.add(bar, MATCH, WRAP)
        scroll = ScrollView(activity).apply { isFillViewport = true; clipToPadding = false }
        body.setPadding(activity.dp(20), activity.dp(8), activity.dp(20), activity.dp(40))
        scroll.addView(body, ViewGroup.LayoutParams(MATCH, WRAP))
        root.add(scroll, MATCH, 0, weight = 1f)
    }

    fun setTitle(t: String) { titleView.text = t }
    fun setCanSave(can: Boolean) { saveButton?.setEnabledLook(can) }

    open fun onSave() {}
    open fun refresh() {}
    open fun tick() {}

    /** Adds a group label above a block of rows, like a form section header. */
    fun sectionTitle(text: String) {
        body.add(activity.label(text, 13f, 500, Theme.secondary), MATCH, WRAP, top = 22, bottom = 2)
    }

    fun footnote(text: String, color: Int = Theme.secondary): TextView =
        body.add(activity.label(text, 13f, color = color), MATCH, WRAP, top = 6)

    fun row(v: View, hairline: Boolean = true): View {
        if (hairline && body.childCount > 0 && body.getChildAt(body.childCount - 1).tag != "title") body.addHairline()
        return body.add(v, MATCH, WRAP)
    }
}

class MainActivity : Activity() {
    private lateinit var content: FrameLayout
    private lateinit var overlay: FrameLayout
    private lateinit var tabBar: LinearLayout
    private val screens = arrayOfNulls<Screen>(5)
    private var current = 0
    private val pages = mutableListOf<Page>()
    private val handler = Handler(Looper.getMainLooper())
    private val listener: () -> Unit = { onDataChanged() }
    private var ticking = false

    private val tabs = listOf(
        "Today" to R.drawable.ic_today, "History" to R.drawable.ic_history, "Insights" to R.drawable.ic_insights,
        "Growth" to R.drawable.ic_ruler, "Settings" to R.drawable.ic_settings,
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Theme.update(this)
        Tracker.start(this)

        val root = FrameLayout(this)
        root.setBackgroundColor(Theme.paper)
        val column = vbox()
        content = FrameLayout(this)
        column.add(content, MATCH, 0, weight = 1f)
        column.addHairline()
        tabBar = hbox()
        column.add(tabBar, MATCH, WRAP)
        root.add(column, MATCH, MATCH)
        overlay = FrameLayout(this)
        root.add(overlay, MATCH, MATCH)
        setContentView(root)
        // After setContentView: the window's insets controller only exists once the decor view does.
        goEdgeToEdge()

        root.setOnApplyWindowInsetsListener { _, insets ->
            val top: Int
            val bottom: Int
            val ime: Int
            if (Build.VERSION.SDK_INT >= 30) {
                val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                top = bars.top; bottom = bars.bottom
                ime = insets.getInsets(WindowInsets.Type.ime()).bottom
            } else {
                @Suppress("DEPRECATION")
                top = insets.systemWindowInsetTop
                @Suppress("DEPRECATION")
                bottom = minOf(insets.systemWindowInsetBottom, dp(48))
                @Suppress("DEPRECATION")
                ime = insets.systemWindowInsetBottom
            }
            column.setPadding(0, top, 0, bottom)
            overlay.setPadding(0, top, 0, maxOf(bottom, ime))
            insets
        }

        buildTabBar()
        select(0)
        Tracker.addListener(listener)
        Tracker.commit()
        handle(intent)
    }

    override fun onDestroy() {
        Tracker.removeListener(listener)
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    /** Requests from the widget or the notification for something to show. */
    private fun handle(intent: Intent?) {
        val diaper = DiaperKind.of(intent?.getStringExtra(EXTRA_DIAPER)) ?: return
        intent?.removeExtra(EXTRA_DIAPER)
        select(0)
        while (pages.isNotEmpty()) pop()
        push(DiaperEditor(this, null, diaper))
    }

    override fun onResume() {
        super.onResume()
        ticking = true
        handler.post(tickRunnable)
        screens[current]?.refresh()
    }

    override fun onPause() {
        ticking = false
        handler.removeCallbacks(tickRunnable)
        super.onPause()
    }

    private val tickRunnable = object : Runnable {
        override fun run() {
            if (!ticking) return
            screens[current]?.tick()
            pages.lastOrNull()?.tick()
            handler.postDelayed(this, 1000 - System.currentTimeMillis() % 1000)
        }
    }

    private fun onDataChanged() {
        screens[current]?.refresh()
        pages.lastOrNull()?.refresh()
    }

    private fun goEdgeToEdge() {
        val w = window
        w.statusBarColor = Color.TRANSPARENT
        w.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false)
            val light = if (Theme.dark) 0 else
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            w.insetsController?.setSystemBarsAppearance(
                light, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
            )
        } else {
            @Suppress("DEPRECATION")
            var flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            @Suppress("DEPRECATION")
            if (!Theme.dark) flags = flags or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
            @Suppress("DEPRECATION")
            w.decorView.systemUiVisibility = flags
        }
    }

    private fun buildTabBar() {
        tabBar.removeAllViews()
        tabs.forEachIndexed { i, (title, iconRes) ->
            val on = i == current
            val color = if (on) Theme.moss else Theme.secondary
            val item = vbox(Gravity.CENTER_HORIZONTAL)
            item.pad(0, 8)
            item.add(icon(iconRes, color, 24), WRAP, WRAP)
            item.add(label(title, 11f, if (on) 600 else 500, color), WRAP, WRAP, top = 2)
            item.contentDescription = title
            item.isSelected = on
            item.background = fill(android.graphics.Color.TRANSPARENT, 0f)
            item.onTap { select(i) }
            tabBar.add(item, 0, WRAP, weight = 1f)
        }
    }

    fun select(i: Int) {
        current = i
        val screen = screens[i] ?: when (i) {
            0 -> TodayScreen(this)
            1 -> HistoryScreen(this)
            2 -> InsightsScreen(this)
            3 -> GrowthScreen(this)
            else -> SettingsScreen(this)
        }.also { screens[i] = it }
        content.removeAllViews()
        content.addView(screen.view, FrameLayout.LayoutParams(MATCH, MATCH))
        screen.refresh()
        screen.onShow()
        buildTabBar()
    }

    fun push(page: Page) {
        hideKeyboard()
        pages.add(page)
        overlay.addView(page.root, FrameLayout.LayoutParams(MATCH, MATCH))
        page.root.translationY = dp(40).toFloat()
        page.root.alpha = 0f
        page.root.animate().translationY(0f).alpha(1f).setDuration(180).start()
    }

    fun pop() {
        hideKeyboard()
        val page = pages.removeLastOrNull() ?: return
        overlay.removeView(page.root)
        screens[current]?.refresh()
        pages.lastOrNull()?.refresh()
    }

    fun popAll() { while (pages.isNotEmpty()) pop() }

    private fun hideKeyboard() {
        val v = currentFocus ?: return
        (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(v.windowToken, 0)
        v.clearFocus()
    }

    @Deprecated("Back handling for a plain Activity")
    override fun onBackPressed() {
        when {
            pages.isNotEmpty() -> pop()
            current != 0 -> select(0)
            else -> @Suppress("DEPRECATION") super.onBackPressed()
        }
    }

    /** Asks once for notifications, so a running feed can show on the lock screen. */
    fun askForNotificationsOnce() {
        if (Build.VERSION.SDK_INT < 33 || Prefs.askedForNotifications) return
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return
        Prefs.askedForNotifications = true
        requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
    }

    private var onDocument: ((android.net.Uri) -> Unit)? = null

    /** Asks where to save a new file (the system file picker), then hands over its address. */
    fun createDocument(name: String, mime: String, then: (android.net.Uri) -> Unit) {
        onDocument = then
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name)
        @Suppress("DEPRECATION")
        startActivityForResult(intent, 2)
    }

    /** Asks for a file to read (the system file picker). */
    fun openDocument(then: (android.net.Uri) -> Unit) {
        onDocument = then
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("text/csv", "text/comma-separated-values", "text/plain", "application/csv"))
        @Suppress("DEPRECATION")
        startActivityForResult(intent, 2)
    }

    @Deprecated("Plain Activity result")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        val uri = data?.data
        if (requestCode == 2 && resultCode == RESULT_OK && uri != null) onDocument?.invoke(uri)
        onDocument = null
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        NursingNotification.sync(this)
    }

    /** The large page title with trailing actions, as at the top of each tab. */
    fun titleBar(title: String, vararg actions: View): LinearLayout {
        val row = hbox()
        row.setPadding(dp(20), dp(12), dp(12), dp(4))
        row.add(label(title, 34f, 700), 0, WRAP, weight = 1f)
        for (a in actions) row.add(a, WRAP, WRAP, start = 4)
        return row
    }

    fun toolbarIcon(res: Int, description: String, action: (View) -> Unit): ImageView {
        val v = icon(res, Theme.moss, 24)
        v.contentDescription = description
        v.setPadding(dp(10), dp(10), dp(10), dp(10))
        v.background = fill(Theme.wash, 22f)
        v.isClickable = true
        v.setOnClickListener { it.haptic(); action(it) }
        v.layoutParams = LinearLayout.LayoutParams(dp(44), dp(44))
        return v
    }

    companion object {
        const val EXTRA_DIAPER = "app.sprig.diaper"
    }
}
