import Foundation
import WidgetKit

/// Taps on widget and Control Center buttons. The extension can't reach the Expo app's log (the
/// app's Tracker is the only writer), so a tap is queued in the App Group and the app writes it
/// when it next runs (src/widgets/pending.ts). Each action carries the id its entry will get, so
/// a replay never logs it twice. The snapshot is updated here at once, so the widget shows the tap.
enum PendingActions {
    static let key = "pendingActions"

    /// Times in ms since 1970, as JavaScript counts them.
    private static func ms(_ date: Date) -> Double { (date.timeIntervalSince1970 * 1000).rounded() }

    private static func append(_ action: [String: Any]) {
        let defaults = SprigSettings.defaults
        var list: [[String: Any]] = []
        if let json = defaults.string(forKey: key),
           let old = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [[String: Any]] {
            list = old
        }
        list.append(action)
        if let data = try? JSONSerialization.data(withJSONObject: list), let json = String(data: data, encoding: .utf8) {
            defaults.set(json, forKey: key)
        }
    }

    private static func save(_ s: WidgetSnapshot) {
        if let data = try? JSONEncoder().encode(s), let json = String(data: data, encoding: .utf8) {
            SprigSettings.defaults.set(json, forKey: WidgetSnapshot.defaultsKey)
        }
        WidgetCenter.shared.reloadAllTimelines()
        ControlCenter.shared.reloadAllControls()
    }

    private static func queue(_ type: String, side: Side? = nil, at now: Date) {
        var action: [String: Any] = ["id": UUID().uuidString.lowercased(), "type": type, "at": ms(now)]
        if let side { action["side"] = side.rawValue }
        append(action)
    }

    static func logDiaper(_ kind: DiaperKind, at now: Date = .now) {
        append(["id": UUID().uuidString.lowercased(), "type": "diaper", "kind": kind.rawValue, "at": ms(now)])

        var s = WidgetSnapshot.read(now: now)
        if kind.hasPee { s.todayPee += 1; s.lastPee = now; s.lastPeeWhere = "diaper" }
        if kind.hasPoop { s.todayPoop += 1; s.lastPoop = now }
        s.quickLog = QuickLog(kind: kind, date: now)
        save(s)
    }

    /// While potty training: a pee, poop or both in the potty.
    static func logPotty(_ kind: DiaperKind, at now: Date = .now) {
        append(["id": UUID().uuidString.lowercased(), "type": "potty", "kind": kind.rawValue, "at": ms(now)])

        var s = WidgetSnapshot.read(now: now)
        if kind.hasPee { s.todayPee += 1; s.lastPee = now; s.lastPeeWhere = "potty" }
        if kind.hasPoop { s.todayPoop += 1; s.lastPoop = now }
        s.quickLog = QuickLog(kind: kind, date: now)
        save(s)
    }

    // MARK: Nursing
    // The same rules as the app's Tracker (src/data/tracker.ts), applied to the snapshot so the
    // widget shows the tap at once. The app replays the tap with its time and redraws from the log.

    /// A side button: start, switch to the side, or pause it when it's the one running.
    static func tap(_ side: Side, at now: Date = .now) {
        queue("tap", side: side, at: now)
        var s = WidgetSnapshot.read(now: now)
        s.nursing = next(s, side: side, pausing: true, now: now)
        save(s)
    }

    /// Start or switch to a side, never pausing.
    static func start(_ side: Side, at now: Date = .now) {
        queue("start", side: side, at: now)
        var s = WidgetSnapshot.read(now: now)
        s.nursing = next(s, side: side, pausing: false, now: now)
        save(s)
    }

    /// Opens the app (the intent's openAppWhenRun), which asks before starting off-turn.
    /// Ends the running sleep ("sleep") or tummy time ("tummyTime").
    static func stopTimer(_ kind: String, at now: Date = .now) {
        queue(kind == "sleep" ? "sleepStop" : "tummyStop", at: now)
    }

    static func startOtherSide(_ side: Side, at now: Date = .now) {
        queue("otherSide", side: side, at: now)
    }

    static func finish(at now: Date = .now) {
        var s = WidgetSnapshot.read(now: now)
        guard var n = s.nursing else { return }
        queue("finish", at: now)
        close(&n, now: now)
        if n.totalBefore >= 1 {
            s.lastFeedStart = s.nursingStart ?? now.addingTimeInterval(-n.totalBefore)
            s.lastFeedSide = n.lastSide
            s.lastFeedRuns = nil
            s.nextSide = n.nextStartSide ?? s.nextSide
            s.todayFeeds += 1
        }
        s.nursing = nil
        s.nursingStart = nil
        save(s)
    }

    private typealias State = NursingActivityAttributes.ContentState

    /// Ends the running turn, adding its time to that side.
    private static func close(_ n: inout State, now: Date) {
        guard let side = n.runningSide, let since = n.runningSince else { return }
        let seconds = max(0, now.timeIntervalSince(since))
        if side == .left { n.leftBefore += seconds } else { n.rightBefore += seconds }
        n.runningSide = nil
        n.runningSince = nil
    }

    private static func next(_ s: WidgetSnapshot, side: Side, pausing: Bool, now: Date) -> State {
        guard var n = s.nursing else {
            return State(runningSide: side, runningSince: now, leftBefore: 0, rightBefore: 0, lastSide: side)
        }
        let wasRunning = n.runningSide
        if wasRunning == side && !pausing { return n }
        close(&n, now: now)
        if wasRunning != side {
            n.runningSide = side
            n.runningSince = now
            n.lastSide = side
        }
        return n
    }
}
