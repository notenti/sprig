package expo.modules.sprig.feednotification

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/** A button on the notification. Its id goes to the JS task (src/notifications/feed.ts). */
class FeedButton : Record {
  @Field var id: String = ""
  @Field var label: String = ""
}

/** What the notification shows. The words and buttons are decided in JS; this only draws them. */
class FeedState : Record {
  @Field var title: String = ""
  @Field var text: String = ""
  /** Epoch ms a count-up timer starts from, or null when paused. */
  @Field var timerBase: Double? = null
  @Field var color: String = "#2F6B5D"
  /** The glyph of what's running, for the small icon. */
  @Field var icon: String = "nursing"
  @Field var buttons: List<FeedButton> = emptyList()
}

/**
 * The ongoing notification during a feed: Android's version of the iPhone's Live Activity. It counts
 * up on its own (a chronometer), so nothing needs to redraw it each second, and asks Android 16 to
 * promote it to a Live Update.
 */
class FeedNotificationModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("NO_CONTEXT", "No Android context", null)

  override fun definition() = ModuleDefinition {
    Name("SprigFeedNotification")

    Function("show") { state: FeedState -> show(context, state) }

    Function("hide") { NotificationManagerCompat.from(context).cancel(ID) }

    /** Whether notifications can be posted (Android 13+ asks for them). */
    Function("canPost") { canPost(context) }
  }

  companion object {
    const val ID = 4201
    const val CHANNEL = "feed"
    const val ACTION = "expo.modules.sprig.feednotification.ACTION"
    const val EXTRA_BUTTON = "button"

    fun canPost(context: Context): Boolean =
      Build.VERSION.SDK_INT < 33 ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    private fun channel(context: Context) {
      val manager = context.getSystemService(NotificationManager::class.java)
      // Low importance: no sound or buzz, since it's posted by the parent's own tap. Created every time, which
      // only renames a channel that's there (it began as "Feed timer") and keeps the parent's own choices for it.
      val channel = NotificationChannel(CHANNEL, "Running timers", NotificationManager.IMPORTANCE_LOW)
      channel.description = "What's running (a feed, bottle, pumping, sleep or tummy time), with its buttons, and the Next feed card"
      channel.setShowBadge(false)
      manager.createNotificationChannel(channel)
    }

    /** The small icon for what's running (drawn by scripts/glyphs.mts). */
    private fun icon(name: String): Int =
      when (name) {
        "sleep" -> R.drawable.sprig_notification_sleep
        "tummyTime" -> R.drawable.sprig_notification_tummy_time
        "bottle" -> R.drawable.sprig_notification_bottle
        "pump" -> R.drawable.sprig_notification_pump
        "feed" -> R.drawable.sprig_notification_feed
        else -> R.drawable.sprig_feed_notification
      }

    fun show(context: Context, state: FeedState) {
      if (!canPost(context)) return
      channel(context)
      val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
        PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
      }
      val builder = NotificationCompat.Builder(context, CHANNEL)
        .setSmallIcon(icon(state.icon))
        .setContentTitle(state.title)
        .setContentText(state.text)
        .setColor(Color.parseColor(state.color))
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .setCategory(if (state.timerBase != null) NotificationCompat.CATEGORY_STOPWATCH else NotificationCompat.CATEGORY_STATUS)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setContentIntent(open)
        .setRequestPromotedOngoing(true)
      val base = state.timerBase
      if (base != null) {
        builder.setWhen(base.toLong()).setShowWhen(true).setUsesChronometer(true)
      } else {
        builder.setShowWhen(false).setUsesChronometer(false)
      }
      state.buttons.forEachIndexed { i, b ->
        val intent = Intent(context, FeedActionReceiver::class.java).setAction(ACTION).putExtra(EXTRA_BUTTON, b.id)
        val pending = PendingIntent.getBroadcast(context, 100 + i, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        builder.addAction(0, b.label, pending)
      }
      try {
        NotificationManagerCompat.from(context).notify(ID, builder.build())
      } catch (_: SecurityException) {
        // The permission was taken away between the check and the post.
      }
    }
  }
}
