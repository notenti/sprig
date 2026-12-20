import ExpoModulesCore
import Foundation
import UIKit

/// The JS side of the nursing Live Activity (modules/live-activity/index.ts).
public class LiveActivityModule: Module {
    private var observer: NSObjectProtocol?

    public func definition() -> ModuleDefinition {
        Name("SprigLiveActivity")

        /// A tap from the Live Activity or a widget was queued: write it now.
        Events("onPending")

        OnStartObserving {
            self.observer = NotificationCenter.default.addObserver(forName: LiveActivities.pendingNotification, object: nil, queue: .main) { [weak self] _ in
                self?.sendEvent("onPending", [:])
            }
        }

        OnStopObserving {
            if let observer = self.observer { NotificationCenter.default.removeObserver(observer) }
            self.observer = nil
        }

        /// The JS wrote these queued taps: the intents waiting on them can return (LiveActivities.handOff).
        Function("written") { (ids: [String]) in
            LiveActivities.written(ids)
        }

        /// Keeps the app running after an intent returns, until `endBackgroundTask` (or iOS's own limit, about 30 s),
        /// so the JS can send a Lock Screen tap to the household. Returns UIBackgroundTaskIdentifier.invalid's raw
        /// value if iOS won't give the time.
        Function("beginBackgroundTask") { () -> Int in
            var id = UIBackgroundTaskIdentifier.invalid
            id = UIApplication.shared.beginBackgroundTask(withName: "sprig-send") {
                UIApplication.shared.endBackgroundTask(id)
            }
            return id.rawValue
        }

        Function("endBackgroundTask") { (id: Int) in
            let task = UIBackgroundTaskIdentifier(rawValue: id)
            if task != .invalid { UIApplication.shared.endBackgroundTask(task) }
        }

        /// The app wrote a new widget snapshot: the Apple Watch app gets it too (WatchLink).
        Function("sendToWatch") {
            WatchLink.shared.send()
        }

        /// The running feed as the ContentState JSON (Swift dates: seconds since 2001) and its
        /// start, or nil to end the activity.
        AsyncFunction("sync") { (json: String?, startedAt: Double?) in
            let state = json.flatMap { try? JSONDecoder().decode(NursingActivityAttributes.ContentState.self, from: Data($0.utf8)) }
            await LiveActivities.sync(state, startedAt: Date(timeIntervalSinceReferenceDate: startedAt ?? 0))
        }

        /// The running pumping session's entry id and start (Swift seconds since 2001), or nil to end its activity.
        AsyncFunction("syncPumping") { (entryId: String?, startedAt: Double?) in
            let session = entryId.flatMap { id in startedAt.map { PumpingActivityAttributes(startedAt: Date(timeIntervalSinceReferenceDate: $0), entryId: id) } }
            await LiveActivities.syncPumping(session)
        }

        /// The Lock Screen's other timer as TimerActivityAttributes JSON (Swift dates), or nil to end it.
        AsyncFunction("syncTimer") { (json: String?) in
            let timer = json.flatMap { try? JSONDecoder().decode(TimerActivityAttributes.self, from: Data($0.utf8)) }
            await LiveActivities.syncTimer(timer)
        }
    }
}
