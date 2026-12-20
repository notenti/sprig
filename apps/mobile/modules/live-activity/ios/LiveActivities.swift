import ActivityKit
import Foundation
import WidgetKit

/// Starts, updates and ends the nursing Live Activity. The app's JS calls `sync` after every change
/// to the log (src/widgets/ios.ts). The activity's buttons are LiveActivityIntents that run in the
/// app's process (plugins/app-intents): they update the activity at once, queue the tap for the
/// Tracker, and wake the JS to write it, waiting until it has (`handOff`).
public enum LiveActivities {
    /// The App Group is always "group." + the app's bundle id (app.config.js).
    static let appGroup = "group." + (Bundle.main.bundleIdentifier ?? "")
    static let pendingKey = "pendingActions"
    static let snapshotKey = "widgetSnapshot"
    /// Posted when an intent queued a tap, so a running JS writes it at once.
    public static let pendingNotification = Notification.Name("SprigLiveActivityPending")
    /// The longest an intent keeps the app awake for its JS to write the tap. The JS takes well under
    /// a second; this only bounds a JS that never answers (still loading, or an older bundle).
    static let handOffTimeout: TimeInterval = 5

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

    /// The pumping session's activity to match the log: nil ends it. It only counts up from its start, so it
    /// never updates; a different session is a new activity.
    static func syncPumping(_ session: PumpingActivityAttributes?) async {
        let activities = Activity<PumpingActivityAttributes>.activities
        if let session, activities.contains(where: { $0.attributes == session }) { return }
        for activity in activities {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
        guard let session, ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        _ = try? Activity.request(attributes: session, content: ActivityContent(state: .init(), staleDate: nil))
    }

    /// The Lock Screen's other timer to match the log (`TimerActivityAttributes`): nil ends it. Like pumping's, it
    /// never updates; anything different is a new activity.
    static func syncTimer(_ timer: TimerActivityAttributes?) async {
        let activities = Activity<TimerActivityAttributes>.activities
        if let timer, activities.contains(where: { $0.attributes == timer }) { return }
        for activity in activities {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
        guard let timer, ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        _ = try? Activity.request(attributes: timer, content: ActivityContent(state: .init(), staleDate: nil))
    }

    private static func request(_ state: NursingActivityAttributes.ContentState, startedAt: Date) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        // Fails when the app isn't allowed to start one now (in the background); the next sync tries again.
        _ = try? Activity.request(
            attributes: NursingActivityAttributes(startedAt: startedAt),
            content: ActivityContent(state: state, staleDate: nil)
        )
    }

    // MARK: Taps from the activity, the widgets and Siri, in the app's process

    /// The running feed: the activity's, or the widget snapshot's when there's no activity (the
    /// user turned Live Activities off, or the app hasn't started one yet).
    static func running() -> (state: NursingActivityAttributes.ContentState, startedAt: Date)? {
        if let activity = current { return (activity.content.state, activity.attributes.startedAt) }
        guard let json = UserDefaults(suiteName: appGroup)?.string(forKey: snapshotKey),
              let object = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any],
              let nursing = object["nursing"], !(nursing is NSNull),
              let data = try? JSONSerialization.data(withJSONObject: nursing),
              let state = try? JSONDecoder().decode(NursingActivityAttributes.ContentState.self, from: data),
              let start = object["nursingStart"] as? Double else { return nil }
        return (state, Date(timeIntervalSinceReferenceDate: start))
    }

    /// Shows `next` on the activity (starting one if needed) and the widgets.
    private static func show(_ next: NursingActivityAttributes.ContentState, startedAt: Date) async {
        if let activity = current {
            await activity.update(ActivityContent(state: next, staleDate: nil))
        } else {
            request(next, startedAt: startedAt)
        }
        updateSnapshot(nursing: next, startedAt: startedAt)
    }

    /// A side button: start, switch, or pause the running side.
    public static func tap(_ side: NursingSide) async {
        let now = Date.now
        let id = queue("tap", ["side": side.rawValue], at: now)
        if let feed = running() {
            await show(feed.state.after(side, pausing: true, at: now), startedAt: feed.startedAt)
        } else {
            await show(.starting(side, at: now), startedAt: now)
        }
        await handOff(id)
    }

