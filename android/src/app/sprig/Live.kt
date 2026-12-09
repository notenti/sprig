package app.sprig

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.drawable.Icon
import android.os.Build
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import android.widget.Toast

private const val FLAGS = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT

private fun broadcast(context: Context, action: String, code: Int): PendingIntent =
    PendingIntent.getBroadcast(context, code, Intent(context, ActionReceiver::class.java).setAction(action), FLAGS)

private fun openApp(context: Context, code: Int = 0, diaper: DiaperKind? = null): PendingIntent {
    val intent = Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    if (diaper != null) intent.putExtra(MainActivity.EXTRA_DIAPER, diaper.raw)
    return PendingIntent.getActivity(context, code, intent, FLAGS)
}

/** Buttons on the notification and the widget. They run here, in the app, and go through Tracker. */
class ActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Tracker.start(context)
        when (intent.action) {
            START_LEFT -> Tracker.tap(Side.LEFT)
            START_RIGHT -> Tracker.tap(Side.RIGHT)
            PAUSE -> Tracker.pauseOrResume()
            SWITCH -> Tracker.switchSide()
            DONE -> Tracker.finish()
            STOP_TUMMY -> Tracker.stopTummyTime()
            PEE, POOP -> {
                val kind = if (intent.action == PEE) DiaperKind.PEE else DiaperKind.POOP
                Tracker.logDiaper(kind)
                Toast.makeText(context, "Logged ${kind.title.lowercase()}", Toast.LENGTH_SHORT).show()
            }
        }
    }

    companion object {
        const val START_LEFT = "app.sprig.START_LEFT"
        const val START_RIGHT = "app.sprig.START_RIGHT"
        const val PAUSE = "app.sprig.PAUSE"
        const val SWITCH = "app.sprig.SWITCH"
        const val DONE = "app.sprig.DONE"
        const val STOP_TUMMY = "app.sprig.STOP_TUMMY"
        const val PEE = "app.sprig.PEE"
        const val POOP = "app.sprig.POOP"
    }
}

/**
 * The Live Activity's Android counterpart: an ongoing notification while a feed, a bottle or tummy
 * time is running, with a running clock and buttons that say what they do.
 */
object NursingNotification {
    private const val CHANNEL = "running"
    private const val FEED_ID = 1
    private const val BOTTLE_ID = 2
    private const val TUMMY_ID = 3

    fun sync(context: Context) {
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        if (Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        if (nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Running timers", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Shows a feed, bottle or tummy time while it's running, with buttons to pause, switch and finish."
                setShowBadge(false)
            })
        }
        val feed = Tracker.activeFeed()
        if (feed != null) nm.notify(FEED_ID, feedNotification(context, feed)) else nm.cancel(FEED_ID)
        val bottle = Tracker.runningBottle()
        if (bottle != null) nm.notify(BOTTLE_ID, timerNotification(context, "Bottle", bottle, null)) else nm.cancel(BOTTLE_ID)
        val tummy = Tracker.runningTummyTime()
        if (tummy != null) {
            val stop = Notification.Action.Builder(Icon.createWithResource(context, R.drawable.ic_check), "Stop",
                broadcast(context, ActionReceiver.STOP_TUMMY, 20)).build()
            nm.notify(TUMMY_ID, timerNotification(context, "Tummy time", tummy, stop))
        } else nm.cancel(TUMMY_ID)
    }

    private fun base(context: Context) = Notification.Builder(context, CHANNEL)
        .setSmallIcon(R.drawable.ic_feed)
        .setColor(0xFF4E6B43.toInt())
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setCategory(Notification.CATEGORY_STOPWATCH)
        .setVisibility(Notification.VISIBILITY_PUBLIC)
        .setContentIntent(openApp(context))

    private fun feedNotification(context: Context, feed: Feed): Notification {
        val now = System.currentTimeMillis()
        val side = feed.runningSide ?: feed.lastSide ?: Side.LEFT
        val sideMs = (feed.seconds(side, now) * 1000).toLong()
        val totals = Side.entries.filter { feed.seconds(it, now) > 0 || it == side }
            .joinToString(" · ") { "${it.title} ${Fmt.clock(feed.seconds(it, now))}" }
        val b = base(context)
            .setContentTitle(if (feed.isPaused) "Paused on ${side.title}" else "Nursing on ${side.title}")
            .setContentText(if (feed.isPaused) totals else "Started ${Fmt.time(feed.start)}")
            .setSubText(if (feed.isPaused) "Paused" else null)
        if (!feed.isPaused) {
            b.setUsesChronometer(true).setShowWhen(true).setWhen(now - sideMs)
        } else {
            b.setShowWhen(false)
        }
        val pause = Notification.Action.Builder(
            Icon.createWithResource(context, if (feed.isPaused) R.drawable.ic_play else R.drawable.ic_pause),
            if (feed.isPaused) "Resume ${side.title.lowercase()}" else "Pause", broadcast(context, ActionReceiver.PAUSE, 10),
        ).build()
        val switch = Notification.Action.Builder(Icon.createWithResource(context, R.drawable.ic_swap),
            "Switch to ${side.other.title.lowercase()}", broadcast(context, ActionReceiver.SWITCH, 11)).build()
        val done = Notification.Action.Builder(Icon.createWithResource(context, R.drawable.ic_check), "Done",
            broadcast(context, ActionReceiver.DONE, 12)).build()
        return b.addAction(pause).addAction(switch).addAction(done).build()
    }

    private fun timerNotification(context: Context, title: String, e: Event, action: Notification.Action?): Notification {
        val b = base(context)
            .setContentTitle(title)
            .setContentText("Started ${Fmt.time(e.date)}")
            .setUsesChronometer(true).setShowWhen(true).setWhen(e.date)
        if (action != null) b.addAction(action)
        return b.build()
    }
}

