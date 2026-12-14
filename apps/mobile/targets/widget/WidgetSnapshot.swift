import Foundation

// The snapshot the widgets draw, written as JSON by the app (src/widgets/ios.ts; dates are seconds
// since 2001). read() takes it from the App Group's UserDefaults, where ExtensionStorage puts it.
// Field names must match src/widgets/ios.ts.

/// What the widgets show. The app (the only writer to the store) recomputes this after every
/// change and writes it as a small JSON file in the App Group; widgets only read that file.
struct WidgetSnapshot: Codable, Sendable {
    var day: Date = Calendar.current.startOfDay(for: .now)
    var lastFeedStart: Date?
    var lastFeedSide: Side?
    var nextSide: Side = .left
    /// The last feed's sides in order, so widgets can show how it went.
    var lastFeedRuns: [SideRun]?
    /// The last bottle, which counts as a feed but doesn't change the next breast.
    var lastBottle: Date?
    var lastBottleML: Double?
    var lastPee: Date?
    var lastPoop: Date?
    /// The last pumping session; the Lock Screen widget shows it only while it's recent.
    var lastPump: Date?
    var todayFeeds = 0
    var todayPee = 0
    var todayPoop = 0
    var nursing: NursingActivityAttributes.ContentState?
    /// When the running feed began, so finishing it from a widget can show its start at once.
    var nursingStart: Date?
    /// A diaper just logged from a widget button, for a brief "Logged" on that tile.
    var quickLog: QuickLog?
    /// Potty training: the pee and poop buttons log a trip to the potty, and the strip says since pee.
    /// Optional, so a snapshot from an older app still decodes.
    var potty: Bool?
    /// Where the last pee was: "potty", "accident" or "diaper".
    var lastPeeWhere: String?

    var isPotty: Bool { potty ?? false }

    /// "At 3:10 PM · in the potty": the strip's note while potty training.
    var peeNote: String {
        guard let lastPee else { return "No pee yet" }
        let where_ = lastPeeWhere == "diaper" ? "diaper" : lastPeeWhere == "accident" ? "accident" : "in the potty"
        return "At \(Fmt.time(lastPee)) · \(where_)"
    }

    static let preview = WidgetSnapshot(
        lastFeedStart: .now.addingTimeInterval(-80 * 60), lastFeedSide: .left, nextSide: .left,
        lastFeedRuns: [SideRun(side: .right, seconds: 7 * 60), SideRun(side: .left, seconds: 11 * 60)],
        lastPee: .now.addingTimeInterval(-25 * 60), lastPoop: .now.addingTimeInterval(-150 * 60),
        todayFeeds: 6, todayPee: 5, todayPoop: 2, nursing: nil
    )

    /// True when a bottle came after the last nursing session.
    var bottleIsLatest: Bool {
        guard let lastBottle else { return false }
        return lastBottle > (lastFeedStart ?? .distantPast)
    }

    /// When the baby last ate, by breast or bottle.
    var lastFedAt: Date? { bottleIsLatest ? lastBottle : lastFeedStart }

    /// The last diaper, as Today's strip has it: when, which kind, and the other kind's time when it differs.
    var lastDiaper: (at: Date, kind: DiaperKind, other: Date?)? {
        guard lastPee != nil || lastPoop != nil else { return nil }
        if lastPee == lastPoop { return (lastPee!, .both, nil) }
        if let pee = lastPee, pee > (lastPoop ?? .distantPast) { return (pee, .pee, lastPoop) }
        return (lastPoop!, .poop, lastPee)
    }

    /// "Bottle 3 oz"
    var lastBottleTitle: String { lastBottleML.map { "Bottle \(Units.volume($0))" } ?? "Bottle" }

    /// The App Group UserDefaults key the Expo app writes the JSON to.
    static let defaultsKey = "widgetSnapshot"

    /// For the widget: the latest snapshot the app wrote, with "today" counts reset after midnight.
    static func read(now: Date = .now) -> WidgetSnapshot {
        guard let json = SprigSettings.defaults.string(forKey: Self.defaultsKey),
              var s = try? JSONDecoder().decode(WidgetSnapshot.self, from: Data(json.utf8)) else {
            return WidgetSnapshot()
        }
        let today = Calendar.current.startOfDay(for: now)
        if s.day != today {
            s.day = today
            s.todayFeeds = 0
            s.todayPee = 0
            s.todayPoop = 0
        }
        return s
    }
}
