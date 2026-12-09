import Foundation
import Observation

/// Preferences shared by the app and its widgets through the App Group.
enum SprigSettings {
    // UserDefaults is thread-safe; it just is not marked Sendable.
    nonisolated(unsafe) static let defaults = UserDefaults(suiteName: SharedStore.appGroup) ?? .standard

    /// When on, diaper buttons on widgets and in Control Center open Sprig to the diaper sheet
    /// (time and amount) instead of logging right away.
    static let widgetAsksAmountKey = "widgetAsksAmount"
    static var widgetAsksAmount: Bool { defaults.bool(forKey: widgetAsksAmountKey) }

    /// The single-action rows Today shows under Feed and Diaper, as comma-separated `EventKind` raw values.
    /// The rest stay in the + menu, and show up anyway on a day they were logged.
    static let todayKindsKey = "todayKinds"
    static let defaultTodayKinds = "pump,tummyTime"
    /// Bottles live in the Feed section, so they are never a row of their own.
    static let todayOptionalKinds: [EventKind] = [.pump, .tummyTime, .bath, .medicine, .temperature, .growth]

    /// The last diaper logged from a widget or control button, so the widget can say "Logged" for a moment.
    static let lastQuickLogKey = "lastQuickLog"
    static var lastQuickLog: QuickLog? {
        get { defaults.data(forKey: lastQuickLogKey).flatMap { try? JSONDecoder().decode(QuickLog.self, from: $0) } }
        set { defaults.set(newValue.flatMap { try? JSONEncoder().encode($0) }, forKey: lastQuickLogKey) }
    }

    static func todayKinds(_ raw: String) -> Set<EventKind> {
        Set(raw.split(separator: ",").compactMap { EventKind(rawValue: String($0)) })
    }

    static func todayKindsRaw(_ kinds: Set<EventKind>) -> String {
        todayOptionalKinds.filter(kinds.contains).map(\.rawValue).joined(separator: ",")
    }
}

/// A diaper logged with one tap from outside the app.
struct QuickLog: Codable, Sendable, Equatable {
    var kind: DiaperKind
    var date: Date

    /// How long the widget shows the tapped tile as "Logged".
    static let confirmation: TimeInterval = 4

    func isShowing(at now: Date) -> Bool {
        now >= date && now < date.addingTimeInterval(Self.confirmation)
    }
}

/// Requests from outside the app (widgets, controls) for something to show once it is open.
@MainActor @Observable
final class AppRouter {
    static let shared = AppRouter()

    /// A diaper sheet to open on Today, preset to this type.
    var pendingDiaper: DiaperKind?
    /// A widget asked to start the side that isn't up next: Today asks first.
    var pendingOtherSide: Side?
}
