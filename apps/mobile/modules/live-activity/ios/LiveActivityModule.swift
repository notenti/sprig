import ExpoModulesCore
import Foundation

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

        /// The running feed as the ContentState JSON (Swift dates: seconds since 2001) and its
        /// start, or nil to end the activity.
        AsyncFunction("sync") { (json: String?, startedAt: Double?) in
            let state = json.flatMap { try? JSONDecoder().decode(NursingActivityAttributes.ContentState.self, from: Data($0.utf8)) }
            await LiveActivities.sync(state, startedAt: Date(timeIntervalSinceReferenceDate: startedAt ?? 0))
        }
    }
}
