import AppIntents
import Foundation

// SPIKE: what the copied widget code needs from the rest of Shared/, without SwiftData, Tracker or
// the app. The enums are copied from Shared/Models.swift and Shared/Events.swift (raw values must
// match the JSON). In the Swift app the intents run Tracker in the app's process; here the diaper
// intent queues the tap for the Expo app (PendingActions.swift), and the nursing ones are no-ops.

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
    /// The spike's own App Group, apart from the Swift app's, so its store is never touched.
    static let appGroup = "group.dev.local.sprig.expo"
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

struct NursingTapIntent: AppIntent {
    static let title: LocalizedStringResource = "Tap Nursing Side"
    @Parameter(title: "Side") var side: Side
    init() {}
    init(side: Side) { self.side = side }
    func perform() async throws -> some IntentResult { .result() }
}

struct StartOtherSideIntent: AppIntent {
    static let title: LocalizedStringResource = "Start Other Side"
    @Parameter(title: "Side") var side: Side
    init() {}
    init(side: Side) { self.side = side }
    func perform() async throws -> some IntentResult { .result() }
}

struct StartSuggestedNursingIntent: AppIntent {
    static let title: LocalizedStringResource = "Start Nursing on Next Side"
    func perform() async throws -> some IntentResult { .result() }
}

struct FinishNursingIntent: AppIntent {
    static let title: LocalizedStringResource = "Finish Nursing"
    func perform() async throws -> some IntentResult { .result() }
}
