import AppIntents
import Foundation

// SPIKE: what the copied widget code needs from the rest of Shared/, without SwiftData, Tracker or
// the app. The enums are copied from Shared/Models.swift and Shared/Events.swift (raw values must
// match the JSON). In the Swift app the intents run Tracker in the app's process; here they queue
// the tap for the Expo app (PendingActions.swift), which writes it through its own Tracker.

enum Side: String, Codable, CaseIterable, Identifiable, Sendable {
    case left, right

    var id: String { rawValue }
    var other: Side { self == .left ? .right : .left }
    var letter: String { self == .left ? "L" : "R" }
    var name: String { self == .left ? "Left" : "Right" }
}

enum DiaperKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case pee, poop, both

    var id: String { rawValue }
    var hasPee: Bool { self != .poop }
    var hasPoop: Bool { self != .pee }

    var title: String {
        switch self {
        case .pee: "Pee"
        case .poop: "Poop"
        case .both: "Pee + Poop"
        }
    }
}

struct SideRun: Codable, Hashable, Sendable {
    var side: Side
    var seconds: TimeInterval
}

enum EventKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case bottle, pump, medicine, temperature, growth, tummyTime, bath

    var id: String { rawValue }

    var glyph: String {
        switch self {
        case .bottle: "waterbottle.fill"
        case .pump: "drop.halffull"
        case .medicine: "pills.fill"
        case .temperature: "thermometer.medium"
        case .growth: "ruler.fill"
        case .tummyTime: "teddybear.fill"
        case .bath: "bathtub.fill"
        }
    }
}

/// A diaper logged with one tap from outside the app (copied from Shared/Settings.swift).
struct QuickLog: Codable, Sendable, Equatable {
    var kind: DiaperKind
    var date: Date

    static let confirmation: TimeInterval = 4

    func isShowing(at now: Date) -> Bool {
        now >= date && now < date.addingTimeInterval(Self.confirmation)
    }
}

enum SharedStore {
    /// "group." + the app's bundle id (app.config.js). This extension's id is the app's + ".widgets".
    static let appGroup: String = {
        let id = Bundle.main.bundleIdentifier ?? ""
        return "group." + (id.hasSuffix(".widgets") ? String(id.dropLast(".widgets".count)) : id)
    }()
}

enum SprigSettings {
    nonisolated(unsafe) static let defaults = UserDefaults(suiteName: SharedStore.appGroup) ?? .standard
}

extension Side: AppEnum {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Side"
    static let caseDisplayRepresentations: [Side: DisplayRepresentation] = [.left: "Left", .right: "Right"]
}

extension DiaperKind: AppEnum {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Diaper"
    static let caseDisplayRepresentations: [DiaperKind: DisplayRepresentation] = [
        .pee: "Pee", .poop: "Poop", .both: "Pee and Poop",
    ]
}

struct QuickLogDiaperIntent: AppIntent {
    static let title: LocalizedStringResource = "Quick Log Diaper"
    @Parameter(title: "Type") var kind: DiaperKind
    init() {}
    init(kind: DiaperKind) { self.kind = kind }
    func perform() async throws -> some IntentResult {
        PendingActions.logDiaper(kind)
        return .result()
    }
}

/// Same as tapping a side in the app: start, switch sides, or pause the running side. A
/// LiveActivityIntent, so iOS runs the app's copy (plugins/app-intents), which also updates the
/// Live Activity; this one queues the tap if the app's can't run.
struct NursingTapIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Tap Nursing Side"
    static let isDiscoverable = false
    @Parameter(title: "Side") var side: Side
    init() {}
    init(side: Side) { self.side = side }
    func perform() async throws -> some IntentResult {
        PendingActions.tap(side)
        return .result()
    }
}

/// The widget's button for the side that isn't up next. Starting off-turn is asked about, as on
/// Today, so this opens the app, which asks (src/widgets/pending.ts). With no feed before, there
/// is nothing to ask and it just starts.
struct StartOtherSideIntent: AppIntent {
    static let title: LocalizedStringResource = "Start Other Side"
    static let isDiscoverable = false
    static let openAppWhenRun = true
    @Parameter(title: "Side") var side: Side
    init() {}
    init(side: Side) { self.side = side }
    func perform() async throws -> some IntentResult {
        PendingActions.startOtherSide(side)
        return .result()
    }
}

struct StartSuggestedNursingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Start Nursing on Next Side"
    static let description = IntentDescription("Starts the timer on the side the last feed finished on.")
    func perform() async throws -> some IntentResult {
        let s = WidgetSnapshot.read()
        if s.nursing?.runningSide == nil {
            PendingActions.start(s.nursing?.lastSide ?? s.nextSide)
        }
        return .result()
    }
}

struct FinishNursingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Finish Nursing"
    static let description = IntentDescription("Stops the timer and saves the feed.")
    func perform() async throws -> some IntentResult {
        PendingActions.finish()
        return .result()
    }
}
