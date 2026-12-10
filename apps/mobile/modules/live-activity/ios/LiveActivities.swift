import ActivityKit
import Foundation
import WidgetKit

/// Starts, updates and ends the nursing Live Activity. The app's JS calls `sync` after every change
/// to the log (src/widgets/ios.ts). The activity's buttons are LiveActivityIntents that run in the
/// app's process (plugins/app-intents): they update the activity at once, queue the tap for the
/// Tracker, and wake the JS to write it.
public enum LiveActivities {
    static let appGroup = "group.dev.local.sprig.expo"
    static let pendingKey = "pendingActions"
    static let snapshotKey = "widgetSnapshot"
    /// Posted when an intent queued a tap, so a running JS writes it at once.
    public static let pendingNotification = Notification.Name("SprigLiveActivityPending")

    static var current: Activity<NursingActivityAttributes>? { Activity<NursingActivityAttributes>.activities.first }

    /// The activity to match the log: `state` nil ends it.
    static func sync(_ state: NursingActivityAttributes.ContentState?, startedAt: Date) async {
        guard let state else {
            for activity in Activity<NursingActivityAttributes>.activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            return
        }
        // One feed at a time: a different start time is a different feed.
        if let activity = current, activity.attributes.startedAt == startedAt {
            if activity.content.state != state {
                await activity.update(ActivityContent(state: state, staleDate: nil))
            }
            return
        }
        for activity in Activity<NursingActivityAttributes>.activities {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
        request(state, startedAt: startedAt)
    }

    private static func request(_ state: NursingActivityAttributes.ContentState, startedAt: Date) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        // Fails when the app isn't allowed to start one now (in the background); the next sync tries again.
        _ = try? Activity.request(
            attributes: NursingActivityAttributes(startedAt: startedAt),
            content: ActivityContent(state: state, staleDate: nil)
        )
    }

    // MARK: Taps from the activity and the widgets, in the app's process

    /// A side button: start, switch, or pause the running side.
    public static func tap(_ side: NursingSide) async {
        let now = Date.now
        queue("tap", side: side, at: now)
        if let activity = current {
            let state = activity.content.state.after(side, pausing: true, at: now)
            await activity.update(ActivityContent(state: state, staleDate: nil))
            updateSnapshot(nursing: state)
        } else {
            let state = NursingActivityAttributes.ContentState.starting(side, at: now)
            request(state, startedAt: now)
            updateSnapshot(nursing: state, startedAt: now)
        }
        wake()
    }

    /// Start (or resume) the side up next, as the Start Nursing control does. Nothing when a side runs.
    public static func startSuggested() async {
        let now = Date.now
        if let activity = current {
            let state = activity.content.state
            guard state.runningSide == nil else { return }
            let side = state.lastSide ?? .left
            queue("start", side: side, at: now)
            let next = state.after(side, pausing: false, at: now)
            await activity.update(ActivityContent(state: next, staleDate: nil))
            updateSnapshot(nursing: next)
        } else {
            let side = suggestedSide()
            queue("start", side: side, at: now)
            let state = NursingActivityAttributes.ContentState.starting(side, at: now)
            request(state, startedAt: now)
            updateSnapshot(nursing: state, startedAt: now)
        }
        wake()
    }

    public static func finish() async {
        let now = Date.now
        queue("finish", side: nil, at: now)
        var state = current?.content.state
        for activity in Activity<NursingActivityAttributes>.activities {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
        state?.close(at: now)
        updateSnapshot(finished: state)
        wake()
    }

    // MARK: Widget snapshot
    // Until the app writes the snapshot from the log, the widgets show the tap from here, as the
    // widget's own intents do (targets/widget/PendingActions.swift). Dates are Swift's: seconds
    // since 2001, which is what JSONEncoder writes by default.

    private static func editSnapshot(_ edit: (inout [String: Any]) -> Void) {
        guard let defaults = UserDefaults(suiteName: appGroup),
              let json = defaults.string(forKey: snapshotKey),
              var object = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any] else { return }
        edit(&object)
        if let data = try? JSONSerialization.data(withJSONObject: object), let json = String(data: data, encoding: .utf8) {
            defaults.set(json, forKey: snapshotKey)
        }
        WidgetCenter.shared.reloadAllTimelines()
    }

    private static func updateSnapshot(nursing state: NursingActivityAttributes.ContentState, startedAt: Date? = nil) {
        guard let data = try? JSONEncoder().encode(state),
              let nursing = try? JSONSerialization.jsonObject(with: data) else { return }
        editSnapshot { s in
            s["nursing"] = nursing
            if let startedAt { s["nursingStart"] = startedAt.timeIntervalSinceReferenceDate }
        }
    }

    private static func updateSnapshot(finished state: NursingActivityAttributes.ContentState?) {
        editSnapshot { s in
            if let state, state.leftBefore + state.rightBefore >= 1 {
                s["lastFeedStart"] = s["nursingStart"]
                if let side = state.lastSide?.rawValue {
                    s["lastFeedSide"] = side
                    s["nextSide"] = side
                }
                s["lastFeedRuns"] = nil
                s["todayFeeds"] = ((s["todayFeeds"] as? Int) ?? 0) + 1
            }
            s["nursing"] = nil
            s["nursingStart"] = nil
        }
    }

    /// The side up next, from the widget snapshot the app last wrote.
    private static func suggestedSide() -> NursingSide {
        guard let json = UserDefaults(suiteName: appGroup)?.string(forKey: snapshotKey),
              let object = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any],
              let raw = object["nextSide"] as? String, let side = NursingSide(rawValue: raw) else { return .left }
        return side
    }

    /// Adds a tap to the App Group queue that src/widgets/pending.ts drains, in the same shape as
    /// the widget's queue (targets/widget/PendingActions.swift).
    private static func queue(_ type: String, side: NursingSide?, at now: Date) {
        guard let defaults = UserDefaults(suiteName: appGroup) else { return }
        var list: [[String: Any]] = []
        if let json = defaults.string(forKey: pendingKey),
           let old = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [[String: Any]] {
            list = old
        }
        var action: [String: Any] = ["id": UUID().uuidString.lowercased(), "type": type, "at": (now.timeIntervalSince1970 * 1000).rounded()]
        if let side { action["side"] = side.rawValue }
        list.append(action)
        if let data = try? JSONSerialization.data(withJSONObject: list), let json = String(data: data, encoding: .utf8) {
            defaults.set(json, forKey: pendingKey)
        }
    }

    private static func wake() {
        NotificationCenter.default.post(name: pendingNotification, object: nil)
    }
}
