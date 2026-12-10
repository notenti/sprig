package expo.modules.sprig.feednotification

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/** Runs "SprigFeedAction" (index.ts), which writes the tap through the Tracker. */
class FeedActionTaskService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val button = intent?.getStringExtra(FeedNotificationModule.EXTRA_BUTTON) ?: return null
    val data = Arguments.createMap().apply { putString("button", button) }
    // allowedInForeground: the same tap works while the app is open.
    return HeadlessJsTaskConfig("SprigFeedAction", data, 10_000, true)
  }
}