    /// Start on `side`, or switch to it; never pauses (Siri's "Start nursing on the left").
    public static func start(_ side: NursingSide) async {
        let now = Date.now
        let id = queue("start", ["side": side.rawValue], at: now)
        if let feed = running() {
            await show(feed.state.after(side, pausing: false, at: now), startedAt: feed.startedAt)
        } else {
            await show(.starting(side, at: now), startedAt: now)
        }
        await handOff(id)
    }

    /// Start (or resume) the side up next, as the Start Nursing control does. Returns the side, or
    /// nil when a side is already running (nothing changes).
    @discardableResult
    public static func startSuggested() async -> (side: NursingSide, started: Bool) {
        if let side = running()?.state.runningSide { return (side, false) }
        let side = running()?.state.lastSide ?? suggestedSide()
        await start(side)
        return (side, true)
    }

    /// Pauses the running side, or resumes the paused feed on its last side. False with no feed.
    public static func pauseOrResume() async -> Bool {
        guard let state = running()?.state else { return false }
        if let side = state.runningSide {
            await tap(side)
        } else {
            await start(state.lastSide ?? .left)
        }
        return true
    }

    /// Ends the feed. Returns its nursing time in seconds, or nil when no feed was running.
    @discardableResult
    public static func finish() async -> TimeInterval? {
        let now = Date.now
        var state = running()?.state
        let id = queue("finish", [:], at: now)
        for activity in Activity<NursingActivityAttributes>.activities {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
        state?.close(at: now)
        updateSnapshot(finished: state)
        await handOff(id)
        return state.map { $0.leftBefore + $0.rightBefore }
    }

    /// `kind`: pee, poop or both. Written by the app's Tracker with the id queued here.
    public static func logDiaper(_ kind: String) async {
        await handOff(queue("diaper", ["kind": kind], at: .now))
    }

    /// The baby fell asleep (true) or woke up (false), now: the app starts or stops the sleep timer.
    public static func sleep(_ asleep: Bool) async {
        await handOff(queue(asleep ? "sleepStart" : "sleepStop", [:], at: .now))
    }

    /// The Lock Screen timer's button: ends the running sleep ("sleep") or tummy time ("tummyTime") now.
    public static func stopTimer(_ kind: String) async {
        let type = kind == "sleep" ? "sleepStop" : "tummyStop"
        let id = queue(type, [:], at: .now)
        for activity in Activity<TimerActivityAttributes>.activities where activity.attributes.kind == kind {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
        await handOff(id)
    }

    /// The side up next, from the widget snapshot the app last wrote.
    private static func suggestedSide() -> NursingSide {
        guard let json = UserDefaults(suiteName: appGroup)?.string(forKey: snapshotKey),
              let object = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any],
              let raw = object["nextSide"] as? String, let side = NursingSide(rawValue: raw) else { return .left }
        return side
    }

    /// Adds a tap to the App Group queue that src/widgets/pending.ts drains, in the same shape as
    /// the widget's queue (targets/widget/PendingActions.swift). Returns the tap's id.
    @discardableResult
    private static func queue(_ type: String, _ fields: [String: Any], at now: Date) -> String? {
        let id = UUID().uuidString.lowercased()
        var action: [String: Any] = ["id": id, "type": type, "at": (now.timeIntervalSince1970 * 1000).rounded()]
        action.merge(fields) { _, new in new }
        return append(action) ? id : nil
    }

    /// Adds one action, as given, to the end of the queue.
    private static func append(_ action: [String: Any]) -> Bool {
        guard let defaults = UserDefaults(suiteName: appGroup) else { return false }
        var list: [[String: Any]] = []
        if let json = defaults.string(forKey: pendingKey),
           let old = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [[String: Any]] {
            list = old
        }
        list.append(action)
        guard let data = try? JSONSerialization.data(withJSONObject: list), let json = String(data: data, encoding: .utf8) else { return false }
        defaults.set(json, forKey: pendingKey)
        return true
    }

    // MARK: Taps from the Apple Watch

    /// The Apple Watch app's taps (WatchLink), each with the id and time the watch gave it, in the queue's own shape:
    /// queued as they are (the JS checks each one), shown on the Live Activity and the widgets at once, then handed
    /// to the JS. Returns once the JS has written them, or after `handOffTimeout`.
    static func fromWatch(_ actions: [[String: Any]]) async {
        var last: String?
        for action in actions {
            guard let id = action["id"] as? String, let type = action["type"] as? String,
                  let ms = action["at"] as? Double, append(action) else { continue }
            last = id
            let at = Date(timeIntervalSince1970: ms / 1000)
            switch type {
            case "tap", "start":
                guard let raw = action["side"] as? String, let side = NursingSide(rawValue: raw) else { break }
                if let feed = running() {
                    await show(feed.state.after(side, pausing: type == "tap", at: at), startedAt: feed.startedAt)
                } else {
                    await show(.starting(side, at: at), startedAt: at)
                }
            case "finish":
                var state = running()?.state
                for activity in Activity<NursingActivityAttributes>.activities {
                    await activity.end(nil, dismissalPolicy: .immediate)
                }
                state?.close(at: at)
                updateSnapshot(finished: state)
            default:
                break
            }
        }
        await handOff(last)
    }

    // MARK: Handing the tap to the JS
    // An intent's process may be an app iOS had already suspended in the background: iOS wakes it for
    // perform() and suspends it again as soon as perform() returns, before the JS has run. The tap
    // then waited in the queue until the app was next opened, while a JS woken meanwhile (a
    // partner's push) redrew the widgets and the activity from a log that still had the side running.
    // So the intent waits, with the app awake, until the JS says it has written the tap.

    private static let handOffs = HandOffs()

    /// Wakes the JS to write the queued tap `id`, and returns once it has (`written`), or after
    /// `handOffTimeout`.
    private static func handOff(_ id: String?) async {
        guard let id else { return wake() }
        await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
            handOffs.wait(for: id, done)
            wake()
            DispatchQueue.global().asyncAfter(deadline: .now() + handOffTimeout) { handOffs.finish([id]) }
        }
    }

