package expo.modules.sprig.feednotification

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.facebook.react.HeadlessJsTaskService

/** A tap on one of the notification's buttons: runs the JS task, with or without the app open. */
class FeedActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val button = intent.getStringExtra(FeedNotificationModule.EXTRA_BUTTON) ?: return
    val service = Intent(context, FeedActionTaskService::class.java).putExtra(FeedNotificationModule.EXTRA_BUTTON, button)
    // A notification button puts the app on the short allowlist that lets it start this service.
    context.startService(service)
    HeadlessJsTaskService.acquireWakeLockNow(context)
  }
}
