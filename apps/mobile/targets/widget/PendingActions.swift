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

    static func logDiaper(_ kind: DiaperKind, at now: Date = .now) {
        append(["id": UUID().uuidString.lowercased(), "type": "diaper", "kind": kind.rawValue, "at": ms(now)])

        var s = WidgetSnapshot.read(now: now)
        if kind.hasPee { s.todayPee += 1; s.lastPee = now }
        if kind.hasPoop { s.todayPoop += 1; s.lastPoop = now }
        s.quickLog = QuickLog(kind: kind, date: now)
        if let data = try? JSONEncoder().encode(s), let json = String(data: data, encoding: .utf8) {
            SprigSettings.defaults.set(json, forKey: WidgetSnapshot.defaultsKey)
        }
        WidgetCenter.shared.reloadAllTimelines()
    }
}