    /// The JS wrote these queued taps to the log, saved it and redrew the widgets (src/widgets/pending.ts).
    public static func written(_ ids: [String]) {
        handOffs.finish(ids)
    }

    private static func wake() {
        NotificationCenter.default.post(name: pendingNotification, object: nil)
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
                if let side = state.lastSide {
                    s["lastFeedSide"] = side.rawValue
                    // nextStartSide in src/data/model.ts: one side only hands the next feed to the other.
                    let otherSeconds = side == .left ? state.rightBefore : state.leftBefore
                    s["nextSide"] = (otherSeconds > 0 ? side : side.other).rawValue
                }
                s["lastFeedRuns"] = nil
                s["todayFeeds"] = ((s["todayFeeds"] as? Int) ?? 0) + 1
            }
            s["nursing"] = nil
            s["nursingStart"] = nil
        }
    }
}

/// The intents waiting for the JS to write their taps, by tap id. A tap the JS wrote before its
/// intent began waiting (it drained the queue on its own, coming to the front) is remembered, so
/// that intent doesn't wait for nothing.
private final class HandOffs: @unchecked Sendable {
    private let lock = NSLock()
    private var waiting: [String: CheckedContinuation<Void, Never>] = [:]
    private var written: [String] = []

    func wait(for id: String, _ done: CheckedContinuation<Void, Never>) {
        lock.lock()
        if written.contains(id) {
            lock.unlock()
            return done.resume()
        }
        waiting[id] = done
        lock.unlock()
    }

    func finish(_ ids: [String]) {
        lock.lock()
        let done = ids.compactMap { waiting.removeValue(forKey: $0) }
        written = Array((written + ids).suffix(50))
        lock.unlock()
        for d in done { d.resume() }
    }
}