/**
 * "Since last" on the home screen. Between feeds: time since the last feed (a bottle when it's
 * newer), the side to start on, and Pee and Poop. While nursing: the side in use and its time, and
 * the buttons become a remote (pause, switch, done).
 */
class SprigWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        Tracker.start(context)
        render(context, manager, ids)
    }

    companion object {
        fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context) ?: return
            val ids = manager.getAppWidgetIds(ComponentName(context, SprigWidget::class.java))
            if (ids.isNotEmpty()) render(context, manager, ids)
        }

        private fun render(context: Context, manager: AppWidgetManager, ids: IntArray) {
            manager.updateAppWidget(ids, build(context))
        }

        /** The widget's views for the current state. */
        fun build(context: Context): RemoteViews {
            val v = RemoteViews(context.packageName, R.layout.widget)
            v.setOnClickPendingIntent(R.id.root, openApp(context, 30))
            val now = System.currentTimeMillis()
            val elapsedNow = SystemClock.elapsedRealtime()
            val feed = Tracker.activeFeed()
            if (feed != null) {
                val side = feed.runningSide ?: feed.lastSide ?: Side.LEFT
                v.setTextViewText(R.id.caption, if (feed.isPaused) "Paused on ${side.title}" else "On ${side.title}")
                v.setViewVisibility(R.id.clock, View.VISIBLE)
                v.setViewVisibility(R.id.idle_value, View.GONE)
                v.setChronometer(R.id.clock, elapsedNow - (feed.seconds(side, now) * 1000).toLong(), null, !feed.isPaused)
                v.setTextViewText(R.id.detail, "Since ${Fmt.time(feed.start)}")
                button(v, R.id.b1, if (feed.isPaused) "Resume" else "Pause", R.drawable.wbtn_wash, R.color.ink,
                    if (feed.isPaused) R.drawable.w_play_ink else R.drawable.w_pause_ink, broadcast(context, ActionReceiver.PAUSE, 31))
                button(v, R.id.b2, side.other.title, R.drawable.wbtn_wash, R.color.ink, R.drawable.w_swap_ink,
                    broadcast(context, ActionReceiver.SWITCH, 32))
                button(v, R.id.b3, "Done", R.drawable.wbtn_moss, R.color.paper, R.drawable.w_check_paper,
                    broadcast(context, ActionReceiver.DONE, 33))
            } else {
                val last = Tracker.lastFinishedFeed()
                val bottle = Tracker.lastEvent(EventKind.BOTTLE)
                val bottleIsLatest = bottle != null && bottle.date > (last?.end ?: Long.MIN_VALUE)
                val fedAt = if (bottleIsLatest) bottle?.date else last?.end
                v.setTextViewText(R.id.caption, if (bottleIsLatest) "Since bottle" else "Since feed")
                if (fedAt != null) {
                    v.setViewVisibility(R.id.clock, View.VISIBLE)
                    v.setViewVisibility(R.id.idle_value, View.GONE)
                    v.setChronometer(R.id.clock, elapsedNow - (now - fedAt), null, true)
                } else {
                    v.setViewVisibility(R.id.clock, View.GONE)
                    v.setViewVisibility(R.id.idle_value, View.VISIBLE)
                    v.setTextViewText(R.id.idle_value, "—")
                }
                v.setTextViewText(R.id.detail, when {
                    bottleIsLatest -> "Bottle\n${bottle?.amountML?.let { Units.volume(it) } ?: ""}"
                    last != null -> "Nursed\n${Fmt.duration(last.totalSeconds())}"
                    else -> ""
                })
                val next = last?.nextStartSide ?: Side.LEFT
                button(v, R.id.b1, "Start ${next.title}", if (next == Side.LEFT) R.drawable.wbtn_pine else R.drawable.wbtn_amber, R.color.paper,
                    R.drawable.w_play_paper, broadcast(context, if (next == Side.LEFT) ActionReceiver.START_LEFT else ActionReceiver.START_RIGHT, 34))
                val asks = Prefs.widgetAsksAmount
                button(v, R.id.b2, "Pee", R.drawable.wbtn_pee, R.color.ink, R.drawable.w_pee,
                    if (asks) openApp(context, 35, DiaperKind.PEE) else broadcast(context, ActionReceiver.PEE, 35))
                button(v, R.id.b3, "Poop", R.drawable.wbtn_poop, R.color.ink, R.drawable.w_poop,
                    if (asks) openApp(context, 36, DiaperKind.POOP) else broadcast(context, ActionReceiver.POOP, 36))
            }
            return v
        }

        private fun button(v: RemoteViews, id: Int, text: String, bg: Int, color: Int, iconRes: Int, intent: PendingIntent) {
            v.setTextViewText(id, " $text")
            v.setInt(id, "setBackgroundResource", bg)
            v.setTextColor(id, App.context.getColor(color))
            v.setTextViewCompoundDrawablesRelative(id, iconRes, 0, 0, 0)
            v.setOnClickPendingIntent(id, intent)
        }
    }
}
